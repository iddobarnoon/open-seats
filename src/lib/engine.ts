import "server-only";
import { and, eq, gte, lt, desc, inArray } from "drizzle-orm";
import crypto from "node:crypto";
import { db, studios, classSessions, demandSignals, recommendations, listings } from "@/db";
import { DAY_NAMES, hourLabel, nyParts, whenLabel, POINT_VALUE_USD, pointsToUsd, pts, usd } from "./time";
import { phraseRecommendations } from "./claude";

type Studio = typeof studios.$inferSelect;
type Session = typeof classSessions.$inferSelect;
type Signal = typeof demandSignals.$inferSelect;

export const PRIVACY_MIN_MEMBERS = 10;
const NEARBY_MILES = 1;
const FILL_THRESHOLD = 0.6;
const FILL_WINDOW_HOURS = 48;
const SHIFT_THRESHOLD = 0.5;
const SHIFT_MIN_WEEKS = 4;

export const NEIGHBORHOODS: Record<string, { lat: number; lng: number }> = {
  "East Village": { lat: 40.7265, lng: -73.9815 },
  "Lower East Side": { lat: 40.718, lng: -73.988 },
};

export function miles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Aggregated signals only, and never one under the privacy floor. */
export function safeSignals(): Signal[] {
  return db.select().from(demandSignals).where(gte(demandSignals.memberCount, PRIVACY_MIN_MEMBERS)).all();
}

export function signalsNear(studio: Studio): Signal[] {
  return safeSignals().filter((s) => {
    const c = NEIGHBORHOODS[s.neighborhood];
    return c && miles(c, studio) <= NEARBY_MILES;
  });
}

/** "$4,200 of Bilt Cash expires within a mile of you in the next 30 days." */
export function expiringCashNear(studio: Studio) {
  const sig = signalsNear(studio);
  const total = sig.reduce((a, s) => a + s.expiringBiltCashUsd, 0);
  return Math.round(total / 100) * 100;
}

// ---------- Forecast ----------

/** Share of final bookings typically in by N days before class. */
export function bookingCurve(days: number) {
  return days <= 0.25 ? 0.95 : days <= 1 ? 0.8 : days <= 2 ? 0.7 : days <= 4 ? 0.55 : days <= 7 ? 0.4 : 0.25;
}

export type Forecast = { fill: number; histFill: number | null; histWeeks: number; pace: number; reason: string };

export function forecastSession(s: Session, history: Session[], now = new Date()): Forecast {
  const past = history
    .filter((h) => h.slotKey === s.slotKey && new Date(h.startsAt) < now)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    .slice(0, 6);
  const histFill = past.length ? past.reduce((a, h) => a + h.booked / h.capacity, 0) / past.length : null;
  const days = (new Date(s.startsAt).getTime() - now.getTime()) / 86400000;
  const current = s.booked / s.capacity;
  const pace = Math.min(1, current / bookingCurve(days));
  const fill = histFill == null ? pace : 0.5 * histFill + 0.5 * pace;

  // top reason, in plain text
  let reason: string;
  if (histFill != null && histFill < FILL_THRESHOLD) {
    reason = `This slot has averaged ${Math.round(histFill * 100)}% full over the last ${past.length} weeks`;
  } else if (pace < FILL_THRESHOLD) {
    reason = `Bookings are behind pace: ${s.booked} of ${s.capacity} seats with ${Math.max(1, Math.round(days * 24))} hours to go`;
  } else {
    reason = `On pace: ${s.booked} of ${s.capacity} booked, similar slots usually fill`;
  }
  return { fill: Math.round(fill * 100) / 100, histFill, histWeeks: past.length, pace, reason };
}

/** Locked points price: cash price minus the merchant's discount, never below the floor. */
export function lockedPointsPrice(studio: Studio, cashPrice: number) {
  const discounted = (cashPrice * (1 - studio.discountPct)) / POINT_VALUE_USD;
  return Math.max(studio.minPointsPrice, Math.round(discounted / 100) * 100);
}

function inBlackout(studio: Studio, iso: string) {
  const p = nyParts(new Date(iso));
  const bl = JSON.parse(studio.blackoutTimes) as { dow: number; startHour: number; endHour: number }[];
  return bl.some((b) => b.dow === p.dow && p.hour >= b.startHour && p.hour < b.endHour);
}

function shortTitle(title: string) {
  return title.toLowerCase().replace(/ basics| 45| night| intensive/g, "").trim();
}

// ---------- Rules ----------

export type Draft = {
  type: "fill" | "create" | "shift";
  topReason: string;
  template: string; // deterministic card text
  smsText: string;
  estimatedImpactUsd: number;
  targetSessionId: string | null;
  payload: Record<string, unknown>;
};

export function computeRecommendations(studio: Studio, now = new Date()): Draft[] {
  if (!studio.isBiltPartner) return [];
  const all = db.select().from(classSessions).where(eq(classSessions.studioId, studio.id)).all();
  const drafts: Draft[] = [];

  // FILL: forecast < 60%, starting within 48h, not already discounted, not a blackout.
  const liveSessionIds = new Set(
    db.select({ sid: listings.sessionId }).from(listings).where(inArray(listings.status, ["live", "sold-out", "approved"])).all().map((r) => r.sid),
  );
  const soon = all.filter((s) => {
    const h = (new Date(s.startsAt).getTime() - now.getTime()) / 3600000;
    return h > 0 && h <= FILL_WINDOW_HOURS;
  });
  const fillCandidates = soon
    .map((s) => ({ s, f: forecastSession(s, all, now) }))
    .filter(({ s, f }) => f.fill < FILL_THRESHOLD && !liveSessionIds.has(s.id) && !inBlackout(studio, s.startsAt))
    .sort((a, b) => a.f.fill - b.f.fill);
  const best = fillCandidates[0];
  if (best) {
    const { s, f } = best;
    const expectedSeats = Math.round(f.fill * s.capacity);
    const seats = Math.max(1, Math.min(studio.maxDiscountSeatsPerClass, s.capacity - Math.max(expectedSeats, s.booked)));
    const price = lockedPointsPrice(studio, s.cashPrice);
    const priceUsd = pointsToUsd(price);
    const impact = Math.round(seats * priceUsd);
    const when = whenLabel(s.startsAt, now);
    drafts.push({
      type: "fill",
      topReason: f.reason,
      template: `${when} ${shortTitle(s.title)} class is forecast at ${Math.round(f.fill * 100)}%. Post ${seats} seats at ${pts(price)}? Est. +${usd(impact)}.`,
      smsText: `Open Seats: ${seats} open seats in your ${shortTitle(s.title)} class, ${when.replace(/^(Tonight|Tomorrow|Today)/, (m) => m.toLowerCase())} (forecast ${Math.round(f.fill * 100)}% full). Post to nearby Bilt members at ${price.toLocaleString()} pts (${usd(priceUsd)} each)? Reply YES, EDIT <seats> <pts>, or SKIP.`,
      estimatedImpactUsd: impact,
      targetSessionId: s.id,
      payload: {
        seats, pointsPrice: price, priceUsd, forecastPct: Math.round(f.fill * 100), sessionTitle: s.title,
        startsAt: s.startsAt, cashPrice: s.cashPrice, capacity: s.capacity, booked: s.booked,
        maxSeats: Math.min(studio.maxDiscountSeatsPerClass, s.capacity - s.booked), minPointsPrice: studio.minPointsPrice,
        maxPointsPrice: Math.round(s.cashPrice / POINT_VALUE_USD),
      },
    });
  }

  // CREATE: >= 10 members, travelling 2+ miles, nobody nearby offers it then.
  const creative = ["pottery", "tufting", "printmaking", "cooking"];
  const studioIsCreative = creative.includes(studio.category);
  const allStudios = db.select().from(studios).all();
  const allSessions = db.select().from(classSessions).all();
  const gaps = signalsNear(studio)
    .filter((g) => g.avgTravelMiles >= 2)
    .filter((g) => (studioIsCreative ? creative.includes(g.category) : g.category === "fitness"))
    .filter((g) => {
      const c = NEIGHBORHOODS[g.neighborhood];
      // the nearest partner studio of the right kind owns this gap
      const owners = allStudios
        .filter((o) => o.isBiltPartner && (studioIsCreative ? creative.includes(o.category) : o.category === "fitness"))
        .sort((a, b) => miles(a, c) - miles(b, c));
      if (owners[0]?.id !== studio.id) return false;
      const nearbyOffering = allSessions.some((cs) => {
        if (cs.category !== g.category) return false;
        const owner = allStudios.find((o) => o.id === cs.studioId)!;
        if (miles(owner, c) > NEARBY_MILES) return false;
        const p = nyParts(new Date(cs.startsAt));
        return p.dow === g.dayOfWeek && Math.abs(p.hour - g.hour) <= 1;
      });
      return !nearbyOffering;
    })
    .sort((a, b) => b.memberCount - a.memberCount);
  const gap = gaps[0];
  if (gap) {
    const seats = Math.min(8, Math.max(4, Math.round(gap.memberCount / 4)));
    const cashPrice = gap.category === "tufting" ? 95 : 65;
    const material = gap.category === "tufting" ? 30 : 10;
    const introSeats = Math.min(studio.maxDiscountSeatsPerClass, seats);
    const price = lockedPointsPrice(studio, cashPrice);
    const impact = Math.round(seats * (cashPrice - material));
    const slot = `${DAY_NAMES[gap.dayOfWeek]} ${hourLabel(gap.hour)}`;
    drafts.push({
      type: "create",
      topReason: `${gap.memberCount} members near you travel ${gap.avgTravelMiles} mi on average for ${gap.category} around ${slot}; no studio within a mile offers it then`,
      template: `Members near you travel ${gap.avgTravelMiles}+ miles for evening ${gap.category}. Nobody nearby offers it. Add a ${slot} class? Est. +${usd(impact)} per class.`,
      smsText: `Open Seats: ${gap.memberCount}+ Bilt members near you travel ${gap.avgTravelMiles} mi for ${gap.category} on ${DAY_NAMES[gap.dayOfWeek]}s around ${hourLabel(gap.hour)} and nobody nearby offers it. Add a ${slot} ${gap.category} class with ${introSeats} intro seats at ${price.toLocaleString()} pts? Reply YES, EDIT <seats> <pts>, or SKIP.`,
      estimatedImpactUsd: impact,
      targetSessionId: null,
      payload: {
        category: gap.category, dayOfWeek: gap.dayOfWeek, hour: gap.hour, memberCount: gap.memberCount,
        avgTravelMiles: gap.avgTravelMiles, capacity: 8, cashPrice, material, seats: introSeats, pointsPrice: price,
        priceUsd: pointsToUsd(price), maxSeats: studio.maxDiscountSeatsPerClass, minPointsPrice: studio.minPointsPrice,
        maxPointsPrice: Math.round(cashPrice / POINT_VALUE_USD),
        title: gap.category === "tufting" ? "Evening Rug Tufting" : `Evening ${gap.category}`,
      },
    });
  }

  // SHIFT: a weekly slot under 50% for 4+ consecutive weeks -> the highest-demand open slot.
  const bySlot = new Map<string, Session[]>();
  for (const s of all.filter((x) => new Date(x.startsAt) < now)) {
    bySlot.set(s.slotKey, [...(bySlot.get(s.slotKey) ?? []), s]);
  }
  const shiftCands: { slotKey: string; weeks: number; avg: number; sample: Session }[] = [];
  for (const [slotKey, list] of bySlot) {
    list.sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    let weeks = 0;
    for (const s of list) {
      if (s.booked / s.capacity < SHIFT_THRESHOLD) weeks++;
      else break;
    }
    if (weeks >= SHIFT_MIN_WEEKS) {
      const avg = list.slice(0, weeks).reduce((a, s) => a + s.booked / s.capacity, 0) / weeks;
      shiftCands.push({ slotKey, weeks, avg, sample: list[0] });
    }
  }
  // Skip the slot that already got a fill recommendation this week, unless it's the only one.
  shiftCands.sort((a, b) => a.avg - b.avg);
  const fillSlot = best?.s.slotKey;
  const cand = shiftCands.find((c) => c.slotKey !== fillSlot) ?? shiftCands[0];
  if (cand) {
    const occupied = new Set(all.map((s) => { const p = nyParts(new Date(s.startsAt)); return `${p.dow}|${p.hour}`; }));
    const bl = JSON.parse(studio.blackoutTimes) as { dow: number; startHour: number; endHour: number }[];
    const target = signalsNear(studio)
      .filter((g) => g.category === studio.category)
      .filter((g) => !occupied.has(`${g.dayOfWeek}|${g.hour}`))
      .filter((g) => !bl.some((b) => b.dow === g.dayOfWeek && g.hour >= b.startHour && g.hour < b.endHour))
      .sort((a, b) => b.memberCount - a.memberCount)[0];
    if (target) {
      const p = nyParts(new Date(cand.sample.startsAt));
      const from = `${DAY_NAMES[p.dow]} ${hourLabel(p.hour)}`;
      const to = `${DAY_NAMES[target.dayOfWeek]} ${hourLabel(target.hour)}`;
      const projected = Math.min(0.9, cand.avg + 0.35);
      const impact = Math.round((projected - cand.avg) * cand.sample.capacity * cand.sample.cashPrice);
      drafts.push({
        type: "shift",
        topReason: `${cand.sample.title} has been under half full for ${cand.weeks} straight weeks (avg ${Math.round(cand.avg * 100)}%); ${target.memberCount} nearby members are looking for ${studio.category} ${to}`,
        template: `Your ${from} ${shortTitle(cand.sample.title)} class has been under half full for ${cand.weeks} weeks. Move it to ${to}, when nearby demand peaks. Est. +${usd(impact)}/week.`,
        smsText: `Open Seats: your ${from} ${shortTitle(cand.sample.title)} class has been under half full for ${cand.weeks} weeks. Nearby demand peaks ${to}. Move it there? Reply YES or SKIP.`,
        estimatedImpactUsd: impact,
        targetSessionId: cand.sample.id,
        payload: {
          slotKey: cand.slotKey, fromLabel: from, toLabel: to, toDow: target.dayOfWeek, toHour: target.hour,
          weeks: cand.weeks, avgFillPct: Math.round(cand.avg * 100), title: cand.sample.title,
          capacity: cand.sample.capacity, cashPrice: cand.sample.cashPrice, memberCount: target.memberCount,
          seats: Math.min(studio.maxDiscountSeatsPerClass, 4), pointsPrice: lockedPointsPrice(studio, cand.sample.cashPrice),
          maxSeats: studio.maxDiscountSeatsPerClass, minPointsPrice: studio.minPointsPrice,
          maxPointsPrice: Math.round(cand.sample.cashPrice / POINT_VALUE_USD),
        },
      });
    }
  }

  return drafts;
}

/** Returns this week's recommendations, generating (and phrasing) them on first view. */
export async function ensureRecommendations(studioId: string, opts: { regenerate?: boolean } = {}) {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) throw new Error("Unknown studio");
  const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString();
  let recent = db.select().from(recommendations)
    .where(and(eq(recommendations.studioId, studioId), gte(recommendations.createdAt, weekAgo)))
    .orderBy(desc(recommendations.createdAt)).all();

  if (opts.regenerate) {
    db.delete(recommendations).where(and(eq(recommendations.studioId, studioId), eq(recommendations.status, "pending"))).run();
    recent = recent.filter((r) => r.status !== "pending");
  }

  const haveTypes = new Set(recent.map((r) => r.type));
  const drafts = computeRecommendations(studio).filter((d) => !haveTypes.has(d.type));
  if (drafts.length) {
    const phrased = await phraseRecommendations(studio, drafts);
    const createdAt = new Date().toISOString();
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      db.insert(recommendations).values({
        id: `rec_${crypto.randomBytes(5).toString("hex")}`,
        studioId, type: d.type,
        reasoning: phrased?.[i] ?? d.template,
        topReason: d.topReason, smsText: d.smsText, estimatedImpactUsd: d.estimatedImpactUsd,
        status: "pending", targetSessionId: d.targetSessionId, payload: JSON.stringify(d.payload),
        phrasedBy: phrased?.[i] ? "claude" : "template", createdAt,
      }).run();
    }
  }
  return db.select().from(recommendations)
    .where(and(eq(recommendations.studioId, studioId), gte(recommendations.createdAt, weekAgo)))
    .orderBy(desc(recommendations.createdAt)).all();
}

export function weeklyFill(studioId: string, weeks = 6, now = new Date()) {
  const from = new Date(now.getTime() - weeks * 7 * 86400000).toISOString();
  const rows = db.select().from(classSessions)
    .where(and(eq(classSessions.studioId, studioId), gte(classSessions.startsAt, from), lt(classSessions.startsAt, now.toISOString()))).all();
  const out: { weekStart: string; fillPct: number }[] = [];
  for (let w = weeks; w >= 1; w--) {
    const a = now.getTime() - w * 7 * 86400000;
    const b = a + 7 * 86400000;
    const inWeek = rows.filter((r) => { const t = new Date(r.startsAt).getTime(); return t >= a && t < b; });
    const seats = inWeek.reduce((x, r) => x + r.capacity, 0);
    const booked = inWeek.reduce((x, r) => x + r.booked, 0);
    out.push({ weekStart: new Date(a).toISOString(), fillPct: seats ? Math.round((booked / seats) * 100) : 0 });
  }
  return out;
}
