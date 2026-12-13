import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";

// Server-side session store. The browser only holds an opaque, httpOnly
// session id; Bilt MCP tokens never leave the server (no localStorage).

export type McpTokens = {
  accessToken: string;
  refreshToken?: string;
  accessExpiresAt: number; // ms epoch (15 min per Bilt docs)
  refreshExpiresAt?: number; // up to 5 days
};

export type BalanceSnapshot = {
  points: number | null;
  biltCashUsd: number | null;
  unusedCreditsUsd: number | null;
  statusTier: string | null;
  toolsUsed: string[];
  readAt: number;
};

export type MemberSession = {
  id: string;
  tokens?: McpTokens;
  memberKey?: string; // stable id derived from MCP data, hashed before use
  balance?: BalanceSnapshot;
  tools?: { name: string; description?: string; readOnly: boolean }[];
  mcpError?: string;
  callLog: number[]; // timestamps of MCP tool calls, for the 60/min limit
};

const COOKIE = "os_sid";
const g = globalThis as unknown as { __osSessions?: Map<string, MemberSession> };
const store = (g.__osSessions ??= new Map());

export async function getSession(create = true): Promise<MemberSession | null> {
  const jar = await cookies();
  const sid = jar.get(COOKIE)?.value;
  if (sid && store.has(sid)) return store.get(sid)!;
  if (!create) return null;
  const id = crypto.randomBytes(24).toString("base64url");
  const s: MemberSession = { id, callLog: [] };
  store.set(id, s);
  jar.set(COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 5 });
  return s;
}

export function getSessionById(id: string) {
  return store.get(id) ?? null;
}

// Short-lived PKCE state for the OAuth round trip.
type Pending = { verifier: string; sessionId: string; createdAt: number };
const gp = globalThis as unknown as { __osPkce?: Map<string, Pending> };
const pending = (gp.__osPkce ??= new Map());

export function putPkce(state: string, p: Pending) {
  for (const [k, v] of pending) if (Date.now() - v.createdAt > 10 * 60_000) pending.delete(k);
  pending.set(state, p);
}
export function takePkce(state: string) {
  const p = pending.get(state);
  pending.delete(state);
  return p && Date.now() - p.createdAt < 10 * 60_000 ? p : null;
}

/** Hashed member reference: the only member identifier stored or shown to partners. */
export function memberRef(s: MemberSession) {
  const key = s.memberKey ?? "demo-member";
  return crypto.createHash("sha256").update(`member:${key}`).digest("hex").slice(0, 16);
}
