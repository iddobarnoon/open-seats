import { and, desc, eq, gte, inArray } from "drizzle-orm";
import crypto from "node:crypto";
import {
  db, studios, classSessions, recommendations, listings, bookings, smsMessages, merchantAggregates,
} from "#partner/db";
import { nyDate, nyParts, pointsToUsd } from "./time";
import { expiringCashNear, weeklyFill, PRIVACY_MIN_MEMBERS } from "./engine";

const nid = (p: string) => `${p}_${crypto.randomBytes(5).toString("hex")}`;

export class GuardrailError extends Error {}

/** Next date (>= minDays ahead) that falls on dow at hour, New York time. */
function nextOccurrence(dow: number, hour: number, minDays = 2) {
  const n = nyParts(new Date());
  for (let k = minDays; k < minDays + 8; k++) {
    const d = new Date(Date.UTC(n.y, n.m, n.d + k));
    if (d.getUTCDay() === dow) return nyDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour);
  }
  throw new Error("no occurrence");
}

export type Decision = { action: "approve" | "skip"; seats?: number; pointsPrice?: number; via: "web" | "sms" | "chat" };

export function decideRecommendation(recId: string, d: Decision) {
  return db.transaction(() => applyDecision(recId, d));
}

function applyDecision(recId: string, d: Decision) {
  const rec = db.select().from(recommendations).where(eq(recommendations.id, recId)).get();
  if (!rec) throw new GuardrailError("Recommendation not found");
  if (rec.status !== "pending") throw new GuardrailError(`Already ${rec.status}`);
  const studio = db.select().from(studios).where(eq(studios.id, rec.studioId)).get()!;
  const p = JSON.parse(rec.payload) as Record<string, number | string>;
  const now = new Date().toISOString();

  if (d.action === "skip") {
    db.update(recommendations).set({ status: "skipped", decidedAt: now, decidedVia: d.via }).where(eq(recommendations.id, recId)).run();
    return { status: "skipped" as const, listingId: null };
  }

  const seats = d.seats ?? (p.seats as number);
  const pointsPrice = d.pointsPrice ?? (p.pointsPrice as number);
  const edited = seats !== p.seats || pointsPrice !== p.pointsPrice;

  // Guardrails set by the studio: never more than the max discounted seats,
  // never below the points floor, never above the full cash price.
  if (!Number.isInteger(seats) || seats < 1 || seats > Number(p.maxSeats)) {
    throw new GuardrailError(`Seats must be between 1 and ${p.maxSeats}`);
  }
  // The floor comes from the class's own rule set, saved on the recommendation.
  const floor = Number(p.minPointsPrice ?? studio.minPointsPrice);
  if (!Number.isInteger(pointsPrice) || pointsPrice < floor || pointsPrice > Number(p.maxPointsPrice)) {
    throw new GuardrailError(`Points price must be between ${floor.toLocaleString()} and ${Number(p.maxPointsPrice).toLocaleString()}`);
  }

  let sessionId: string;
  if (rec.type === "fill") {
    sessionId = rec.targetSessionId!;
    const s = db.select().from(classSessions).where(eq(classSessions.id, sessionId)).get();
    if (!s || s.studioId !== studio.id || p.startsAt !== s.startsAt) throw new GuardrailError("That class changed. Refresh the schedule.");
    if (db.select().from(listings).where(eq(listings.sessionId, sessionId)).get()) throw new GuardrailError("Already posted");
    if (new Date(s.startsAt) < new Date()) throw new GuardrailError("That class already started");
    if (seats > s.capacity - s.booked) throw new GuardrailError(`Only ${s.capacity - s.booked} seats are open`);
  } else {
    // create / shift: add a new session at the recommended slot
    const dow = Number(rec.type === "create" ? p.dayOfWeek : p.toDow);
    const hour = Number(rec.type === "create" ? p.hour : p.toHour);
    const startsAt = nextOccurrence(dow, hour).toISOString();
    const title = String(p.title);
    if (seats > Number(p.capacity)) throw new GuardrailError("That exceeds class capacity");
    sessionId = nid("cls");
    db.insert(classSessions).values({
      id: sessionId, studioId: studio.id, title, category: rec.type === "create" ? String(p.category) : studio.category,
      startsAt, capacity: Number(p.capacity), booked: 0, cashPrice: Number(p.cashPrice),
      materialCostPerSeat: Number(p.material ?? 0), slotKey: `${studio.id}|${title}|${dow}|${hour}`,
    }).run();
  }

  const session = db.select().from(classSessions).where(eq(classSessions.id, sessionId)).get()!;
  const listingId = nid("lst");
  db.insert(listings).values({
    id: listingId, sessionId, seats, seatsPosted: seats, pointsPrice, lockedUntil: session.startsAt,
    status: "live", createdFromRecommendationId: rec.id, createdAt: now,
  }).run();
  db.update(recommendations).set({ status: edited ? "edited" : "approved", decidedAt: now, decidedVia: d.via })
    .where(eq(recommendations.id, recId)).run();
  return { status: edited ? ("edited" as const) : ("approved" as const), listingId };
}

// ---------- SMS (simulated thread; same handler a String/Twilio webhook would call) ----------

export function smsThread(studioId: string) {
  return db.select().from(smsMessages).where(eq(smsMessages.studioId, studioId)).orderBy(smsMessages.createdAt).all();
}

/** Sends the pending fill (or first pending) recommendation as an SMS if not sent yet. */
export function ensureOutboundSms(studioId: string) {
  const pending = db.select().from(recommendations)
    .where(and(eq(recommendations.studioId, studioId), eq(recommendations.status, "pending"))).all();
  const rec = pending.find((r) => r.type === "fill") ?? pending[0];
  if (!rec) return;
  const sent = db.select().from(smsMessages).where(eq(smsMessages.recommendationId, rec.id)).get();
  if (sent) return;
  db.insert(smsMessages).values({
    id: nid("sms"), studioId, direction: "out", body: rec.smsText, recommendationId: rec.id, createdAt: new Date().toISOString(),
  }).run();
}

export function handleInboundSms(studioId: string, body: string) {
  const at = () => new Date().toISOString();
  db.insert(smsMessages).values({ id: nid("sms"), studioId, direction: "in", body, recommendationId: null, createdAt: at() }).run();
  const reply = (text: string, recId: string | null = null) =>
    db.insert(smsMessages).values({ id: nid("sms"), studioId, direction: "out", body: text, recommendationId: recId, createdAt: at() }).run();

  // The recommendation this reply answers: the last one we texted that is still pending.
  const lastOut = db.select().from(smsMessages)
    .where(and(eq(smsMessages.studioId, studioId), eq(smsMessages.direction, "out")))
    .orderBy(desc(smsMessages.createdAt)).all()
    .find((m) => m.recommendationId && db.select().from(recommendations).where(eq(recommendations.id, m.recommendationId)).get()?.status === "pending");
  if (!lastOut?.recommendationId) {
    reply("Nothing waiting on you right now. We'll text when there's a new recommendation.");
    return;
  }
  const text = body.trim().toUpperCase();
  try {
    if (/^(YES|Y|APPROVE|OK)\b/.test(text)) {
      const r = decideRecommendation(lastOut.recommendationId, { action: "approve", via: "sms" });
      reply(`Done. ${describeListing(r.listingId)} Nearby Bilt members can book now. We'll text you when seats fill.`);
    } else if (/^SKIP\b|^NO\b/.test(text)) {
      decideRecommendation(lastOut.recommendationId, { action: "skip", via: "sms" });
      reply("Skipped. We won't post it.");
    } else if (/^EDIT\b/.test(text)) {
      const nums = text.replace(/,/g, "").match(/\d+/g)?.map(Number) ?? [];
      if (nums.length < 1) {
        reply("To edit, reply EDIT <seats> <points>, e.g. EDIT 3 3000.");
        return;
      }
      const rec = db.select().from(recommendations).where(eq(recommendations.id, lastOut.recommendationId)).get()!;
      const p = JSON.parse(rec.payload);
      const r = decideRecommendation(lastOut.recommendationId, {
        action: "approve", seats: nums[0], pointsPrice: nums[1] ?? p.pointsPrice, via: "sms",
      });
      reply(`Updated and posted. ${describeListing(r.listingId)}`);
    } else {
      reply("Reply YES to post, EDIT <seats> <points> to change it, or SKIP.");
    }
  } catch (e) {
    reply(e instanceof GuardrailError ? `Can't do that: ${e.message}. Reply YES, EDIT <seats> <points>, or SKIP.` : "Something went wrong. Try again from the dashboard.");
  }
}

function describeListing(listingId: string | null) {
  if (!listingId) return "";
  const l = db.select().from(listings).where(eq(listings.id, listingId)).get()!;
  return `${l.seats} seats live at ${l.pointsPrice.toLocaleString()} pts, price locked until class time.`;
}

// ---------- Home / results / preview payloads ----------

export function studioList() {
  return db.select({ id: studios.id, name: studios.name, category: studios.category, neighborhood: studios.neighborhood, isBiltPartner: studios.isBiltPartner, hasNeighborhoodOs: studios.hasNeighborhoodOs })
    .from(studios).all();
}

export function liveListingsFor(studioId: string) {
  const sess = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  const ids = sess.map((s) => s.id);
  if (!ids.length) return [];
  return db.select().from(listings).where(inArray(listings.sessionId, ids)).all()
    .map((l) => ({ ...l, session: sess.find((s) => s.id === l.sessionId)! }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function headline(studioId: string) {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get()!;
  return { expiringBiltCashUsd: expiringCashNear(studio), studio };
}

export function results(studioId: string) {
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const all = db.select().from(bookings).where(eq(bookings.studioId, studioId)).orderBy(desc(bookings.createdAt)).all();
  const week = all.filter((b) => b.createdAt >= since);
  const counts = new Map<string, number>();
  for (const b of all) counts.set(b.memberRef, (counts.get(b.memberRef) ?? 0) + 1);
  const latest = week[0];
  const lst = liveListingsFor(studioId);
  const before = weeklyFill(studioId);
  // "after": this week's upcoming and recent classes that got an Open Seats listing, fill including Open Seats bookings
  const withListing = lst.map((l) => ({ title: l.session.title, startsAt: l.session.startsAt, fillPct: Math.round((l.session.booked / l.session.capacity) * 100), seatsFilled: l.seatsPosted - l.seats, seatsPosted: l.seatsPosted }));
  // Before/after for the slot that got the most recent listing: same class, week over week.
  let slot: { title: string; weeks: { label: string; fillPct: number }[]; currentPct: number; projectedPct: number } | null = null;
  const focus = lst[0];
  if (focus) {
    const hist = db.select().from(classSessions).where(eq(classSessions.slotKey, focus.session.slotKey)).all()
      .filter((x) => x.startsAt < focus.session.startsAt).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(-6);
    slot = {
      title: focus.session.title,
      weeks: hist.map((x) => ({ label: new Date(x.startsAt).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }), fillPct: Math.round((x.booked / x.capacity) * 100) })),
      currentPct: Math.round((focus.session.booked / focus.session.capacity) * 100),
      projectedPct: Math.round((Math.min(focus.session.capacity, focus.session.booked + focus.seats) / focus.session.capacity) * 100),
    };
  }
  return {
    slot,
    week: {
      seatsFilled: week.length,
      revenueUsd: Math.round(week.reduce((a, b) => a + b.pricePaid, 0) * 100) / 100,
      newCustomers: week.filter((b) => b.isNewCustomer).length,
      returningCustomers: week.filter((b) => !b.isNewCustomer).length,
      repeatVisitors: [...counts.values()].filter((n) => n > 1).length,
    },
    latest: latest
      ? { pricePaid: latest.pricePaid, isNewCustomer: latest.isNewCustomer, paidWith: latest.paidWith, createdAt: latest.createdAt, mode: latest.checkoutMode }
      : null,
    fillBefore: before,
    listings: withListing,
  };
}

/** Non-partner outreach preview: aggregated counts only. */
export function acquisitionPreview(studioId: string) {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get()!;
  const agg = db.select().from(merchantAggregates).where(eq(merchantAggregates.studioId, studioId)).get();
  const safe = agg && agg.memberCount >= PRIVACY_MIN_MEMBERS ? agg : null;
  const upcoming = db.select().from(classSessions)
    .where(and(eq(classSessions.studioId, studioId), gte(classSessions.startsAt, new Date().toISOString()))).all();
  const openSeats = upcoming.reduce((a, s) => a + (s.capacity - s.booked), 0);
  const avgPrice = upcoming.length ? upcoming.reduce((a, s) => a + s.cashPrice, 0) / upcoming.length : 0;
  return {
    studio: { name: studio.name, category: studio.category, neighborhood: studio.neighborhood, bookingTool: studio.bookingTool },
    aggregate: safe,
    expiringBiltCashUsd: expiringCashNear(studio),
    openSeatsNext2Weeks: openSeats,
    potentialUsd: Math.round(openSeats * 0.25 * avgPrice * (1 - studio.discountPct)),
    samplePointsPrice: Math.round((avgPrice * (1 - studio.discountPct)) / 0.0125 / 100) * 100,
    samplePriceUsd: pointsToUsd(Math.round((avgPrice * (1 - studio.discountPct)) / 0.0125 / 100) * 100),
  };
}
