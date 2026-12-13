// The Offering rules view: the rules, and what they do to the next classes.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classSessions, listings, studios } from "@/db/schema";
import { forecastSession } from "./engine";
import { classPassRate, verdict, type MarketRate, type Verdict } from "./market-rates";
import { offeredSlots, priceCurve, quoteSeat, rulesOf, validateRules, weeklySlots, type Rules, type SeatQuote, type WeeklySlot } from "./pricing";
import { POINT_VALUE_USD } from "./time";

export type PreviewClass = {
  id: string; offered: boolean; title: string; startsAt: string; booked: number; capacity: number; forecastPct: number;
  seats: number; live: boolean; quote: SeatQuote; market: MarketRate; verdict: Verdict | null;
};
export type RulesView = {
  rules: Rules; pointValueUsd: number;
  week: WeeklySlot[]; offered: string[];
  classes: PreviewClass[];
  suggest: Suggestions;
  curve: { title: string; cashPrice: number; points: { hoursLeft: number; usd: number }[]; market: MarketRate } | null;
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

/** Preview the next 10 classes under `draft` rules and slot choice (or the saved ones). */
export async function rulesView(studioId: string, draft?: Partial<Rules>, now = new Date(), draftSlots?: string[]): Promise<RulesView | null> {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) return null;
  const rules = draft ? validateRules(draft, rulesOf(studio)) : rulesOf(studio);
  const all = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  const liveIds = new Set(db.select().from(listings).all().filter((l) => l.status === "live" || l.status === "sold-out").map((l) => l.sessionId));
  const week = weeklySlots(all, now);
  const offered = draftSlots ?? offeredSlots(studio, week);
  const isOffered = new Set(offered);
  const upcoming = all.filter((s) => new Date(s.startsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 10);

  const classes: PreviewClass[] = [];
  for (const s of upcoming) {
    const f = forecastSession(s, all, now);
    const raw = quoteSeat(rules, s, f.fill, now);
    const on = isOffered.has(s.slotKey);
    const quote: SeatQuote = on || raw.state === "started" ? raw : { ...raw, state: "never", opensInHours: null };
    const market = await classPassRate({ category: s.category, neighborhood: studio.neighborhood, startsAt: s.startsAt, cashPrice: s.cashPrice }, now);
    const open = Math.max(0, s.capacity - s.booked);
    classes.push({
      id: s.id, offered: on, title: s.title, startsAt: s.startsAt, booked: s.booked, capacity: s.capacity, forecastPct: Math.round(f.fill * 100),
      seats: Math.min(rules.maxSeats, open, Math.max(0, Math.ceil(s.capacity * rules.releaseBelowPct) - s.booked)), live: liveIds.has(s.id), quote, market, verdict: quote.state === "on-sale" || quote.state === "not-yet" ? verdict(quote.usd, market) : null,
    });
  }
  const first = classes.find((c) => c.offered) ?? classes[0];
  return {
    rules, pointValueUsd: POINT_VALUE_USD, week, offered, classes, suggest: suggestRules(week, offered),
    curve: first ? { title: first.title, cashPrice: first.quote.cashPrice, points: priceCurve(rules, first.quote.cashPrice), market: first.market } : null,
    summary: {
      onSale: classes.filter((c) => c.quote.state === "on-sale").length,
      competitive: classes.filter((c) => c.verdict === "competitive").length,
      above: classes.filter((c) => c.verdict === "above").length,
      below: classes.filter((c) => c.verdict === "below").length,
      bonusClasses: classes.filter((c) => c.quote.bonusPct > 0).length,
    },
  };
}
