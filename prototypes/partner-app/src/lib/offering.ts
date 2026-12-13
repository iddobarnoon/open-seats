// The Offering rules view: the rules, and what they do to the next classes.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classSessions, listings, studios } from "@/db/schema";
import { forecastSession } from "./engine";
import { classPassRate, verdict, type MarketRate, type Verdict } from "./market-rates";
import { priceCurve, quoteSeat, rulesOf, validateRules, type Rules, type SeatQuote } from "./pricing";
import { POINT_VALUE_USD } from "./time";

export type PreviewClass = {
  id: string; title: string; startsAt: string; booked: number; capacity: number; forecastPct: number;
  seats: number; live: boolean; quote: SeatQuote; market: MarketRate; verdict: Verdict | null;
};
export type RulesView = {
  rules: Rules; pointValueUsd: number;
  classes: PreviewClass[];
  curve: { title: string; cashPrice: number; points: { hoursLeft: number; usd: number }[]; market: MarketRate } | null;
  summary: { onSale: number; competitive: number; above: number; below: number; bonusClasses: number };
};

/** Preview the next 10 classes under `draft` rules (or the saved ones). */
export async function rulesView(studioId: string, draft?: Partial<Rules>, now = new Date()): Promise<RulesView | null> {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) return null;
  const rules = draft ? validateRules(draft, rulesOf(studio)) : rulesOf(studio);
  const all = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  const liveIds = new Set(db.select().from(listings).all().filter((l) => l.status === "live" || l.status === "sold-out").map((l) => l.sessionId));
  const upcoming = all.filter((s) => new Date(s.startsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 10);

  const classes: PreviewClass[] = [];
  for (const s of upcoming) {
    const f = forecastSession(s, all, now);
    const quote = quoteSeat(rules, s, f.fill, now);
    const market = await classPassRate({ category: s.category, neighborhood: studio.neighborhood, startsAt: s.startsAt, cashPrice: s.cashPrice }, now);
    const open = Math.max(0, s.capacity - s.booked);
    classes.push({
      id: s.id, title: s.title, startsAt: s.startsAt, booked: s.booked, capacity: s.capacity, forecastPct: Math.round(f.fill * 100),
      seats: Math.min(rules.maxSeats, open), live: liveIds.has(s.id), quote, market, verdict: quote.state === "on-sale" || quote.state === "not-yet" ? verdict(quote.usd, market) : null,
    });
  }
  const first = classes[0];
  return {
    rules, pointValueUsd: POINT_VALUE_USD, classes,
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
