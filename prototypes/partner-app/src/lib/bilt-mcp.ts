import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { BalanceSnapshot, MemberSession, McpTokens } from "./session";
import { extractBalances } from "./claude";

// Bilt Member MCP: REAL production account, READ ONLY.
// This module can list tools and call read tools. It refuses every tool that
// changes the account, by an explicit denylist (the six action tools in
// https://mcp.bilt.com/docs) plus a name pattern, before any call is made.

export const MCP_URL = "https://mcp.bilt.com/mcp";
const RESOURCE_METADATA = "https://mcp.bilt.com/.well-known/oauth-protected-resource";
const SCOPE = "member:account:manage";
const CLIENT_ID = process.env.BILT_MCP_CLIENT_ID || "hackathon-connector";
const REDIRECT_URI = process.env.BILT_MCP_REDIRECT_URI || "http://localhost:45454/callback";

const WRITE_TOOLS = new Set([
  "make_reservation", "cancel_dining_reservation", "book_fitness_class",
  "cancel_fitness_classes_booking", "freeze_bilt_card", "unfreeze_bilt_card",
]);
const WRITE_PATTERN = /(book|cancel|freeze|unfreeze|make_|reserv|redeem|transfer|pay|lock|update|create|delete|set_|add_|remove|enroll|activate|submit|send)/i;

export function isWriteTool(name: string) {
  return WRITE_TOOLS.has(name) || WRITE_PATTERN.test(name);
}

const BALANCE_CACHE_MS = 60_000;
const RATE_LIMIT_PER_MIN = 50; // Bilt allows 60/min/member; stay under it

// ---------------- OAuth (PKCE S256, public client) ----------------

type AuthMeta = { authorization_endpoint: string; token_endpoint: string };
let metaCache: AuthMeta | null = null;

export async function authMeta(): Promise<AuthMeta> {
  if (metaCache) return metaCache;
  const r = await fetch(RESOURCE_METADATA, { cache: "no-store" });
  if (!r.ok) throw new Error(`Bilt OAuth discovery failed: ${r.status}`);
  const j = await r.json();
  let { authorization_endpoint, token_endpoint } = j as Partial<AuthMeta>;
  if (!authorization_endpoint || !token_endpoint) {
    // RFC 9728 only promises authorization_servers; fall back to its OIDC config
    const as = (j.authorization_servers as string[])[0];
    const oidc = await (await fetch(`${as}/.well-known/openid-configuration`, { cache: "no-store" })).json();
    authorization_endpoint = oidc.authorization_endpoint;
    token_endpoint = oidc.token_endpoint;
  }
  metaCache = { authorization_endpoint: authorization_endpoint!, token_endpoint: token_endpoint! };
  return metaCache;
}

export function newPkce() {
  const verifier = crypto.randomBytes(48).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  const state = crypto.randomBytes(16).toString("base64url");
  return { verifier, challenge, state };
}

export async function authorizeUrl(state: string, challenge: string) {
  const { authorization_endpoint } = await authMeta();
  const u = new URL(authorization_endpoint);
  u.search = new URLSearchParams({
    response_type: "code", client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, scope: SCOPE,
    state, code_challenge: challenge, code_challenge_method: "S256", resource: MCP_URL,
  }).toString();
  return u.toString();
}

async function tokenRequest(body: Record<string, string>): Promise<McpTokens> {
  const { token_endpoint } = await authMeta();
  const r = await fetch(token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Token endpoint ${r.status}: ${j.error ?? "error"}${j.error_description ? ` (${j.error_description})` : ""}`);
  const now = Date.now();
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    accessExpiresAt: now + (Number(j.expires_in) || 900) * 1000,
    refreshExpiresAt: j.refresh_expires_in ? now + Number(j.refresh_expires_in) * 1000 : now + 5 * 86400_000,
  };
}

export function exchangeCode(code: string, verifier: string) {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI, code_verifier: verifier, resource: MCP_URL });
}

async function freshAccessToken(s: MemberSession): Promise<string | null> {
  const t = s.tokens;
  if (!t) return null;
  if (Date.now() < t.accessExpiresAt - 30_000) return t.accessToken;
  if (!t.refreshToken || (t.refreshExpiresAt && Date.now() > t.refreshExpiresAt)) {
    s.tokens = undefined;
    return null;
  }
  try {
    s.tokens = await tokenRequest({ grant_type: "refresh_token", refresh_token: t.refreshToken, resource: MCP_URL });
    return s.tokens.accessToken;
  } catch {
    s.tokens = undefined;
    return null;
  }
}

// ---------------- MCP client ----------------

async function withClient<T>(s: MemberSession, fn: (c: Client) => Promise<T>): Promise<T> {
  const token = await freshAccessToken(s);
  if (!token) throw new Error("NOT_CONNECTED");
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "open-seats-prototype", version: "0.1.0" });
  await client.connect(transport);
  try {
    return await fn(client);
  } finally {
    await client.close().catch(() => {});
  }
}

function countCall(s: MemberSession) {
  const now = Date.now();
  s.callLog = s.callLog.filter((t) => now - t < 60_000);
  if (s.callLog.length >= RATE_LIMIT_PER_MIN) throw new Error("RATE_LIMITED_LOCAL");
  s.callLog.push(now);
}

/** The only path to callTool in this app. Read tools only. */
async function callReadTool(c: Client, s: MemberSession, name: string, args: Record<string, unknown> = {}) {
  if (isWriteTool(name)) throw new Error(`Refusing to call ${name}: Open Seats only reads from Bilt MCP`);
  countCall(s);
  const res = await c.callTool({ name, arguments: args });
  const text = ((res.content as { type: string; text?: string }[]) ?? [])
    .filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n");
  return { isError: Boolean(res.isError), text, structured: (res as { structuredContent?: unknown }).structuredContent };
}

export async function listTools(s: MemberSession) {
  return withClient(s, async (c) => {
    countCall(s);
    const { tools } = await c.listTools();
    const out = tools.map((t) => ({
      name: t.name,
      description: t.description,
      readOnly: !isWriteTool(t.name),
      requiredArgs: ((t.inputSchema as { required?: string[] })?.required ?? []),
    }));
    // Keep a local copy of the tool reference (gitignored) for MISSING.md work.
    try {
      fs.mkdirSync(path.join(process.cwd(), "data"), { recursive: true });
      fs.writeFileSync(path.join(process.cwd(), "data", "bilt-mcp-tools.json"), JSON.stringify(out, null, 2));
    } catch {}
    return out;
  });
}

// ---------------- Balance read ----------------

/** Pick read tools that look like they return balances, and need no arguments. */
function pickBalanceTools(tools: { name: string; description?: string; readOnly: boolean; requiredArgs: string[] }[]) {
  const usable = tools.filter((t) => t.readOnly && t.requiredArgs.length === 0);
  const score = (t: (typeof usable)[number], re: RegExp) => (re.test(t.name) ? 2 : 0) + (re.test(t.description ?? "") ? 1 : 0);
  const pick = (re: RegExp, extra?: RegExp) =>
    usable.map((t) => ({ t, sc: score(t, re) + (extra ? score(t, extra) : 0) }))
      .filter((x) => x.sc >= 2).sort((a, b) => b.sc - a.sc)[0]?.t.name;
  const names = [
    pick(/points?/i, /balance|summary|status|account/i),
    pick(/bilt[_ ]?cash/i, /balance/i),
    pick(/credit/i, /month|fitness|available|balance/i),
    pick(/status|tier|profile|member/i),
  ].filter(Boolean) as string[];
  return [...new Set(names)].slice(0, 4);
}

/** Search a parsed JSON value for a numeric field whose key matches. */
function findNumber(v: unknown, key: RegExp, depth = 0): number | null {
  if (depth > 6 || v == null) return null;
  if (Array.isArray(v)) {
    for (const x of v) { const n = findNumber(x, key, depth + 1); if (n != null) return n; }
    return null;
  }
  if (typeof v === "object") {
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (key.test(k)) {
        if (typeof x === "number") return x;
        if (typeof x === "string" && /^-?\$?[\d,]+(\.\d+)?$/.test(x.trim())) return Number(x.replace(/[$,]/g, ""));
        if (x && typeof x === "object") {
          const inner = findNumber(x, /amount|value|balance|total|available/i, depth + 1);
          if (inner != null) return inner;
        }
      }
    }
    for (const x of Object.values(v as Record<string, unknown>)) {
      const n = findNumber(x, key, depth + 1); if (n != null) return n;
    }
  }
  return null;
}

function findString(v: unknown, key: RegExp, depth = 0): string | null {
  if (depth > 6 || v == null || typeof v !== "object") return null;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (key.test(k) && typeof x === "string") return x;
    const n = findString(x, key, depth + 1); if (n) return n;
  }
  return null;
}

export async function readBalances(s: MemberSession, force = false): Promise<BalanceSnapshot> {
  if (!force && s.balance && Date.now() - s.balance.readAt < BALANCE_CACHE_MS) return s.balance;
  const snap = await withClient(s, async (c) => {
    countCall(s);
    const { tools } = await c.listTools();
    const meta = tools.map((t) => ({
      name: t.name, description: t.description, readOnly: !isWriteTool(t.name),
      requiredArgs: ((t.inputSchema as { required?: string[] })?.required ?? []),
    }));
    s.tools = meta.map(({ name, description, readOnly }) => ({ name, description, readOnly }));
    const chosen = pickBalanceTools(meta);
    const results: { name: string; text: string; json: unknown }[] = [];
    for (const name of chosen) {
      const r = await callReadTool(c, s, name);
      if (r.isError) continue;
      let json: unknown = r.structured ?? null;
      if (!json) { try { json = JSON.parse(r.text); } catch { json = null; } }
      results.push({ name, text: r.text, json });
    }
    const all = results.map((r) => r.json);
    let points = findNumber(all, /^(points?(_?balance)?|available_?points|points_?available|total_?points|pointsBalance)$/i)
      ?? findNumber(all, /points/i);
    let biltCashUsd = findNumber(all, /bilt_?cash|biltCash/i);
    let unusedCreditsUsd = findNumber(all, /(unused|remaining|available)_?credits?|credits?_?(remaining|available|balance)/i);
    let statusTier = findString(all, /^(status|tier|status_?tier|statusLevel|tier_?name)$/i);
    if (points == null || biltCashUsd == null) {
      const raw = results.map((r) => `## ${r.name}\n${r.text}`).join("\n\n");
      if (raw.trim()) {
        const ex = await extractBalances(raw);
        if (ex) {
          points ??= ex.points; biltCashUsd ??= ex.biltCashUsd; unusedCreditsUsd ??= ex.unusedCreditsUsd; statusTier ??= ex.statusTier;
        }
      }
    }
    // A stable, non-PII key for hashing the member reference.
    const idish = findString(all, /^(member_?id|memberId|user_?id|userId)$/i);
    if (idish) s.memberKey = `bilt:${idish}`;
    return {
      points: points == null ? null : Math.round(points), biltCashUsd, unusedCreditsUsd, statusTier,
      toolsUsed: results.map((r) => r.name), readAt: Date.now(),
    } satisfies BalanceSnapshot;
  });
  s.balance = snap;
  s.mcpError = undefined;
  return snap;
}
