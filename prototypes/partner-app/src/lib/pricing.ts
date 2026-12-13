// Offering rules and the seat pricing they drive.
//
// The owner sets five rules once. For every empty seat, Open Seats then decides
// whether it can be sold yet and at what price:
//   - nothing is released before the release window opens, or in a never-release time;
//   - at release a seat is 10% off the drop-in price, and the price glides down
//     to the owner's floor as class time gets closer (never below it);
//   - slow slots (forecast under half full, or weekday daytime) add a Bilt Cash
//     bonus for the member, paid as a percentage of the seat price.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classSessions, studios } from "@/db/schema";
import { POINT_VALUE_USD, nyParts, pointsToUsd } from "./time";

type Studio = typeof studios.$inferSelect;
export type NeverRelease = { dow: number; startHour: number; endHour: number };
export type Rules = {
  floorPoints: number; releaseWindowHours: number; maxSeats: number; slowSlotBonusPct: number; neverRelease: NeverRelease[];
  /** Only release seats while the class is booked below this share of capacity (0.3–1). */
  releaseBelowPct: number;
};

export const RELEASE_DISCOUNT = 0.1; // off drop-in price when seats first go on sale
export const SLOW_FILL = 0.5;
export const BEST_BET_FILL = 0.4;
// The Bilt Cash bonus on slow slots is switched off for now; the rule is kept so it can come back.
export const SLOW_SLOT_BONUS_ON = false;
export const LIMITS = {
  floorPoints: [400, 20000], releaseWindowHours: [2, 168], maxSeats: [1, 20], slowSlotBonusPct: [0, 0.25], releaseBelowPct: [0.3, 1],
} as const;

export function rulesOf(studio: Studio): Rules {
  return {
    floorPoints: studio.minPointsPrice,
    releaseWindowHours: studio.releaseWindowHours,
    maxSeats: studio.maxDiscountSeatsPerClass,
    slowSlotBonusPct: studio.slowSlotBonusPct,
    releaseBelowPct: studio.releaseBelowPct,
    neverRelease: JSON.parse(studio.blackoutTimes) as NeverRelease[],
  };
}

export class RulesError extends Error {}

/** Validate a partial change; throws RulesError with a sentence the owner can read. */
export function validateRules(patch: Partial<Rules>, base: Rules): Rules {
  const out = { ...base };
  const num = (k: keyof typeof LIMITS, label: string, round = true) => {
    const v = patch[k];
    if (v == null) return;
    const n = Number(v);
    const [lo, hi] = LIMITS[k];
    if (!Number.isFinite(n) || n < lo || n > hi) throw new RulesError(`${label} must be between ${lo} and ${hi}`);
    (out as Record<string, unknown>)[k] = round ? Math.round(n) : Math.round(n * 100) / 100;
  };
  num("floorPoints", "Floor price (points)");
  num("releaseWindowHours", "Release window (hours)");
  num("maxSeats", "Max seats per class");
  num("slowSlotBonusPct", "Bilt Cash bonus", false);
  num("releaseBelowPct", "Release below (share of capacity)", false);
  if (patch.neverRelease != null) {
    if (!Array.isArray(patch.neverRelease) || patch.neverRelease.length > 14) throw new RulesError("Up to 14 never-release times");
    out.neverRelease = patch.neverRelease.map((b) => {
      const dow = Math.round(Number(b.dow)), startHour = Math.round(Number(b.startHour)), endHour = Math.round(Number(b.endHour));
      if (!(dow >= 0 && dow <= 6 && startHour >= 0 && endHour <= 24 && startHour < endHour)) {
        throw new RulesError("Each never-release time needs a day and a start before its end");
      }
      return { dow, startHour, endHour };
    });
  }
  return out;
}

export function saveRules(studioId: string, patch: Partial<Rules>): Rules {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) throw new RulesError("Unknown studio");
  const next = validateRules(patch, rulesOf(studio));
  db.update(studios).set({
    minPointsPrice: next.floorPoints, releaseWindowHours: next.releaseWindowHours, maxDiscountSeatsPerClass: next.maxSeats,
    slowSlotBonusPct: next.slowSlotBonusPct, releaseBelowPct: next.releaseBelowPct, blackoutTimes: JSON.stringify(next.neverRelease),
  }).where(eq(studios.id, studioId)).run();
  return next;
}

export function inNeverRelease(rules: Rules, iso: string) {
  const p = nyParts(new Date(iso));
  return rules.neverRelease.some((b) => b.dow === p.dow && p.hour >= b.startHour && p.hour < b.endHour);
}

/** Weekday classes that start before 5pm are off-peak. */
export function isOffPeak(iso: string) {
  const p = nyParts(new Date(iso));
  return p.dow >= 1 && p.dow <= 5 && p.hour < 17;
}

const round100 = (n: number) => Math.round(n / 100) * 100;

/** Points price at `hoursLeft` before class, under these rules. */
export function pointsAt(rules: Rules, cashPrice: number, hoursLeft: number) {
  const cashPts = cashPrice / POINT_VALUE_USD;
  const floor = Math.min(rules.floorPoints, round100(cashPts));
  const start = Math.max(floor, cashPts * (1 - RELEASE_DISCOUNT));
  const progress = Math.min(1, Math.max(0, 1 - hoursLeft / rules.releaseWindowHours));
  return Math.max(floor, round100(start - (start - floor) * progress));
}

export type SeatQuote = {
  /** "full": booked at or above the owner's release-below cap, so no seats are released. */
  state: "on-sale" | "not-yet" | "never" | "full" | "started";
  opensInHours: number | null;
  points: number; usd: number; cashPrice: number; offPct: number;
  slow: boolean; offPeak: boolean; bonusPct: number; bonusUsd: number;
};

export function quoteSeat(rules: Rules, s: { startsAt: string; cashPrice: number; booked?: number; capacity?: number }, forecastFill: number, now = new Date()): SeatQuote {
  const hoursLeft = (new Date(s.startsAt).getTime() - now.getTime()) / 3600000;
  const offPeak = isOffPeak(s.startsAt);
  const slow = forecastFill < SLOW_FILL || offPeak;
  const points = pointsAt(rules, s.cashPrice, Math.max(0, Math.min(hoursLeft, rules.releaseWindowHours)));
  const usd = pointsToUsd(points);
  const bonusPct = SLOW_SLOT_BONUS_ON && slow ? rules.slowSlotBonusPct : 0;
  const tooFull = s.booked != null && s.capacity ? s.booked / s.capacity >= rules.releaseBelowPct : false;
  const state = hoursLeft <= 0 ? "started" : inNeverRelease(rules, s.startsAt) ? "never" : tooFull ? "full" : hoursLeft > rules.releaseWindowHours ? "not-yet" : "on-sale";
  return {
    state, opensInHours: state === "not-yet" ? Math.ceil(hoursLeft - rules.releaseWindowHours) : null,
    points, usd, cashPrice: s.cashPrice, offPct: Math.max(0, Math.round((1 - usd / s.cashPrice) * 100)),
    slow, offPeak, bonusPct, bonusUsd: Math.round(usd * bonusPct * 100) / 100,
  };
}

/** Price over the release window, for the chart: hours left → $ */
export function priceCurve(rules: Rules, cashPrice: number, steps = 24) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const h = rules.releaseWindowHours * (1 - i / steps);
    return { hoursLeft: Math.round(h * 10) / 10, usd: pointsToUsd(pointsAt(rules, cashPrice, h)) };
  });
}

// ---- Which weekly classes are on Open Seats ----------------------------------------------

type Session = typeof classSessions.$inferSelect;
export type WeeklySlot = {
  key: string; title: string; dow: number; hour: number; cashPrice: number;
  avgFillPct: number | null; currentFillPct: number | null; offPeak: boolean; why: string;
  /** Off-peak and usually under BEST_BET_FILL full: the classes Open Seats helps most. */
  bestBet: boolean;
};

/** One entry per weekly class (slotKey), with how full it usually runs. */
export function weeklySlots(sessions: Session[], now = new Date()): WeeklySlot[] {
  const byKey = new Map<string, Session[]>();
  for (const s of sessions) byKey.set(s.slotKey, [...(byKey.get(s.slotKey) ?? []), s]);
  const out: WeeklySlot[] = [];
  for (const [key, list] of byKey) {
    const past = list.filter((s) => new Date(s.startsAt) < now).sort((a, b) => b.startsAt.localeCompare(a.startsAt)).slice(0, 6);
    const fill = past.length ? past.reduce((a, s) => a + s.booked / s.capacity, 0) / past.length : null;
    const sample = list[list.length - 1];
    const next = list.filter((s) => new Date(s.startsAt) >= now).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    const p = nyParts(new Date(sample.startsAt));
    const daytime = p.dow >= 1 && p.dow <= 5 && p.hour < 17;
    const slow = fill != null && fill < SLOW_FILL;
    out.push({
      key, title: sample.title, dow: p.dow, hour: p.hour, cashPrice: sample.cashPrice,
      avgFillPct: fill == null ? null : Math.round(fill * 100),
      currentFillPct: next ? Math.round((next.booked / next.capacity) * 100) : null, offPeak: slow || daytime,
      bestBet: (slow || daytime) && fill != null && fill < BEST_BET_FILL,
      why: slow ? `Usually ${Math.round(fill! * 100)}% full` : daytime ? "Weekday daytime" : fill != null ? `Usually ${Math.round(fill * 100)}% full` : "New class",
    });
  }
  return out.sort((a, b) => ((a.dow + 6) % 7) - ((b.dow + 6) % 7) || a.hour - b.hour);
}

/** The slotKeys on Open Seats. Until the owner chooses, that is every off-peak class. */
export function offeredSlots(studio: Studio, slots: WeeklySlot[]): string[] {
  if (studio.offeredSlots != null) {
    const known = new Set(slots.map((s) => s.key));
    return (JSON.parse(studio.offeredSlots) as string[]).filter((k) => known.has(k));
  }
  return slots.filter((s) => s.offPeak).map((s) => s.key);
}

export function saveOfferedSlots(studioId: string, keys: unknown): string[] {
  if (!Array.isArray(keys) || keys.some((k) => typeof k !== "string")) throw new RulesError("Pick classes from your schedule");
  const mine = new Set(db.select({ k: classSessions.slotKey }).from(classSessions).where(eq(classSessions.studioId, studioId)).all().map((r) => r.k));
  const next = [...new Set(keys as string[])].filter((k) => mine.has(k));
  db.update(studios).set({ offeredSlots: JSON.stringify(next) }).where(eq(studios.id, studioId)).run();
  return next;
}
