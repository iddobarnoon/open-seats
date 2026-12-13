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
import { db } from "#partner/db";
import { classSessions, ruleSets, slotRules, studios } from "#partner/db/schema";
import { POINT_VALUE_USD, nyParts, pointsToUsd } from "./time";

type Studio = typeof studios.$inferSelect;
export type NeverRelease = { holiday?: boolean; dow: number; startHour: number; endHour: number };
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
  floorPoints: [400, 20000], releaseWindowHours: [2, 168], maxSeats: [1, 30], slowSlotBonusPct: [0, 0.25], releaseBelowPct: [0.3, 1],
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
    if (v == null || v === base[k]) return;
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
      return b.holiday ? { dow, startHour, endHour, holiday: true } : { dow, startHour, endHour };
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
  return rules.neverRelease.some((b) => b.holiday ? isFederalHoliday(p)
    : b.dow === p.dow && p.hour >= b.startHour && p.hour < b.endHour);
}

// Actual US federal holiday dates in the studio's New York calendar.
function isFederalHoliday({ m, d, dow }: ReturnType<typeof nyParts>) {
  const month = m + 1;
  if (["1-1", "6-19", "7-4", "11-11", "12-25"].includes(`${month}-${d}`)) return true;
  if (month === 11) return dow === 4 && d >= 22 && d <= 28;
  if (dow !== 1) return false;
  return ((month === 1 || month === 2) && d >= 15 && d <= 21)
    || (month === 5 && d >= 25) || (month === 9 && d <= 7) || (month === 10 && d >= 8 && d <= 14);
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
  key: string; title: string; dow: number; hour: number; minute: number; cashPrice: number; capacity: number;
  avgFillPct: number | null; currentFillPct: number | null; offPeak: boolean; why: string;
  /** Off-peak and usually under BEST_BET_FILL full: the classes Open Seats helps most. */
  bestBet: boolean;
  /** The last (up to) six weeks of this class, oldest first: what "usually" is made of. */
  recent: { date: string; pct: number }[];
  /** The next one on the calendar, as booked so far. */
  next: { startsAt: string; booked: number; capacity: number } | null;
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
      key, title: sample.title, dow: p.dow, hour: p.hour, minute: p.minute, cashPrice: sample.cashPrice, capacity: sample.capacity,
      avgFillPct: fill == null ? null : Math.round(fill * 100),
      currentFillPct: next ? Math.round((next.booked / next.capacity) * 100) : null, offPeak: slow || daytime,
      bestBet: (slow || daytime) && fill != null && fill < BEST_BET_FILL,
      recent: [...past].reverse().map((x) => ({ date: x.startsAt, pct: Math.round((x.booked / x.capacity) * 100) })),
      next: next ? { startsAt: next.startsAt, booked: next.booked, capacity: next.capacity } : null,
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

// ---- Rule sets: different rules for different classes --------------------------------------
//
// Every studio has a default set, "Standard" (the rule columns on studio). The owner can add
// named sets ("Late morning", "Evenings") and point each weekly class at one. A class can also
// change single values for itself; everything else follows its set, so editing the set later
// still reaches it. Never-release times are studio-wide: they're about the calendar.

export const STANDARD = "standard";
export const MAX_RULE_SETS = 8;
export const SET_FIELDS = ["floorPoints", "releaseWindowHours", "maxSeats", "slowSlotBonusPct", "releaseBelowPct"] as const;
export type SetField = (typeof SET_FIELDS)[number];
export type SetRules = Pick<Rules, SetField>;
export type RuleSet = { id: string; name: string; rules: SetRules };
export type SlotRule = { set: string; overrides: Partial<SetRules> };
/** Everything the Offering rules page edits. `rules` is the Standard set plus studio-wide never-release times. */
export type Plan = { rules: Rules; slots: string[]; sets: RuleSet[]; assign: Record<string, SlotRule> };
export type PlanDraft = { rules?: Partial<Rules>; slots?: string[]; sets?: RuleSet[]; assign?: Record<string, SlotRule> };

export const pickSet = (r: Rules): SetRules => ({
  floorPoints: r.floorPoints, releaseWindowHours: r.releaseWindowHours, maxSeats: r.maxSeats,
  slowSlotBonusPct: r.slowSlotBonusPct, releaseBelowPct: r.releaseBelowPct,
});
const onlySetFields = (o: Partial<SetRules> | undefined): Partial<SetRules> => {
  const out: Partial<SetRules> = {};
  for (const k of SET_FIELDS) if (o?.[k] != null) out[k] = o[k];
  return out;
};

export function planOf(studio: Studio, slots: WeeklySlot[]): Plan {
  const sets = db.select().from(ruleSets).where(eq(ruleSets.studioId, studio.id)).all()
    .sort((a, b) => a.position - b.position)
    .map((r) => ({ id: r.id, name: r.name, rules: pickSet({ ...r, neverRelease: [] }) }));
  const known = new Set(slots.map((s) => s.key));
  const assign: Record<string, SlotRule> = {};
  for (const r of db.select().from(slotRules).where(eq(slotRules.studioId, studio.id)).all()) {
    if (known.has(r.slotKey)) assign[r.slotKey] = { set: r.ruleSetId, overrides: JSON.parse(r.overrides) as Partial<SetRules> };
  }
  return { rules: rulesOf(studio), slots: offeredSlots(studio, slots), sets, assign };
}

/** Apply a draft on top of the saved plan, checking every value. Throws RulesError. */
export function validatePlan(draft: PlanDraft, base: Plan, slots: WeeklySlot[]): Plan {
  const rules = draft.rules ? validateRules(draft.rules, base.rules) : base.rules;
  const known = new Set(slots.map((s) => s.key));
  const slotList = draft.slots ? [...new Set(draft.slots)].filter((k) => known.has(k)) : base.slots;

  let sets = base.sets;
  if (draft.sets) {
    if (!Array.isArray(draft.sets) || draft.sets.length > MAX_RULE_SETS) throw new RulesError(`Up to ${MAX_RULE_SETS} rule sets besides Standard`);
    const names = new Set<string>(["standard"]);
    sets = draft.sets.map((x, i) => {
      const name = String(x?.name ?? "").trim().slice(0, 40);
      if (!name) throw new RulesError("Give each rule set a name");
      if (names.has(name.toLowerCase())) throw new RulesError(`There's already a rule set called ${name}`);
      names.add(name.toLowerCase());
      const id = typeof x.id === "string" && /^[a-z0-9_-]{1,40}$/.test(x.id) && x.id !== STANDARD ? x.id : `set_${i}_${Date.now().toString(36)}`;
      const r = validateRules(onlySetFields(x.rules), rules);
      return { id, name, rules: pickSet(r) };
    });
  }
  const setIds = new Set([STANDARD, ...sets.map((x) => x.id)]);

  let assign = base.assign;
  if (draft.assign) {
    assign = {};
    for (const [key, a] of Object.entries(draft.assign)) {
      if (!known.has(key)) continue;
      const set = setIds.has(a?.set) ? a.set : STANDARD;
      const inherited = set === STANDARD ? rules : { ...rules, ...sets.find((x) => x.id === set)!.rules };
      const overrides = onlySetFields(a?.overrides);
      validateRules(overrides, inherited); // throws on out-of-range values
      // Keep only values that differ from the set, so the class follows later set edits.
      for (const k of SET_FIELDS) if (overrides[k] != null && Math.abs(Number(overrides[k]) - inherited[k]) < 1e-9) delete overrides[k];
      if (set !== STANDARD || Object.keys(overrides).length) assign[key] = { set, overrides };
    }
  } else {
    // Sets that were removed send their classes back to Standard.
    assign = Object.fromEntries(Object.entries(assign).map(([k, a]) => [k, setIds.has(a.set) ? a : { ...a, set: STANDARD }]));
  }
  return { rules, slots: slotList, sets, assign };
}

/** The rules one weekly class runs under: its set, then its own tweaks. */
export function rulesFor(plan: Plan, slotKey: string): Rules {
  const a = plan.assign[slotKey];
  if (!a) return plan.rules;
  const set = a.set === STANDARD ? undefined : plan.sets.find((x) => x.id === a.set);
  return { ...plan.rules, ...(set?.rules ?? {}), ...a.overrides };
}

export const setNameOf = (plan: Plan, slotKey: string) => {
  const id = plan.assign[slotKey]?.set ?? STANDARD;
  return id === STANDARD ? "Standard" : plan.sets.find((x) => x.id === id)?.name ?? "Standard";
};

export function savePlan(studioId: string, draft: PlanDraft, slots: WeeklySlot[]): Plan {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) throw new RulesError("Unknown studio");
  const plan = validatePlan(draft, planOf(studio, slots), slots);
  db.transaction((tx) => {
    tx.update(studios).set({
      minPointsPrice: plan.rules.floorPoints, releaseWindowHours: plan.rules.releaseWindowHours, maxDiscountSeatsPerClass: plan.rules.maxSeats,
      slowSlotBonusPct: plan.rules.slowSlotBonusPct, releaseBelowPct: plan.rules.releaseBelowPct, blackoutTimes: JSON.stringify(plan.rules.neverRelease),
      offeredSlots: JSON.stringify(plan.slots),
    }).where(eq(studios.id, studioId)).run();
    tx.delete(ruleSets).where(eq(ruleSets.studioId, studioId)).run();
    plan.sets.forEach((x, i) => tx.insert(ruleSets).values({ id: x.id, studioId, name: x.name, position: i, ...x.rules }).run());
    tx.delete(slotRules).where(eq(slotRules.studioId, studioId)).run();
    for (const [slotKey, a] of Object.entries(plan.assign)) {
      tx.insert(slotRules).values({ studioId, slotKey, ruleSetId: a.set, overrides: JSON.stringify(a.overrides) }).run();
    }
  });
  return plan;
}

/** The studio's saved plan, ready to resolve rules per class. */
export function loadPlan(studioId: string, now = new Date()): Plan | null {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) return null;
  const all = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  return planOf(studio, weeklySlots(all, now));
}

/**
 * Add one rule set (or update the one with the same name), move `keys` into it and put them on
 * Open Seats. Used when the owner confirms a rule set the concierge proposed.
 */
export function addRuleSet(studioId: string, input: { name: unknown; keys: unknown; rules: Partial<SetRules> }, slots: WeeklySlot[]): Plan {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) throw new RulesError("Unknown studio");
  const plan = planOf(studio, slots);
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (!name || name.toLowerCase() === "standard") throw new RulesError("Give the rule set a name");
  const known = new Set(slots.map((s) => s.key));
  const keys = Array.isArray(input.keys) ? input.keys.filter((k): k is string => typeof k === "string" && known.has(k)) : [];
  if (!keys.length) throw new RulesError("Pick at least one class for the rule set");
  const existing = plan.sets.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (!existing && plan.sets.length >= MAX_RULE_SETS) throw new RulesError(`Up to ${MAX_RULE_SETS} rule sets besides Standard`);
  const id = existing?.id ?? `set_${Date.now().toString(36)}`;
  const rules = pickSet(validateRules(onlySetFields(input.rules), { ...plan.rules, ...(existing?.rules ?? {}) }));
  const sets = existing ? plan.sets.map((x) => x.id === id ? { ...x, rules } : x) : [...plan.sets, { id, name, rules }];
  const assign = { ...plan.assign };
  for (const k of keys) assign[k] = { set: id, overrides: plan.assign[k]?.overrides ?? {} };
  return savePlan(studioId, { sets, assign, slots: [...new Set([...plan.slots, ...keys])] }, slots);
}
