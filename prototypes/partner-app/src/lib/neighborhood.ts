import "server-only";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, studios, classSessions, bookings, listings, visitHistory, demandSignals, classPacks } from "@/db";
import { DAY_NAMES, hourLabel, nyParts } from "./time";
import { offeredSlots, weeklySlots as pricingSlots } from "./pricing";

// Neighborhood OS: Demand insights and Guest relations.
// Bookings, visits, schedules and demand signals come from the local database.
// Concierge chat themes, cross-category habits and guest names are simulated
// (deterministic per studio) and labeled in the UI.

const DAY = 86400000;
const r2 = (n: number) => Math.round(n * 100) / 100;
const h01 = (s: string) => parseInt(crypto.createHash("sha256").update(s).digest("hex").slice(0, 8), 16) / 0xffffffff;
const DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const slotLabel = (dow: number, hour: number) => `${DOW_SHORT[dow]} ${hourLabel(hour)}`;
export const HOURS = Array.from({ length: 15 }, (_, i) => 7 + i); // 7am..9pm

function studioOrNull(studioId: string) {
  return db.select().from(studios).where(eq(studios.id, studioId)).get() ?? null;
}

// ---------------- Concierge chat themes (simulated) ----------------

type Theme = { key: string; label: string; dow: number; hour: number; quotes: string[] };
const THEMES: Record<string, Theme[]> = {
  pottery: [
    { key: "beginner-weekend", label: "Beginner wheel on a weekend morning", dow: 6, hour: 10, quotes: ["Any beginner wheel classes Saturday morning near me?", "I've never touched clay. Something easy this weekend?", "Pottery for two on Sunday before noon?"] },
    { key: "date-night", label: "Date night", dow: 5, hour: 19, quotes: ["Fun date idea Friday night that isn't dinner?", "Couples pottery class this week?"] },
    { key: "private-group", label: "Private group or birthday", dow: 6, hour: 15, quotes: ["Book a pottery party for 8 people?", "Team outing, hands-on, about 10 of us."] },
    { key: "kids", label: "Kids and family", dow: 0, hour: 11, quotes: ["Clay class my 9-year-old can do with me?", "Family activity Sunday morning, East Village."] },
    { key: "glaze-dropin", label: "Glaze-only drop-in", dow: 3, hour: 18, quotes: ["Somewhere I can just glaze pieces I made elsewhere?"] },
  ],
  fitness: [
    { key: "early", label: "Before-work class", dow: 2, hour: 7, quotes: ["Strength class before 8am near Delancey?", "Something at 7am that's done by 7:45?"] },
    { key: "weekend-am", label: "Weekend morning", dow: 0, hour: 10, quotes: ["Good Sunday morning workout nearby?", "Saturday 10am class with a friend?"] },
    { key: "beginner", label: "Beginner-friendly strength", dow: 1, hour: 18, quotes: ["Never lifted. Is there a class that teaches the basics?"] },
    { key: "lunch", label: "Lunchtime 45 minutes", dow: 3, hour: 12, quotes: ["Quick class at lunch, back at my desk by 1:15?"] },
    { key: "recovery", label: "Mobility and recovery", dow: 4, hour: 19, quotes: ["Stretching or mobility class Thursday night?"] },
  ],
  printmaking: [
    { key: "intro", label: "Intro to screen printing", dow: 6, hour: 13, quotes: ["Make my own tote bag this weekend?", "Screen printing for total beginners?"] },
    { key: "date-night", label: "Date night", dow: 5, hour: 19, quotes: ["Creative date night Friday, not a paint-and-sip."] },
    { key: "open-press", label: "Open press time", dow: 2, hour: 18, quotes: ["Where can I rent press time on a weeknight?"] },
    { key: "group", label: "Team or private group", dow: 4, hour: 17, quotes: ["Printmaking workshop for 12 coworkers?"] },
  ],
  tufting: [
    { key: "evening", label: "Weeknight tufting", dow: 3, hour: 19, quotes: ["Tufting class after work this week?", "Make a rug on a Wednesday night?"] },
    { key: "weekend", label: "Weekend workshop", dow: 6, hour: 12, quotes: ["Half-day rug workshop Saturday?"] },
    { key: "date-night", label: "Date night", dow: 5, hour: 19, quotes: ["Something hands-on for a date Friday?"] },
  ],
  cooking: [
    { key: "date-night", label: "Date night", dow: 5, hour: 19, quotes: ["Cooking class for two on Friday?"] },
    { key: "weekend-brunch", label: "Weekend brunch class", dow: 0, hour: 11, quotes: ["Learn to make brunch on Sunday?"] },
    { key: "knife", label: "Knife skills basics", dow: 2, hour: 18, quotes: ["Short knife skills class on a weeknight?"] },
    { key: "group", label: "Private group dinner", dow: 6, hour: 18, quotes: ["Private cooking party for a birthday?"] },
  ],
};
const OTHER_CATS = ["fitness", "pottery", "printmaking", "tufting", "cooking", "dining", "wellness"];
const CAT_LABEL: Record<string, string> = { fitness: "Fitness", pottery: "Pottery", printmaking: "Printmaking", tufting: "Tufting", cooking: "Cooking", dining: "Dining out", wellness: "Spa and wellness" };

// ---------------- Demand insights ----------------
//
// One number for demand, used everywhere (heatmap, class table, gap, suggestions): at each day and hour, the Bilt
// members nearby who usually book this kind of class then, plus concierge asks for that time in the last 30 days.
// Fill comes from pricing.weeklySlots (the last six weeks of each weekly class), the same figure Reports and the
// schedule editor show.

/** Share of the members who want a time that we expect to book a class there. */
const TAKE_RATE = 1 / 3;
const expectedSeats = (want: number, cap: number) => Math.min(cap, Math.max(1, Math.round(want * TAKE_RATE)));

function slotsOf(studio: typeof studios.$inferSelect) {
  const sessions = db.select().from(classSessions).where(eq(classSessions.studioId, studio.id)).all();
  const week = pricingSlots(sessions);
  const offered = new Set(offeredSlots(studio, week));
  return week.map((s) => {
    const r = s.recent;
    const trend = r.length >= 4 ? Math.round((r.slice(-2).reduce((a, x) => a + x.pct, 0) - r.slice(0, 2).reduce((a, x) => a + x.pct, 0)) / 2) : 0;
    return {
      key: s.key, title: s.title, dow: s.dow, hour: s.hour, cap: s.capacity, price: s.cashPrice, fillPct: s.avgFillPct, trend,
      regulars: s.avgFillPct == null ? 0 : Math.round((s.avgFillPct / 100) * s.capacity), onOpenSeats: offered.has(s.key),
      firstDate: s.avgFillPct == null ? s.next?.startsAt ?? null : null,
    };
  });
}

export function demand(studioId: string) {
  const studio = studioOrNull(studioId);
  if (!studio) return null;
  const k = studio.id;

  // Members nearby who usually book this category, by day and hour. Signals from the studio's own neighborhood count
  // fully, the next one over at half. Concierge chat themes add their asks to the time they name.
  const grid = new Map<string, { members: number; asks: number }>();
  const key = (d: number, h: number) => `${d}|${h}`;
  const add = (d: number, h: number, members: number, asks: number) => {
    const e = grid.get(key(d, h)) ?? { members: 0, asks: 0 };
    e.members += members; e.asks += asks; grid.set(key(d, h), e);
  };
  const want = (d: number, h: number) => { const c = grid.get(key(d, h)); return (c?.members ?? 0) + (c?.asks ?? 0); };
  const signals = db.select().from(demandSignals).where(eq(demandSignals.category, studio.category)).all();
  let expiring = 0;
  for (const s of signals) {
    if (s.memberCount < 10) continue; // privacy floor
    const w = s.neighborhood === studio.neighborhood ? 1 : 0.5;
    add(s.dayOfWeek, s.hour, Math.round(s.memberCount * w), 0);
    if (s.neighborhood === studio.neighborhood) expiring += s.expiringBiltCashUsd;
  }
  // A light baseline so the map reads as a week, not five dots: evenings and weekend late mornings.
  for (let d = 0; d < 7; d++) for (const h of HOURS) {
    // A fuller week (2026-12-13 review: "fill it in with more data"): a little everywhere, more at commute and lunch
    // hours on weekdays, most on weekday evenings and weekend days.
    const weekday = d >= 1 && d <= 5;
    const shape = weekday
      ? (h >= 17 && h <= 20 ? 9 : h === 12 || h === 13 ? 4 : h <= 9 ? 3 : 2)
      : (h >= 9 && h <= 15 ? 9 : h <= 8 ? 2 : 4);
    const base = Math.round(shape * (0.6 + h01(`${k}${d}${h}`) * 0.9));
    if (base > 1) add(d, h, base, 0);
  }

  // Asks only count once, as asks (they used to be added to members too, which counted the same people twice).
  const themes = (THEMES[studio.category] ?? THEMES.fitness).map((t) => {
    const count = Math.round(8 + h01(k + t.key) * 46);
    const prev = Math.round(count * (0.6 + h01(k + t.key + "p") * 0.7));
    add(t.dow, t.hour, 0, count);
    return { key: t.key, label: t.label, slot: slotLabel(t.dow, t.hour), dow: t.dow, hour: t.hour, count, prev, quotes: t.quotes };
  }).sort((a, b) => b.count - a.count);

  const slots = slotsOf(studio);
  const served = (d: number, h: number) => slots.find((s) => s.dow === d && Math.abs(s.hour - h) <= 1);
  const heat = [...grid.entries()].map(([kk, v]) => {
    const [d, h] = kk.split("|").map(Number);
    const yours = slots.find((s) => s.dow === d && s.hour === h);
    const near = served(d, h);
    return { dow: d, hour: h, members: v.members, asks: v.asks, yourClass: yours?.title ?? null, yourFillPct: yours?.fillPct ?? null, nearClass: near && !yours ? `${near.title} at ${hourLabel(near.hour)}` : null };
  });

  // Cross-category habits of members who visited this studio (from Bilt card and booking history; simulated).
  const habits = OTHER_CATS.filter((c) => c !== studio.category).map((c) => ({
    category: CAT_LABEL[c] ?? c, pct: Math.round(12 + h01(k + c) * 48),
    when: ["weekday mornings", "weeknights", "weekend mornings", "weekend afternoons"][Math.floor(h01(k + c + "w") * 4)],
  })).sort((a, b) => b.pct - a.pct).slice(0, 5);

  // ---- Suggestions for next week ----
  // Every dollar figure follows one rule: about 1 in 3 of the members who want a time book it, at the class's price.
  const avgPrice = slots.length ? slots.reduce((a, s) => a + s.price, 0) / slots.length : 40;
  const avgCap = slots.length ? Math.round(slots.reduce((a, s) => a + s.cap, 0) / slots.length) : 12;
  const suggestions: Suggestion[] = [];
  const unserved = heat.filter((c) => !served(c.dow, c.hour)).map((c) => ({ ...c, want: c.members + c.asks }))
    .sort((a, b) => b.want - a.want);
  // A time a suggestion already uses, so two suggestions never land within an hour of each other.
  const claimed: { dow: number; hour: number }[] = [];
  const free = (d: number, h: number) => !claimed.some((c) => c.dow === d && Math.abs(c.hour - h) <= 1);
  const hoursProof = (dow: number, pick: number, title: string): Proof => ({
    kind: "hours", title,
    cols: HOURS.map((h) => {
      const yours = slots.find((x) => x.dow === dow && x.hour === h);
      const near = served(dow, h);
      return {
        label: hourLabel(h), value: want(dow, h),
        tone: h === pick ? "pick" as const : yours ? "yours" as const : near ? "covered" as const : "plain" as const,
        note: yours ? `your ${yours.title}` : near ? `covered by your ${near.title} at ${hourLabel(near.hour)}` : null,
      };
    }),
  });

  const gap = unserved[0];
  const theme = gap && themes.find((t) => t.dow === gap.dow && Math.abs(t.hour - gap.hour) <= 1);
  if (gap) {
    claimed.push(gap);
    const price = Math.round(avgPrice);
    const seats = expectedSeats(gap.want, avgCap);
    suggestions.push({
      id: `add:${gap.dow}:${gap.hour}`, kind: "add", title: `Add a ${slotLabel(gap.dow, gap.hour)} class${theme ? ` for “${theme.label.toLowerCase()}”` : ""}`,
      reason: `${gap.want} members nearby want ${studio.category} at this time${gap.asks ? ` (${gap.asks} of them asked the concierge)` : ""}, and you have nothing on the schedule within an hour.`,
      impactUsd: seats * price, impactUnit: "a week", confidence: gap.want > 40 ? "high" : "medium",
      math: `About 1 in 3 of the ${gap.want} members who want ${slotLabel(gap.dow, gap.hour)} book: ${seats} of ${avgCap} seats × $${price} = $${seats * price} a week.`,
      evidence: [{ label: "Expected seats", value: `${seats} of ${avgCap}` }],
      proof: hoursProof(gap.dow, gap.hour, `Members nearby who want a class on ${DAY_NAMES[gap.dow]}`),
      plan: `New weekly class on ${DAY_NAMES[gap.dow]} at ${hourLabel(gap.hour)}, ${avgCap} seats at $${price}. First two weeks go to Bilt members nearby.`,
      action: { kind: "add", title: theme ? theme.label.replace(/^./, (c) => c.toUpperCase()).slice(0, 60) : `${DAY_NAMES[gap.dow]} ${studio.category === "fitness" ? "class" : "workshop"}`, dow: gap.dow, hour: gap.hour, capacity: avgCap, cashPrice: price, weeks: 4 },
    });
  }

  const past = slots.filter((s) => s.fillPct != null);
  const strongest = [...past].sort((a, b) => (b.fillPct ?? 0) - (a.fillPct ?? 0))[0];
  if (strongest && (strongest.fillPct ?? 0) >= 85) {
    // The busiest free hour the same day, else the same hour the next day.
    const sameDay = unserved.filter((c) => c.dow === strongest.dow && free(c.dow, c.hour))[0];
    const at = sameDay ?? { dow: (strongest.dow + 1) % 7, hour: strongest.hour, want: want((strongest.dow + 1) % 7, strongest.hour) };
    if (free(at.dow, at.hour) && !served(at.dow, at.hour)) {
      claimed.push(at);
      const seats = expectedSeats(at.want, strongest.cap);
      const price = Math.round(strongest.price);
      suggestions.push({
        id: `second:${strongest.key}`, kind: "add", title: `Open a second ${strongest.title} on ${slotLabel(at.dow, at.hour)}`,
        reason: `${strongest.title} on ${slotLabel(strongest.dow, strongest.hour)} runs ${strongest.fillPct}% full, so people who'd come are turned away. ${at.want} members nearby want a class at ${slotLabel(at.dow, at.hour)}.`,
        impactUsd: seats * price, impactUnit: "a week", confidence: "medium",
        math: `About 1 in 3 of the ${at.want} members who want ${slotLabel(at.dow, at.hour)} book: ${seats} of ${strongest.cap} seats × $${price} = $${seats * price} a week.`,
        evidence: [{ label: "Seats", value: String(strongest.cap) }],
        proof: {
          kind: "bars", title: "How full it ran, last 6 weeks",
          bars: [{ label: `${strongest.title}, ${slotLabel(strongest.dow, strongest.hour)}`, value: strongest.fillPct ?? 0, max: 100, display: `${strongest.fillPct}%`, tone: "pick" as const }],
        },
        plan: `Same class and price at ${slotLabel(at.dow, at.hour)}. Post half the seats on Open Seats for the first two weeks.`,
        action: { kind: "add", title: strongest.title, dow: at.dow, hour: at.hour, capacity: strongest.cap, cashPrice: price, weeks: 4 },
      });
    }
  }

  const weakest = [...past].sort((a, b) => (a.fillPct ?? 0) - (b.fillPct ?? 0))[0];
  if (weakest && (weakest.fillPct ?? 100) < 60) {
    const nowWant = want(weakest.dow, weakest.hour);
    const target = unserved.find((c) => free(c.dow, c.hour) && c.want > nowWant);
    const price = Math.round(weakest.price);
    const seatsThen = target ? Math.min(weakest.cap, weakest.regulars + Math.round(target.want * TAKE_RATE)) : 0;
    const gain = target ? (seatsThen - weakest.regulars) * price : 0;
    if (target) claimed.push(target);
    suggestions.push({
      id: `move:${weakest.key}:${target ? `${target.dow}:${target.hour}` : "pause"}`, kind: target ? "move" : "remove",
      title: target ? `Move ${weakest.title} from ${slotLabel(weakest.dow, weakest.hour)} to ${slotLabel(target.dow, target.hour)}` : `Pause ${weakest.title} on ${slotLabel(weakest.dow, weakest.hour)}`,
      reason: `It ran ${weakest.fillPct}% full over the last 6 weeks${weakest.trend < 0 ? `, down ${Math.abs(weakest.trend)} points` : ""}. ${nowWant} members nearby want a class then${target ? `, against ${target.want} at the new time` : ""}.`,
      impactUsd: gain, impactUnit: "a week", confidence: (weakest.fillPct ?? 0) < 45 ? "high" : "medium",
      math: target
        ? `Keeps its ${weakest.regulars} usual guests and adds about 1 in 3 of the ${target.want} members who want ${slotLabel(target.dow, target.hour)}: ${seatsThen - weakest.regulars} more seats × $${price} = $${gain} a week.`
        : "Frees the time for something else. No revenue change estimated.",
      evidence: [],
      proof: {
        kind: "bars", title: "Members nearby who want a class at each time",
        bars: [
          { label: `${slotLabel(weakest.dow, weakest.hour)} now · ${weakest.fillPct}% full`, value: nowWant, display: String(nowWant), tone: "plain" as const },
          ...(target ? [{ label: `${slotLabel(target.dow, target.hour)} · suggested, no class yet`, value: target.want, display: String(target.want), tone: "pick" as const }] : []),
        ],
      },
      plan: target ? `Keep the teacher and the price; tell this class's regulars a week ahead and give them first booking at the new time.` : `Pause for four weeks and offer its regulars the nearest other class.`,
      action: target ? { kind: "move", slotKey: weakest.key, title: weakest.title, dow: target.dow, hour: target.hour } : { kind: "pause", slotKey: weakest.key, title: weakest.title, weeks: 4 },
    });
  }

  // Class packs: guests with 2–4 visits in the last 60 days are the ones a pack converts.
  const refs = new Map<string, number>();
  const since = Date.now() - 60 * DAY;
  for (const v of db.select().from(visitHistory).where(eq(visitHistory.studioId, studioId)).all()) if (new Date(v.visitedAt).getTime() >= since) refs.set(v.memberRef, (refs.get(v.memberRef) ?? 0) + 1);
  for (const b of db.select().from(bookings).where(eq(bookings.studioId, studioId)).all()) if (new Date(b.createdAt).getTime() >= since) refs.set(b.memberRef, (refs.get(b.memberRef) ?? 0) + 1);
  const occasional = [...refs.values()].filter((n) => n >= 2 && n <= 4).length;
  const livePack = db.select({ id: classPacks.id }).from(classPacks).where(and(eq(classPacks.studioId, studioId), eq(classPacks.status, "live"))).get();
  if (occasional > 0 && !livePack) {
    const packPrice = Math.round(avgPrice * 4 * 0.85);
    const buyers = Math.max(1, Math.round(occasional * 0.25));
    suggestions.push({
      id: "pack", kind: "package", title: `Offer a 4-class pack at $${packPrice}`,
      reason: `${occasional} guests came 2 to 4 times in the last 60 days. A pack at 15% off turns occasional visits into a habit.`,
      impactUsd: buyers * packPrice, impactUnit: "up front", confidence: occasional >= 8 ? "high" : "medium",
      math: `About 1 in 4 of the ${occasional} occasional guests buy: ${buyers} packs × $${packPrice} = $${(buyers * packPrice).toLocaleString()}, paid once up front.`,
      evidence: [{ label: "Likely buyers", value: String(buyers) }],
      proof: {
        kind: "bars", title: "Guests in the last 60 days",
        bars: [
          { label: "Came 2 to 4 times", value: occasional, display: String(occasional), tone: "plain" as const },
          { label: "Likely to buy a pack", value: buyers, display: String(buyers), tone: "pick" as const },
        ],
      },
      plan: `4 classes, any time, valid 60 days, sold in the Bilt app and your booking tool. Sent to occasional guests first.`,
      action: { kind: "pack", name: "4-class pack", classCount: 4, priceUsd: packPrice, validDays: 60, audience: "occasional" },
    });
  }

  const asks30 = themes.reduce((a, t) => a + t.count, 0);
  const asksPrev = themes.reduce((a, t) => a + t.prev, 0);
  const members = heat.reduce((a, c) => a + c.members, 0);
  // What each weekly class's row says to do, matching the suggestions above so the two never disagree.
  const verdict = (s: (typeof slots)[number]) => {
    const sug = suggestions.find((x) => x.action.kind !== "pack" && "slotKey" in x.action && x.action.slotKey === s.key);
    if (sug) return sug.kind === "move" ? "Move" : "Pause";
    if (suggestions.some((x) => x.id === `second:${s.key}`)) return "Add a second";
    if (s.fillPct == null) return "Too new to tell";
    if (s.fillPct < 50) return s.onOpenSeats ? "On Open Seats" : "Put on Open Seats";
    return "Keep";
  };
  return {
    studio: { name: studio.name, category: studio.category, neighborhood: studio.neighborhood },
    totals: { asks30, asksPrev, membersNearby: members, expiringBiltCashUsd: r2(expiring), topGap: gap ? slotLabel(gap.dow, gap.hour) : null, topGapMembers: gap ? gap.want : 0 },
    heat, hours: HOURS, themes, habits,
    schedule: slots.map((s) => ({
      key: s.key, title: s.title, slot: slotLabel(s.dow, s.hour), fillPct: s.fillPct, trend: s.trend, demand: want(s.dow, s.hour),
      firstDate: s.firstDate, onOpenSeats: s.onOpenSeats, call: verdict(s),
    })).sort((a, b) => (a.fillPct ?? -1) - (b.fillPct ?? -1)),
    suggestions,
  };
}

export type Suggestion = {
  id: string; kind: "add" | "remove" | "move" | "package"; title: string; reason: string; impactUsd: number; impactUnit: string;
  confidence: "high" | "medium"; evidence: { label: string; value: string }[]; plan: string; proof: Proof;
  /** How the dollar figure was worked out, in one sentence the owner can check. */
  math: string;
  /** What "Add to next week" does: prefills the class or pack editor. */
  action: SuggestionAction;
};

export type SuggestionAction =
  | { kind: "add"; title: string; dow: number; hour: number; capacity: number; cashPrice: number; weeks: number }
  | { kind: "move"; slotKey: string; title: string; dow: number; hour: number }
  | { kind: "pause"; slotKey: string; title: string; weeks: number }
  | { kind: "pack"; name: string; classCount: number; priceUsd: number; validDays: number; audience: "occasional" | "new" | "lapsed" | "everyone" };

/** What a suggestion's reasoning looks like as a picture: demand by hour on one day, or a few bars to compare. */
export type ProofTone = "pick" | "yours" | "covered" | "plain";
export type Proof =
  | { kind: "hours"; title: string; cols: { label: string; value: number; tone: ProofTone; note: string | null }[] }
  | { kind: "bars"; title: string; bars: { label: string; value: number; display: string; tone: ProofTone; max?: number }[] };

// ---------------- Guest relations ----------------

const FIRST = ["Maya", "Jordan", "Priya", "Sam", "Elena", "Theo", "Aisha", "Marcus", "Lena", "Diego", "Hana", "Owen", "Rosa", "Kai", "Nora", "Felix", "Imani", "Leo", "Zoe", "Ravi", "Clara", "Eli", "Tess", "Malik", "June", "Arlo", "Sofia", "Ben", "Yara", "Nico"];

export type GuestVisit = { at: string; title: string; via: string; paidUsd: number; tender: string };
export type Guest = {
  id: string; name: string; initials: string; isBiltMember: boolean; known: boolean;
  segment: "new" | "regular" | "risk" | "vip" | "convert" | "occasional";
  visits: number; firstAt: string; lastAt: string; lastDays: number; spendUsd: number; records: number;
  sources: string[]; favoriteClass: string | null; usualTime: string | null;
  payments: { points: number; biltCash: number; card: number; studio: number };
  history: GuestVisit[]; perk: { title: string; detail: string; why: string; costUsd: number } | null; next: string;
};

export function guests(studioId: string) {
  const studio = studioOrNull(studioId);
  if (!studio) return null;
  const now = Date.now();
  const sessions = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all()
    .map((s) => ({ ...s, t: new Date(s.startsAt).getTime() }));
  const nearest = (t: number) => {
    let best = sessions[0], bd = Infinity;
    for (const s of sessions) { const d = Math.abs(s.t - t); if (d < bd) { bd = d; best = s; } }
    return best;
  };
  const listingSession = new Map(db.select({ id: listings.id, sid: listings.sessionId }).from(listings).all().map((l) => [l.id, l.sid]));
  const byId = new Map(sessions.map((s) => [s.id, s]));

  // One profile per member ref: visits from the booking tool, Open Seats bookings, and how each was paid.
  const people = new Map<string, { history: GuestVisit[]; tool: number; os: number; pay: Guest["payments"] }>();
  const get = (ref: string) => {
    let e = people.get(ref);
    if (!e) { e = { history: [], tool: 0, os: 0, pay: { points: 0, biltCash: 0, card: 0, studio: 0 } }; people.set(ref, e); }
    return e;
  };
  for (const v of db.select().from(visitHistory).where(eq(visitHistory.studioId, studioId)).all()) {
    const t = new Date(v.visitedAt).getTime();
    const s = nearest(t);
    const e = get(v.memberRef);
    e.tool += 1; e.pay.studio += s?.cashPrice ?? 40;
    e.history.push({ at: v.visitedAt, title: s?.title ?? "Class", via: studio.bookingTool, paidUsd: s?.cashPrice ?? 40, tender: "Card at studio" });
  }
  for (const b of db.select().from(bookings).where(eq(bookings.studioId, studioId)).all()) {
    const s = byId.get(listingSession.get(b.listingId) ?? "");
    const e = get(b.memberRef);
    e.os += 1;
    if (b.paidWith === "points") e.pay.points += b.pricePaid; else if (b.paidWith === "biltCash") e.pay.biltCash += b.pricePaid; else e.pay.card += b.pricePaid;
    e.history.push({ at: s?.startsAt ?? b.createdAt, title: s?.title ?? "Open Seats class", via: "Open Seats", paidUsd: b.pricePaid,
      tender: b.paidWith === "points" ? "Bilt Points" : b.paidWith === "biltCash" ? "Bilt Cash" : "Bilt Card" });
  }

  const list: Guest[] = [...people.entries()].map(([ref, e]) => {
    const hist = e.history.sort((a, b) => b.at.localeCompare(a.at));
    // Booking-tool history only goes back 6 weeks; regulars get simulated older visits so lifetime numbers look real.
    const older = e.os ? 0 : Math.floor(h01(ref + "o") * 14);
    const times = hist.map((h) => new Date(h.at).getTime());
    const last = Math.max(...times), first = Math.min(...times) - older * 9 * DAY;
    const known = e.tool > 0; // the studio's own booking tool knows their name
    const first_ = FIRST[Math.floor(h01(ref) * FIRST.length)];
    const lastInitial = String.fromCharCode(65 + Math.floor(h01(ref + "l") * 26));
    const name = known ? `${first_} ${lastInitial}.` : `Bilt member · ${ref.slice(0, 4)}`;
    const avgPrice = hist.length ? hist.reduce((a, h) => a + h.paidUsd, 0) / hist.length : 40;
    const spend = r2(hist.reduce((a, h) => a + h.paidUsd, 0) + older * avgPrice);
    const visits = hist.length + older;
    const counts = new Map<string, number>(), when = new Map<string, number>();
    for (const h of hist) {
      counts.set(h.title, (counts.get(h.title) ?? 0) + 1);
      const p = nyParts(new Date(h.at));
      const w = `${DAY_NAMES[p.dow]} ${p.hour < 12 ? "mornings" : p.hour < 17 ? "afternoons" : "evenings"}`;
      when.set(w, (when.get(w) ?? 0) + 1);
    }
    const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const isBilt = e.os > 0 || h01(ref + "b") < 0.35;
    const sources = [...(e.tool ? [studio.bookingTool] : []), ...(e.os ? ["Open Seats"] : []), ...(isBilt ? ["Bilt Card"] : [])];
    return {
      id: ref.slice(0, 10), name, initials: known ? `${first_[0]}${lastInitial}` : "B", isBiltMember: isBilt, known,
      segment: "occasional" as Guest["segment"], visits, firstAt: new Date(first).toISOString(), lastAt: new Date(last).toISOString(),
      lastDays: Math.max(0, Math.floor((now - last) / DAY)), spendUsd: spend, records: hist.length + (isBilt ? 1 : 0),
      sources, favoriteClass: top(counts), usualTime: top(when), payments: {
        points: r2(e.pay.points), biltCash: r2(e.pay.biltCash), card: r2(e.pay.card), studio: r2(e.pay.studio + older * avgPrice),
      },
      history: hist.slice(0, 12), perk: null, next: "",
    };
  });

  const vipCut = [...list].sort((a, b) => b.spendUsd - a.spendUsd)[Math.max(0, Math.floor(list.length * 0.12) - 1)]?.spendUsd ?? Infinity;
  for (const g of list) {
    const firstDays = Math.round((now - new Date(g.firstAt).getTime()) / DAY);
    const fromOs = g.sources.includes("Open Seats");
    g.segment = g.spendUsd >= vipCut ? "vip"
      : g.visits >= 3 && g.lastDays >= 14 ? "risk"
      : firstDays <= 30 && g.visits <= 2 ? "new"
      : fromOs && g.sources.includes(studio.bookingTool) ? "convert"
      : g.visits >= 4 && g.lastDays < 14 ? "regular" : "occasional";
    const cls = g.favoriteClass ?? "a class";
    g.perk = g.segment === "new" ? { title: "Second-class welcome", detail: `500 Bilt Points when they book ${cls} again within 14 days`, why: "First-timers who book a second class in two weeks usually become regulars.", costUsd: 6 }
      : g.segment === "risk" ? { title: "We saved you a wheel", detail: `A free guest pass for a friend on their next ${cls}`, why: `${g.lastDays} days since their last visit, after ${g.visits} visits.`, costUsd: 0 }
      : g.segment === "vip" ? { title: "Studio thank-you", detail: "First booking for next month's workshop, before it's posted", why: `Top 12% by spend: $${Math.round(g.spendUsd)} with you.`, costUsd: 0 }
      : g.segment === "convert" ? { title: "Upgrade to a pack", detail: "4-class pack at 15% off, with their Open Seats visit counted as the first", why: "Came through Open Seats and came back at full price.", costUsd: Math.round(g.spendUsd * 0.05) }
      : g.isBiltMember && g.visits <= 3 ? { title: "Bring-a-friend night", detail: `2X Bilt Points for both on ${cls}`, why: "Occasional guest who pays with Bilt.", costUsd: 4 }
      : null;
    g.next = g.segment === "risk" ? `Hasn't booked in ${g.lastDays} days; a note from you this week works best.`
      : g.segment === "new" ? `Likely to try ${cls} again in the next 2 weeks.`
      : g.usualTime ? `Usually comes on ${g.usualTime}.` : "Not enough visits to see a pattern yet.";
  }
  list.sort((a, b) => a.lastDays - b.lastDays || b.spendUsd - a.spendUsd);

  const recordsMerged = list.reduce((a, g) => a + g.records, 0);
  const returning = list.filter((g) => g.visits >= 2).length;
  return {
    studio: { name: studio.name, bookingTool: studio.bookingTool },
    total: list.length, recordsMerged, returningPct: list.length ? Math.round((returning / list.length) * 100) : 0,
    perksReady: list.filter((g) => g.perk).length,
    sources: {
      [studio.bookingTool]: list.filter((g) => g.sources.includes(studio.bookingTool)).length,
      "Open Seats": list.filter((g) => g.sources.includes("Open Seats")).length,
      "Bilt Card": list.filter((g) => g.sources.includes("Bilt Card")).length,
    },
    guests: list,
  };
}
