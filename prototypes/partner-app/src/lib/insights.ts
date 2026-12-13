import crypto from "node:crypto";
import { and, asc, eq, gte } from "drizzle-orm";
import { db, studios, classSessions, bookings, recommendations, visitHistory, automations } from "#partner/db";
import { forecastSession, miles } from "./engine";
import { liveListingsFor, results } from "./partner";
import { offeredSlots, weeklySlots } from "./pricing";
import { DAY_NAMES, hourLabel } from "./time";

const slotWhen = (dow: number, hour: number, minute: number) => `${DAY_NAMES[dow].slice(0, 3)} ${hourLabel(hour, minute)}`;
import { flowsFor } from "./flows";

// Everything the four partner tabs show. Revenue, bookings, fill and
// recommendations come from the local database. CRM names, campaigns,
// competitors and automation stats are simulated and labeled in the UI.

const DAY = 86400000;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Deterministic 0..1 from a string, so simulated data is stable per studio. */
function h01(s: string) {
  return parseInt(crypto.createHash("sha256").update(s).digest("hex").slice(0, 8), 16) / 0xffffffff;
}

function studioOr404(studioId: string) {
  return db.select().from(studios).where(eq(studios.id, studioId)).get();
}

// ---------------- Home ----------------

export const OVERVIEW_DAYS = [7, 30, 90] as const;

/**
 * Home numbers over the last `days` days (the fields named *30 hold the selected window; 30 by default).
 * The next-30-days projection always uses the last 30 days' pace.
 */
export function overview(studioId: string, days = 30) {
  const studio = studioOr404(studioId);
  if (!studio) return null;
  const now = Date.now();
  const all = db.select().from(bookings).where(eq(bookings.studioId, studioId)).all();
  const in30 = all.filter((b) => new Date(b.createdAt).getTime() >= now - days * DAY);
  const prev30 = all.filter((b) => { const t = new Date(b.createdAt).getTime(); return t < now - days * DAY && t >= now - 2 * days * DAY; });
  const revenue30 = r2(in30.reduce((a, b) => a + b.pricePaid, 0));
  const last30Revenue = r2(all.filter((b) => new Date(b.createdAt).getTime() >= now - 30 * DAY).reduce((a, b) => a + b.pricePaid, 0));

  // Revenue by day over the window, oldest first.
  const daily: number[] = Array.from({ length: days }, () => 0);
  for (const b of in30) {
    const i = days - 1 - Math.floor((now - new Date(b.createdAt).getTime()) / DAY);
    if (i >= 0 && i < days) daily[i] += b.pricePaid;
  }
  let run = 0;
  const cumulative = daily.map((d) => r2((run += d)));

  // Projection of Open Seats revenue for the next 30 days, in three parts that don't overlap:
  //   postedUnsold: seats already on sale for upcoming classes, times the studio's own sell-through so far;
  //   pendingUsd: seat drops Open Seats suggested that wait on the owner's yes, at the same sell-through;
  //   pace: the rest of what the last 30 days earned, assuming the owner keeps posting like that.
  // Schedule suggestions (new classes, packs) are full-price studio revenue, not Open Seats, so they stay out.
  const listingsAll = liveListingsFor(studioId);
  const postedAll = listingsAll.reduce((a, l) => a + l.seatsPosted, 0);
  const sellRate = postedAll ? listingsAll.reduce((a, l) => a + (l.seatsPosted - l.seats), 0) / postedAll : 0.5;
  const live = listingsAll.filter((l) => l.status === "live" && new Date(l.session.startsAt).getTime() > now);
  const postedUnsold = r2(live.reduce((a, l) => a + l.seats * l.pointsPrice * 0.0125, 0) * sellRate);
  const pending = db.select().from(recommendations)
    .where(and(eq(recommendations.studioId, studioId), eq(recommendations.status, "pending"))).all();
  const pendingUsd = r2(pending.filter((r) => r.type === "fill").reduce((a, r) => {
    const p = JSON.parse(r.payload) as Record<string, number | string>;
    return a + Number(p.seats ?? 0) * Number(p.pointsPrice ?? 0) * 0.0125 * sellRate;
  }, 0));
  const pace = r2(Math.max(0, last30Revenue - postedUnsold));

  // The next three classes and what (if anything) needs a decision.
  const sessions = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).orderBy(asc(classSessions.startsAt)).all();
  const next3 = sessions.filter((s) => new Date(s.startsAt).getTime() > now).slice(0, 3).map((s) => {
    const f = forecastSession(s, sessions);
    const rec = pending.find((r) => r.targetSessionId === s.id);
    const listing = live.find((l) => l.sessionId === s.id);
    return {
      id: s.id, title: s.title, startsAt: s.startsAt, booked: s.booked, capacity: s.capacity,
      forecastPct: Math.round(f.fill * 100), reason: f.reason,
      listing: listing ? { seats: listing.seats, seatsPosted: listing.seatsPosted, pointsPrice: listing.pointsPrice } : null,
      recId: rec?.id ?? null,
    };
  });

  // Seats posted and sold through Open Seats drops in the last 30 days.
  const allDrops = liveListingsFor(studioId);
  const drops30 = allDrops.filter((l) => new Date(l.createdAt).getTime() >= now - days * DAY);
  const dropsPrev30 = allDrops.filter((l) => { const t = new Date(l.createdAt).getTime(); return t < now - days * DAY && t >= now - 2 * days * DAY; });
  const posted30 = drops30.reduce((a, l) => a + l.seatsPosted, 0);
  const sold30 = drops30.reduce((a, l) => a + (l.seatsPosted - l.seats), 0);
  const postedPrev30 = dropsPrev30.reduce((a, l) => a + l.seatsPosted, 0);
  const soldPrev30 = dropsPrev30.reduce((a, l) => a + (l.seatsPosted - l.seats), 0);

  // Seats filled per day, for the occupancy grid on Home: Monday-first weeks up to today, darker = fuller.
  const WEEKS = 8;
  const today = new Date(new Date(now).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) + "T00:00:00Z");
  const dowMon = (today.getUTCDay() + 6) % 7;
  const gridStart = today.getTime() - (dowMon + (WEEKS - 1) * 7) * DAY;
  const ny = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const occupancy = Array.from({ length: WEEKS * 7 }, (_, i) => {
    const t = gridStart + i * DAY;
    const date = new Date(t).toISOString().slice(0, 10);
    if (t > today.getTime()) return { date, pct: null, booked: 0, capacity: 0, future: true };
    const day = sessions.filter((s) => ny(s.startsAt) === date && new Date(s.startsAt).getTime() <= now);
    const booked = day.reduce((a, s) => a + s.booked, 0), capacity = day.reduce((a, s) => a + s.capacity, 0);
    return { date, pct: capacity ? Math.round((booked / capacity) * 100) : null, booked, capacity, future: false };
  });

  return {
    days, revenue30, occupancy, revenuePrev30: r2(prev30.reduce((a, b) => a + b.pricePaid, 0)),
    seats30: in30.length, newCustomers30: in30.filter((b) => b.isNewCustomer).length,
    drops30: drops30.length, posted30, sold30,
    prev: { seats: prev30.length, drops: dropsPrev30.length, posted: postedPrev30, sold: soldPrev30 },
    daily: daily.map(r2),
    cumulative,
    projection: { pace, postedUnsold, pendingUsd, total: r2(pace + postedUnsold + pendingUsd) },
    next3,
  };
}

// ---------------- Reports ----------------

const COMPETITOR_NAMES: Record<string, string[]> = {
  pottery: ["Mudroom Clay Lab", "Second Fire Studio", "Avenue C Ceramics"],
  fitness: ["Ironside Athletic", "Loisaida Barre", "Bowery Boxing Co."],
  printmaking: ["Letterpress East", "Halftone Collective", "Pine St. Print Lab"],
  tufting: ["Loop & Pile", "Yarn Garage"],
  cooking: ["Clinton Street Cooks", "Little Pantry School"],
};

export function reports(studioId: string) {
  const studio = studioOr404(studioId);
  if (!studio) return null;
  const now = Date.now();
  const all = db.select().from(bookings).where(eq(bookings.studioId, studioId)).all();

  // Open Seats revenue by week, last 6 weeks.
  const weekly = Array.from({ length: 6 }, (_, k) => {
    const end = now - (5 - k) * 7 * DAY, start = end - 7 * DAY;
    const wk = all.filter((b) => { const t = new Date(b.createdAt).getTime(); return t >= start && t < end; });
    return { label: new Date(start).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }), usd: r2(wk.reduce((a, b) => a + b.pricePaid, 0)), seats: wk.length };
  });

  const tender = { points: 0, biltCash: 0, card: 0 } as Record<string, number>;
  for (const b of all) tender[b.paidWith] = (tender[b.paidWith] ?? 0) + b.pricePaid;

  // How full each weekly class ran over its last six dates, from the same pricing.weeklySlots figure the schedule
  // editor and Marketing use. A seat sold on Open Seats counts as a booked seat.
  const allSessions = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  const week = weeklySlots(allSessions);
  const offered = new Set(offeredSlots(studio, week));
  const studioListings = liveListingsFor(studioId);
  const soldBySession = new Map<string, { posted: number; sold: number }>();
  for (const l of studioListings) {
    const e = soldBySession.get(l.sessionId) ?? { posted: 0, sold: 0 };
    e.posted += l.seatsPosted; e.sold += l.seatsPosted - l.seats; soldBySession.set(l.sessionId, e);
  }
  const pastOf = (slotKey: string) => allSessions.filter((s) => s.slotKey === slotKey && new Date(s.startsAt).getTime() < now)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt)).slice(0, 6).reverse();
  const classes = week.map((w) => {
    const past = pastOf(w.key);
    return {
      key: w.key, title: w.title, when: slotWhen(w.dow, w.hour, w.minute), fillPct: w.avgFillPct, sessions: past.length, cashPrice: w.cashPrice,
      onOpenSeats: offered.has(w.key), openSeatsNights: past.filter((s) => soldBySession.has(s.id)).length,
      firstDate: w.avgFillPct == null ? w.next?.startsAt ?? null : null,
    };
  }).sort((a, b) => (a.fillPct ?? -1) - (b.fillPct ?? -1));

  // Before and after: the weekly class with the most past dates that had seats posted. Each week splits its
  // bookings into the studio's own and the seats sold on Open Seats.
  const focus = [...week].map((w) => ({ w, n: pastOf(w.key).filter((s) => soldBySession.has(s.id)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || Number(offered.has(b.w.key)) - Number(offered.has(a.w.key)))[0]?.w;
  const beforeAfter = focus ? (() => {
    const weeks = pastOf(focus.key).map((s) => {
      const os = soldBySession.get(s.id);
      const sold = Math.min(s.booked, os?.sold ?? 0);
      return {
        label: new Date(s.startsAt).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }),
        own: s.booked - sold, sold, capacity: s.capacity, fillPct: Math.round((s.booked / s.capacity) * 100), posted: Boolean(os),
      };
    });
    const avg = (l: typeof weeks) => (l.length ? Math.round(l.reduce((a, x) => a + x.fillPct, 0) / l.length) : null);
    return {
      title: focus.title, when: slotWhen(focus.dow, focus.hour, focus.minute), capacity: focus.capacity, weeks,
      withPct: avg(weeks.filter((x) => x.posted)), withoutPct: avg(weeks.filter((x) => !x.posted)),
      soldTotal: weeks.reduce((a, x) => a + x.sold, 0),
    };
  })() : null;

  const drops = studioListings;
  const seatsPosted = drops.reduce((a, l) => a + l.seatsPosted, 0);
  const seatsSold = drops.reduce((a, l) => a + (l.seatsPosted - l.seats), 0);

  // Competitors: every studio's share of seats booked over the same last six weeks, and its average drop-in price.
  const since42 = now - 42 * DAY;
  const fillOf = (ss: { startsAt: string; capacity: number; booked: number }[]) => {
    const inWindow = ss.filter((x) => { const t = new Date(x.startsAt).getTime(); return t < now && t >= since42; });
    const cap = inWindow.reduce((a, x) => a + x.capacity, 0), bk = inWindow.reduce((a, x) => a + x.booked, 0);
    return cap ? Math.round((bk / cap) * 100) : 0;
  };
  const avgPrice = week.length ? r2(week.reduce((a, c) => a + c.cashPrice, 0) / week.length) : 0;
  const yourFill = fillOf(allSessions);
  const real = db.select().from(studios).where(eq(studios.category, studio.category)).all().filter((s) => s.id !== studio.id).map((s) => {
    const ss = db.select().from(classSessions).where(eq(classSessions.studioId, s.id)).all();
    const w = weeklySlots(ss);
    return { name: s.name, miles: r2(miles(studio, s)), avgPrice: w.length ? r2(w.reduce((a, x) => a + x.cashPrice, 0) / w.length) : 0,
      fillPct: fillOf(ss), biltPartner: s.isBiltPartner, memberShare: Math.round(8 + h01(s.id) * 20), simulated: false };
  });
  const fake = (COMPETITOR_NAMES[studio.category] ?? []).map((name) => ({
    name, miles: r2(0.3 + h01(name + "mi") * 1.2), avgPrice: Math.round(avgPrice * (0.8 + h01(name + "p") * 0.5)),
    fillPct: Math.round(45 + h01(name + "f") * 45), biltPartner: h01(name + "b") > 0.7, memberShare: Math.round(5 + h01(name + "s") * 25), simulated: true,
  }));
  const competitors = [
    { name: studio.name, miles: 0, avgPrice, fillPct: yourFill, biltPartner: studio.isBiltPartner, memberShare: Math.round(12 + h01(studio.id) * 20), simulated: false, you: true },
    ...[...real, ...fake].map((c) => ({ ...c, you: false })),
  ].sort((a, b) => b.fillPct - a.fillPct);

  return {
    includesDemoSales: all.some((b) => b.checkoutMode === "seed"),
    totals: {
      revenue: r2(all.reduce((a, b) => a + b.pricePaid, 0)), seats: all.length,
      drops: drops.length, seatsPosted, seatsSold,
    },
    weekly, tender, classes, competitors, beforeAfter, fill: results(studioId),
  };
}

// ---------------- CRM ----------------

const FIRST = ["Maya", "Jordan", "Priya", "Sam", "Elena", "Theo", "Aisha", "Marcus", "Lena", "Diego", "Hana", "Owen", "Rosa", "Kai", "Nora", "Felix", "Imani", "Leo", "Zoe", "Ravi", "Clara", "Eli", "Tess", "Malik", "June", "Arlo", "Sofia", "Ben", "Yara", "Nico"];
const SOURCES = ["Square", "Walk-in", "Referral", "Instagram", "ClassPass"];

export type Contact = {
  ref: string; name: string; source: string; visits: number; lastVisitDays: number; firstVisitDays: number;
  spendUsd: number; viaOpenSeats: boolean;
};

export function crm(studioId: string) {
  const studio = studioOr404(studioId);
  if (!studio) return null;
  const now = Date.now();
  const visits = db.select().from(visitHistory).where(eq(visitHistory.studioId, studioId)).all();
  const bks = db.select().from(bookings).where(eq(bookings.studioId, studioId)).all();
  const price = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).get()?.cashPrice ?? 40;

  const map = new Map<string, { times: number[]; os: number; spend: number }>();
  for (const v of visits) {
    const e = map.get(v.memberRef) ?? { times: [], os: 0, spend: 0 };
    e.times.push(new Date(v.visitedAt).getTime()); e.spend += price; map.set(v.memberRef, e);
  }
  for (const b of bks) {
    const e = map.get(b.memberRef) ?? { times: [], os: 0, spend: 0 };
    e.times.push(new Date(b.createdAt).getTime()); e.os += 1; e.spend += b.pricePaid; map.set(b.memberRef, e);
  }

  const contacts: Contact[] = [...map.entries()].map(([ref, e]) => {
    // Visit history only goes back 6 weeks; regulars get simulated older visits.
    const older = e.os ? 0 : Math.floor(h01(ref + "o") * 14);
    const last = Math.max(...e.times), first = Math.min(...e.times);
    const viaOs = e.os > 0;
    return {
      ref: ref.slice(0, 6),
      // Open Seats guests are Bilt members: identity stays hashed. Studio's own customers show a simulated name.
      name: viaOs ? `Bilt member #${ref.slice(0, 4)}` : `${FIRST[Math.floor(h01(ref) * FIRST.length)]} ${String.fromCharCode(65 + Math.floor(h01(ref + "l") * 26))}.`,
      source: viaOs ? "Open Seats" : SOURCES[Math.floor(h01(ref + "s") * SOURCES.length)],
      visits: e.times.length + older,
      lastVisitDays: Math.max(0, Math.round((now - last) / DAY)),
      firstVisitDays: Math.round((now - first) / DAY) + (older ? older * 9 : 0),
      spendUsd: r2(e.spend + older * price),
      viaOpenSeats: viaOs,
    };
  });

  const spendSorted = [...contacts].sort((a, b) => b.spendUsd - a.spendUsd);
  const vipCut = spendSorted[Math.max(0, Math.floor(contacts.length * 0.12) - 1)]?.spendUsd ?? Infinity;
  const segments = [
    { key: "new", label: "New members", desc: "First visit in the last 30 days", test: (c: Contact) => c.firstVisitDays <= 30 },
    { key: "risk", label: "At risk of churning", desc: "3+ visits, nothing booked in 14+ days", test: (c: Contact) => c.visits >= 3 && c.lastVisitDays >= 14 },
    { key: "vip", label: "High-priority relationships", desc: "Top 12% by lifetime spend", test: (c: Contact) => c.spendUsd >= vipCut },
    { key: "converted", label: "Open Seats converts", desc: "Came through Open Seats and came back", test: (c: Contact) => c.viaOpenSeats && c.visits >= 2 },
    { key: "regular", label: "Regulars", desc: "Booked in the last 14 days, 4+ visits", test: (c: Contact) => c.visits >= 4 && c.lastVisitDays < 14 },
  ].map((s) => {
    const members = contacts.filter(s.test).sort((a, b) => b.spendUsd - a.spendUsd);
    return {
      key: s.key, label: s.label, desc: s.desc, count: members.length,
      avgSpend: members.length ? r2(members.reduce((a, c) => a + c.spendUsd, 0) / members.length) : 0,
      avgVisits: members.length ? Math.round((members.reduce((a, c) => a + c.visits, 0) / members.length) * 10) / 10 : 0,
      contacts: members,
    };
  });

  const sources: Record<string, number> = {};
  for (const c of contacts) sources[c.source] = (sources[c.source] ?? 0) + 1;
  return { total: contacts.length, segments, sources };
}

// ---------------- Marketing & automations ----------------

type Channel = "bilt" | "sms" | "email" | "instagram";

export function marketing(studioId: string) {
  const studio = studioOr404(studioId);
  if (!studio) return null;
  const k = studio.id;
  const now = Date.now();
  const defs: { name: string; channel: Channel; audience: string; status: "active" | "scheduled" }[] = [
    { name: "Open Seats: weeknight drops", channel: "bilt", audience: "Bilt members within 1 mi", status: "active" },
    { name: "December gift cards", channel: "email", audience: "All contacts", status: "active" },
    { name: "Last-minute seats", channel: "sms", audience: "Opted-in regulars", status: "active" },
    { name: "Studio reel: behind the wheel", channel: "instagram", audience: "Followers + lookalikes", status: "active" },
    { name: "New year, new class", channel: "email", audience: "Lapsed + at risk", status: "scheduled" },
  ];
  const campaigns = defs.map((d, i) => {
    const seed = k + d.name;
    const sent = d.status === "scheduled" ? 0 : Math.round((d.channel === "instagram" ? 3000 : d.channel === "bilt" ? 1400 : 300) * (0.6 + h01(seed) * 0.8));
    const openRate = d.channel === "sms" ? 0.92 : d.channel === "bilt" ? 0.38 : d.channel === "email" ? 0.41 : 0.22;
    const opened = Math.round(sent * openRate * (0.85 + h01(seed + "o") * 0.3));
    const clicked = Math.round(opened * (0.08 + h01(seed + "c") * 0.14));
    const booked = Math.round(clicked * (0.1 + h01(seed + "b") * 0.25));
    const daily = Array.from({ length: 14 }, (_, j) => (sent ? Math.round(booked / 14 * (0.4 + h01(seed + j) * 1.2) * 10) / 10 : 0));
    return {
      id: `cmp_${i}`, ...d, startedDaysAgo: d.status === "scheduled" ? -9 : Math.round(3 + h01(seed + "d") * 20),
      sent, opened, clicked, booked, revenueUsd: Math.round(booked * (30 + h01(seed + "r") * 25)), daily,
    };
  });
  // The Bilt app campaign is Open Seats itself: use the real bookings from the last 30 days.
  const os30 = db.select().from(bookings).where(and(eq(bookings.studioId, studioId), gte(bookings.createdAt, new Date(now - 30 * DAY).toISOString()))).all();
  const bilt = campaigns.find((c) => c.channel === "bilt");
  if (bilt) {
    bilt.startedDaysAgo = 30;
    bilt.booked = os30.length;
    bilt.revenueUsd = Math.round(os30.reduce((a, b) => a + b.pricePaid, 0));
    bilt.clicked = Math.max(bilt.clicked, bilt.booked * 3);
    bilt.daily = Array.from({ length: 14 }, (_, j) => os30.filter((b) => Math.floor((now - new Date(b.createdAt).getTime()) / DAY) === 13 - j).length);
  }
  // Each automation with its flow (trigger, steps) and projected numbers; see src/lib/flows.ts.
  const autos = flowsFor(studioId);
  const byChannel: Record<string, number> = {};
  for (const c of campaigns) byChannel[c.channel] = (byChannel[c.channel] ?? 0) + c.revenueUsd;
  for (const a of autos) byChannel[a.channel] = (byChannel[a.channel] ?? 0) + a.revenueUsd;
  return { campaigns, automations: autos, byChannel, asOf: new Date(now).toISOString() };
}

export type AutomationPatch = { status?: "running" | "paused"; waitHours?: number; message?: string; offerPoints?: number | null };

export function updateAutomation(studioId: string, id: string, patch: AutomationPatch) {
  const a = db.select().from(automations).where(and(eq(automations.id, id), eq(automations.studioId, studioId))).get();
  if (!a) throw new Error("Automation not found");
  const set: Partial<typeof a> = { updatedAt: new Date().toISOString() };
  if (patch.status === "running" || patch.status === "paused") set.status = patch.status;
  if (patch.waitHours !== undefined) {
    if (!Number.isInteger(patch.waitHours) || patch.waitHours < 0 || patch.waitHours > 336) throw new Error("Wait must be 0 to 336 hours");
    set.waitHours = patch.waitHours;
  }
  if (patch.message !== undefined) {
    const m = patch.message.trim();
    if (!m || m.length > 320) throw new Error("Message must be 1 to 320 characters");
    set.message = m;
  }
  if (patch.offerPoints !== undefined) {
    if (patch.offerPoints !== null && (!Number.isInteger(patch.offerPoints) || patch.offerPoints < 0 || patch.offerPoints > 50000)) throw new Error("Offer must be 0 to 50,000 pts");
    set.offerPoints = patch.offerPoints;
  }
  db.update(automations).set(set).where(eq(automations.id, id)).run();
  return db.select().from(automations).where(eq(automations.id, id)).get()!;
}

// ---------------- Neighborhood OS gate ----------------

/** Full Bilt partners get Neighborhood OS (member data, CRM, marketing). Open Seats partners don't. */
export function hasNeighborhoodOs(studioId: string) {
  return studioOr404(studioId)?.hasNeighborhoodOs === true;
}

/**
 * What an Open Seats partner sees on a locked Neighborhood OS tab: counts only,
 * never names or contacts, and any group under 10 members shown as "under 10".
 */
export function neighborhoodOsTeaser(studioId: string) {
  const studio = studioOr404(studioId);
  const c = crm(studioId), m = marketing(studioId), o = overview(studioId);
  if (!studio || !c || !m || !o) return null;
  const floor = (n: number) => (n >= 10 ? n : null);
  return {
    studioName: studio.name,
    contacts: floor(c.total),
    openSeatsGuests30: o.seats30,
    newToYou30: o.newCustomers30,
    segments: c.segments.map((s) => ({ key: s.key, label: s.label, desc: s.desc, count: floor(s.count) })),
    automations: m.automations.map((a) => ({ name: a.name, channel: a.channel })),
  };
}
