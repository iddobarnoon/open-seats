// What a member would pay for a similar class on ClassPass (SmartRate), to keep
// Open Seats prices competitive.
//
// The plan is for String to run the web search. Its search API isn't wired yet
// (see MISSING.md), so every rate here is a SIMULATED estimate and the UI labels
// it that way. To connect it, implement `searchWithString` and return real
// observations; nothing else needs to change.
import { isOffPeak } from "./pricing";
import { DAY_NAMES, hourLabel, nyParts } from "./time";

export type MarketQuery = { category: string; neighborhood: string; startsAt: string; cashPrice: number };
export type MarketRate = {
  source: "ClassPass SmartRate"; lowUsd: number; typicalUsd: number; highUsd: number;
  simulated: boolean; via: "string" | "estimate";
};
export type Verdict = "competitive" | "above" | "below";

export function searchQuery(q: MarketQuery) {
  const p = nyParts(new Date(q.startsAt));
  return `ClassPass ${q.category} class ${q.neighborhood} New York ${DAY_NAMES[p.dow]} ${hourLabel(p.hour)} credits price`;
}

/** Real search through String. Returns null until the API is connected. */
async function searchWithString(q: MarketQuery): Promise<MarketRate | null> {
  // Needs STRING_SEARCH_API_KEY plus String's search endpoint and response format.
  // Keep the key server-side; send only class type, area and time, never member data.
  if (!process.env.STRING_SEARCH_API_KEY) return null;
  void searchQuery(q); // the query String would run
  return null;
}

function h01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Estimate: SmartRate prices last-minute and off-peak spots lower. Modelled as
 * roughly 65-85% of the studio's drop-in price, lower off-peak and on the day.
 */
function estimate(q: MarketQuery, now: Date): MarketRate {
  const hoursLeft = (new Date(q.startsAt).getTime() - now.getTime()) / 3600000;
  const p = nyParts(new Date(q.startsAt));
  let share = 0.8;
  if (isOffPeak(q.startsAt)) share -= 0.1;
  if (hoursLeft < 24) share -= 0.05;
  share += (h01(`${q.category}|${q.neighborhood}|${p.dow}|${p.hour}`) - 0.5) * 0.08;
  const typical = q.cashPrice * share;
  const r = (n: number) => Math.round(n);
  return { source: "ClassPass SmartRate", lowUsd: r(typical * 0.85), typicalUsd: r(typical), highUsd: r(typical * 1.15), simulated: true, via: "estimate" };
}

const cache = new Map<string, { at: number; rate: MarketRate }>();
const TTL_MS = 6 * 3600 * 1000;

export async function classPassRate(q: MarketQuery, now = new Date()): Promise<MarketRate> {
  const p = nyParts(new Date(q.startsAt));
  const key = `${q.category}|${q.neighborhood}|${p.dow}|${p.hour}|${q.cashPrice}|${Math.floor(now.getTime() / TTL_MS)}`;
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < TTL_MS) return hit.rate;
  const rate = (await searchWithString(q).catch(() => null)) ?? estimate(q, now);
  cache.set(key, { at: now.getTime(), rate });
  return rate;
}

/** Within ClassPass's range is competitive; over the top is above; under the bottom leaves money on the table. */
export function verdict(ourUsd: number, m: MarketRate): Verdict {
  if (ourUsd > m.highUsd) return "above";
  if (ourUsd < m.lowUsd) return "below";
  return "competitive";
}
