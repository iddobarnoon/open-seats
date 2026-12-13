import { services } from "../integration/services";
import crypto from "node:crypto";

// String Web Access API: web search for public signals near a studio (competitor
// sell-outs, price drops, local events, weather). Server-only: the key never
// reaches the browser. Queries are built from the studio's category, neighborhood
// and trigger params only, never from member data.
//
// Without STRING_API_KEY, or when a call fails, it returns a deterministic
// simulated result set and says so (`simulated: true`), so the demo still runs.

const ENDPOINT = "https://request.usestring.ai/v1/search";

export type WebSearchInput = {
  query: string;
  engine?: string;
  location?: string;
  searchCount?: number;
  dateRange?: string;
};
export type WebResult = { title: string; url: string; snippet: string; source: string; position: number };
export type WebSearchOutput = { query: string; results: WebResult[]; simulated: boolean; error?: string };

export function stringEnabled() {
  const runtime = services.getStore();
  return runtime ? Boolean(runtime.search) : Boolean(process.env.STRING_API_KEY);
}

// The Free plan has a finite credit balance: cache identical queries for 30 minutes.
const cache = new Map<string, { at: number; out: WebSearchOutput }>();
const TTL_MS = 30 * 60 * 1000;

function isResult(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

/**
 * Run one search. `simulate` produces the stand-in results when String isn't
 * available; it gets the query and a stable 0..1 seed.
 */
export async function webSearch(input: WebSearchInput, simulate: (query: string, seed: (salt: string) => number) => WebResult[]): Promise<WebSearchOutput> {
  const key = JSON.stringify(input);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.out;

  const fallback = (error?: string): WebSearchOutput => ({
    query: input.query, simulated: true,
    results: simulate(input.query, (salt) => parseInt(crypto.createHash("sha256").update(input.query + salt).digest("hex").slice(0, 8), 16) / 0xffffffff),
    ...(error ? { error } : {}),
  });

  const runtime = services.getStore();
  if (runtime) {
    if (!runtime.search) return fallback();
    try {
      const rows = await runtime.search(input.query, input.location ?? "New York, NY", input.searchCount ?? 5);
      const results = rows.flatMap((r, i) => r.title && r.url ? [{
        title: r.title, url: r.url, snippet: r.snippet ?? "", source: r.source ?? "", position: r.position ?? i + 1,
      }] : []);
      const out = { query: input.query, results, simulated: false };
      cache.set(key, { at: Date.now(), out });
      return out;
    } catch {
      return fallback("String search unavailable");
    }
  }
  const apiKey = process.env.STRING_API_KEY;
  if (!apiKey) return fallback();

  let out: WebSearchOutput;
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ searchCount: 5, ...input }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn(`[string] search failed: HTTP ${res.status}`);
      return fallback(`String search failed (HTTP ${res.status})`);
    }
    const body: unknown = await res.json();
    const raw = isResult(body) && Array.isArray(body.results) ? body.results : null;
    if (!raw) return fallback("String returned an unexpected response");
    const results = raw.filter(isResult).map((r, i) => ({
      title: String(r.title ?? ""), url: String(r.url ?? ""), snippet: String(r.snippet ?? ""),
      source: String(r.source ?? ""), position: typeof r.position === "number" ? r.position : i + 1,
    })).filter((r) => r.title && r.url);
    out = { query: input.query, results, simulated: false };
  } catch (e) {
    console.warn("[string] search error:", (e as Error).message);
    return fallback("String search unreachable");
  }
  cache.set(key, { at: Date.now(), out });
  return out;
}
