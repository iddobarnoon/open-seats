// The Offering rules view: the rules, and what they do to the next classes.
import { eq } from "drizzle-orm";
import { db } from "#partner/db";
import { classSessions, listings, studios } from "#partner/db/schema";
import { forecastSession } from "./engine";
import { classPassRate, verdict, type MarketRate, type Verdict } from "./market-rates";
import { STANDARD, planOf, priceCurve, quoteSeat, rulesFor, setNameOf, validatePlan, weeklySlots, type Plan, type PlanDraft, type Rules, type SeatQuote, type WeeklySlot } from "./pricing";
import { findPatterns, type SetProposal } from "./patterns";
import { POINT_VALUE_USD } from "./time";

export type PreviewClass = {
  id: string; offered: boolean; title: string; startsAt: string; booked: number; capacity: number; forecastPct: number;
  seats: number; live: boolean; quote: SeatQuote; market: MarketRate; verdict: Verdict | null;
  slotKey: string; setName: string;
};
export type Curve = { title: string; cashPrice: number; points: { hoursLeft: number; usd: number }[]; market: MarketRate };
export type RulesView = {
  rules: Rules; pointValueUsd: number;
  week: WeeklySlot[]; offered: string[];
  classes: PreviewClass[];
  suggest: Suggestions;
  curve: Curve | null;
  /** Rule sets, which set each class uses, and per-class tweaks. */
  plan: Plan;
  /** Per rule set ("standard" or a set id): suggestions from that set's own classes, and its price curve. */
  setSuggest: Record<string, Suggestions>;
  curves: Record<string, Curve | null>;
  /** Groups of classes that sell differently from the rest of the week, each a proposed rule set. */
  patterns: SetProposal[];
  summary: { onSale: number; competitive: number; above: number; below: number; bonusClasses: number };
};

export type Suggestion = { value: number; why: string };
export type Suggestions = { releaseWindowHours: Suggestion; releaseBelowPct: Suggestion };

/** Suggested release window and fill cap, from how full the picked classes usually finish. */
export function suggestRules(week: WeeklySlot[], offered: string[]): Suggestions {
  const on = new Set(offered);
  const fills = (list: WeeklySlot[]) => list.map((s) => s.avgFillPct).filter((n): n is number => n != null);
  const picked = fills(week.filter((s) => on.has(s.key)));
  const base = picked.length ? picked : fills(week);
  const avg = base.length ? Math.round(base.reduce((a, b) => a + b, 0) / base.length) : 50;
  const who = picked.length ? "Your picked classes" : "Your classes";
  const hours = avg < 35 ? 48 : avg < 55 ? 24 : 12;
  const cap = Math.min(90, Math.max(50, Math.round((avg + 25) / 5) * 5));
  return {
    releaseWindowHours: {
      value: hours,
      why: hours === 48 ? `${who} usually finish ${avg}% full, so they need time to sell. 48h gives members two days to find them.`
        : hours === 24 ? `${who} usually finish ${avg}% full. 24h catches last-minute bookers without undercutting early ones.`
        : `${who} usually finish ${avg}% full on their own. 12h only fills the last gaps.`,
    },
    releaseBelowPct: {
      value: cap / 100,
      why: `${who} usually finish ${avg}% full. Stopping at ${cap}% keeps the rest of the room for full-price bookings.`,
    },
  };
}

/** Preview the next 10 classes under a draft plan (or the saved one). */
export async function rulesView(studioId: string, draft?: PlanDraft, now = new Date()): Promise<RulesView | null> {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) return null;
  const all = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  const liveIds = new Set(db.select().from(listings).all().filter((l) => l.status === "live" || l.status === "sold-out").map((l) => l.sessionId));
  const week = weeklySlots(all, now);
  const saved = planOf(studio, week);
  const plan = draft ? validatePlan(draft, saved, week) : saved;
  const { rules, slots: offered } = plan;
  const isOffered = new Set(offered);
  const upcoming = all.filter((s) => new Date(s.startsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const classes: PreviewClass[] = [];
  for (const s of upcoming.slice(0, 10)) {
    const r = rulesFor(plan, s.slotKey);
    const f = forecastSession(s, all, now);
    const raw = quoteSeat(r, s, f.fill, now);
    const on = isOffered.has(s.slotKey);
    const quote: SeatQuote = on || raw.state === "started" ? raw : { ...raw, state: "never", opensInHours: null };
    const market = await classPassRate({ category: s.category, neighborhood: studio.neighborhood, startsAt: s.startsAt, cashPrice: s.cashPrice }, now);
    const open = Math.max(0, s.capacity - s.booked);
    classes.push({
      id: s.id, offered: on, title: s.title, startsAt: s.startsAt, booked: s.booked, capacity: s.capacity, forecastPct: Math.round(f.fill * 100),
      seats: Math.min(r.maxSeats, open, Math.max(0, Math.ceil(s.capacity * r.releaseBelowPct) - s.booked)), live: liveIds.has(s.id), quote, market, verdict: quote.state === "on-sale" || quote.state === "not-yet" ? verdict(quote.usd, market) : null,
      slotKey: s.slotKey, setName: setNameOf(plan, s.slotKey),
    });
  }

  // One curve and one set of suggestions per rule set, from that set's own classes.
  const setOf = (key: string) => plan.assign[key]?.set ?? STANDARD;
  const setSuggest: Record<string, Suggestions> = {};
  const curves: Record<string, Curve | null> = {};
  for (const id of [STANDARD, ...plan.sets.map((x) => x.id)]) {
    const keys = offered.filter((k) => setOf(k) === id);
    setSuggest[id] = suggestRules(week, keys);
    const setRules: Rules = id === STANDARD ? rules : { ...rules, ...plan.sets.find((x) => x.id === id)!.rules };
    const sample = upcoming.find((s) => keys.includes(s.slotKey)) ?? upcoming.find((s) => isOffered.has(s.slotKey)) ?? upcoming[0];
    curves[id] = sample ? {
      title: sample.title, cashPrice: sample.cashPrice, points: priceCurve(setRules, sample.cashPrice),
      market: await classPassRate({ category: sample.category, neighborhood: studio.neighborhood, startsAt: sample.startsAt, cashPrice: sample.cashPrice }, now),
    } : null;
  }

  return {
    rules, pointValueUsd: POINT_VALUE_USD, week, offered, classes, suggest: setSuggest[STANDARD], curve: curves[STANDARD] ?? null,
    plan, setSuggest, curves, patterns: findPatterns(week, plan),
    summary: {
      onSale: classes.filter((c) => c.quote.state === "on-sale").length,
      competitive: classes.filter((c) => c.verdict === "competitive").length,
      above: classes.filter((c) => c.verdict === "above").length,
      below: classes.filter((c) => c.verdict === "below").length,
      bonusClasses: classes.filter((c) => c.quote.bonusPct > 0).length,
    },
  };
}
