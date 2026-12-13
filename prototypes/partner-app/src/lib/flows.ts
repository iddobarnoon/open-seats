import "server-only";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, automations, bookings, classSessions, studios, visitHistory } from "@/db";
import { NEIGHBORHOODS, PRIVACY_MIN_MEMBERS, miles, safeSignals } from "./engine";
import { demand } from "./neighborhood";
import { webSearch, type WebResult } from "./string-web";
import { draftAutomation } from "./claude";
import {
  MAX_BILT_CASH_BONUS, MAX_MESSAGE, MAX_OFFER_POINTS, MAX_STEPS, MAX_WAIT_HOURS,
  type FlowAutomation, type FlowChannel, type FlowDraft, type FlowPreview, type ParamDef, type Step, type Template,
  type TriggerInfo, type TriggerParams, type TriggerSource,
} from "./flow-types";

// Owner-built marketing automations: a trigger from the catalog below, then a
// linear flow of wait / send / branch steps.
//
// Reach comes from local data: aggregated Bilt demand signals (never a group
// under 10 members), the studio's visit history and Open Seats bookings, and its
// schedule. Concierge themes and cross-category habits come from demand(), which
// simulates them. String triggers search the public web (src/lib/string-web.ts)
// with the studio's category and neighborhood only. Projected bookings and
// revenue are estimates: reach x a conversion rate per trigger and channel x the
// studio's average class price.

type Studio = typeof studios.$inferSelect;
type Row = typeof automations.$inferSelect;

const DAY = 86400000;
const CHANNELS: FlowChannel[] = ["bilt", "sms", "email", "instagram"];

export class FlowError extends Error {}

// ---------------- Local data the triggers count from ----------------

type Ctx = {
  studio: Studio;
  avgPrice: number;
  /** Category-matched demand signals at or above the privacy floor, within `mi` miles. */
  signals: (mi: number) => { memberCount: number; expiringBiltCashUsd: number; neighborhood: string }[];
  guests: () => { ref: string; first: number; last: number; visits: number }[];
  newGuests30: () => number;
  demand: () => NonNullable<ReturnType<typeof demand>> | null;
  upcoming: (hours: number) => { capacity: number; booked: number; startsAt: string }[];
};

function context(studio: Studio): Ctx {
  const now = Date.now();
  const sessions = db.select().from(classSessions).where(eq(classSessions.studioId, studio.id)).all();
  const past = sessions.filter((s) => new Date(s.startsAt).getTime() < now && new Date(s.startsAt).getTime() > now - 42 * DAY);
  const avgPrice = past.length ? past.reduce((a, s) => a + s.cashPrice, 0) / past.length : sessions[0]?.cashPrice ?? 40;
  let guestsMemo: ReturnType<Ctx["guests"]> | null = null;
  let demandMemo: ReturnType<Ctx["demand"]> | undefined;
  const bks = () => db.select().from(bookings).where(eq(bookings.studioId, studio.id)).all();
  return {
    studio, avgPrice,
    signals: (mi) => safeSignals().filter((s) => {
      if (s.category !== studio.category) return false;
      const c = NEIGHBORHOODS[s.neighborhood];
      return c ? miles(c, studio) <= mi : false;
    }),
    guests: () => {
      if (guestsMemo) return guestsMemo;
      const m = new Map<string, { first: number; last: number; visits: number }>();
      const add = (ref: string, t: number) => {
        const e = m.get(ref) ?? { first: t, last: t, visits: 0 };
        e.first = Math.min(e.first, t); e.last = Math.max(e.last, t); e.visits += 1; m.set(ref, e);
      };
      for (const v of db.select().from(visitHistory).where(eq(visitHistory.studioId, studio.id)).all()) add(v.memberRef, new Date(v.visitedAt).getTime());
      for (const b of bks()) add(b.memberRef, new Date(b.createdAt).getTime());
      guestsMemo = [...m.entries()].map(([ref, e]) => ({ ref, ...e }));
      return guestsMemo;
    },
    newGuests30: () => bks().filter((b) => b.isNewCustomer && new Date(b.createdAt).getTime() >= now - 30 * DAY).length,
    demand: () => (demandMemo !== undefined ? demandMemo : (demandMemo = demand(studio.id))),
    upcoming: (hours) => sessions.filter((s) => {
      const t = new Date(s.startsAt).getTime();
      return t > now && t <= now + Math.max(hours, 24 * 7) * 3600000;
    }),
  };
}

/** Bilt members nearby who want this category: the sum of category signals within `mi` miles (each above the floor). */
const nearbyMembers = (c: Ctx, mi = 1) => c.signals(mi).reduce((a, s) => a + s.memberCount, 0);

// ---------------- Trigger catalog ----------------

type Reach = { audience: number; note: string; simulated: boolean; occurrences: number };

type TriggerDef = {
  key: string; label: string; source: TriggerSource; description: string; dataNote: string; simulatedData: boolean;
  params: (c: Ctx) => ParamDef[];
  /** Readable trigger line stored in `automation.trigger`. */
  text: (p: TriggerParams, c: Ctx) => string;
  audienceText: (p: TriggerParams) => string;
  reach: (c: Ctx, p: TriggerParams) => Reach;
  /** Share of people reached who book, before channel and offer adjustments. */
  conversion: number;
  /** String triggers: the web query (studio category, neighborhood and params only) and stand-in results. */
  web?: { query: (s: Studio, p: TriggerParams) => string; simulate: (s: Studio, p: TriggerParams, seed: (salt: string) => number) => WebResult[] };
};

const num = (p: TriggerParams, k: string, d: number) => (typeof p[k] === "number" ? (p[k] as number) : d);
const str = (p: TriggerParams, k: string, d: string) => (typeof p[k] === "string" ? (p[k] as string) : d);
const milesParam = (def: number, max = 3): ParamDef => ({ key: "miles", label: "Within", kind: "number", min: 0.5, max, step: 0.5, unit: "mi", default: def });

// String triggers send to one of these audiences, counted from Bilt signals or the studio's own guests.
const AUDIENCE_PARAM: ParamDef = {
  key: "audience", label: "Send to", kind: "select", default: "nearby",
  options: [
    { value: "nearby", label: "Bilt members nearby who like your category" },
    { value: "expiring", label: "Bilt members nearby with Bilt Cash expiring" },
    { value: "guests", label: "Your past guests" },
  ],
};
const AUDIENCE_TEXT: Record<string, string> = { nearby: "Bilt members within 1 mi", expiring: "Bilt members with expiring Bilt Cash", guests: "Your past guests" };
function audienceReach(c: Ctx, p: TriggerParams): { audience: number; note: string; simulated: boolean } {
  const a = str(p, "audience", "nearby");
  if (a === "guests") return { audience: c.guests().length, note: `${c.guests().length} past guests in your booking history`, simulated: false };
  if (a === "expiring") {
    const sig = c.signals(1).filter((s) => s.expiringBiltCashUsd > 0);
    const n = sig.reduce((x, s) => x + s.memberCount, 0);
    return { audience: n, note: `${n} Bilt members within 1 mi have Bilt Cash expiring this month`, simulated: false };
  }
  const n = nearbyMembers(c, 1);
  return { audience: n, note: `${n} Bilt members within 1 mi want ${c.studio.category}`, simulated: false };
}

const COMPETITORS: Record<string, string[]> = {
  pottery: ["Mudroom Clay Lab", "Second Fire Studio", "Avenue C Ceramics"],
  fitness: ["Ironside Athletic", "Loisaida Barre", "Bowery Boxing Co."],
  printmaking: ["Letterpress East", "Halftone Collective", "Pine St. Print Lab"],
  tufting: ["Loop & Pile", "Yarn Garage"],
  cooking: ["Clinton Street Cooks", "Little Pantry School"],
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const TRIGGERS: TriggerDef[] = [
  // ---- Bilt member data (aggregated, 10-member floor) ----
  {
    key: "bilt_cash_expiring", label: "Bilt Cash about to expire nearby", source: "bilt", simulatedData: false,
    description: "Members near you have Bilt Cash that expires soon. Give them a reason to spend it with you.",
    dataNote: "Aggregated Bilt demand signals for your category, groups of 10+ only.",
    params: () => [milesParam(1), { key: "days", label: "Expires within", kind: "number", min: 3, max: 30, step: 1, unit: "days", default: 14 }],
    text: (p) => `Bilt Cash expires within ${num(p, "miles", 1)} mi in the next ${num(p, "days", 14)} days`,
    audienceText: (p) => `Bilt members within ${num(p, "miles", 1)} mi with expiring Bilt Cash`,
    reach: (c, p) => {
      const sig = c.signals(num(p, "miles", 1)).filter((s) => s.expiringBiltCashUsd > 0);
      const share = Math.min(1, num(p, "days", 14) / 30);
      const n = Math.round(sig.reduce((a, s) => a + s.memberCount, 0) * share);
      const usdAmt = Math.round(sig.reduce((a, s) => a + s.expiringBiltCashUsd, 0) * share);
      return { audience: n, note: `$${usdAmt.toLocaleString()} of Bilt Cash expires among ${n} members within ${num(p, "miles", 1)} mi`, simulated: false, occurrences: 1 };
    },
    conversion: 0.07,
  },
  {
    key: "rent_day", label: "Rent day", source: "bilt", simulatedData: false,
    description: "Bilt members earn points when they pay rent on the 1st. Reach them the morning they're thinking about points.",
    dataNote: "Aggregated Bilt demand signals for your category, groups of 10+ only.",
    params: () => [milesParam(1), { key: "hour", label: "Send at", kind: "number", min: 7, max: 20, step: 1, unit: "o'clock", default: 9 }],
    text: (p) => `Rent day: the 1st of the month at ${fmtHour(num(p, "hour", 9))}`,
    audienceText: (p) => `Bilt members within ${num(p, "miles", 1)} mi`,
    reach: (c, p) => {
      const n = nearbyMembers(c, num(p, "miles", 1));
      return { audience: n, note: `${n} Bilt members within ${num(p, "miles", 1)} mi want ${c.studio.category}; they pay rent on the 1st`, simulated: false, occurrences: 1 };
    },
    conversion: 0.03,
  },
  {
    key: "concierge_ask", label: "Members ask the concierge for you", source: "bilt", simulatedData: true,
    description: "A member asks Bilt's concierge for your category or a theme like date night or beginner classes.",
    dataNote: "Concierge themes from Bilt chat (simulated in this prototype).",
    params: (c) => [{
      key: "theme", label: "Theme", kind: "select", default: "any",
      options: [{ value: "any", label: `Any ${c.studio.category} ask` }, ...(c.demand()?.themes ?? []).map((t) => ({ value: t.key, label: t.label }))],
    }],
    text: (p, c) => {
      const t = c.demand()?.themes.find((x) => x.key === str(p, "theme", "any"));
      return t ? `A member asks the concierge for “${t.label.toLowerCase()}”` : `A member asks the concierge for ${c.studio.category}`;
    },
    audienceText: () => "Members who asked, nearby",
    reach: (c, p) => {
      const themes = c.demand()?.themes ?? [];
      const t = themes.find((x) => x.key === str(p, "theme", "any"));
      const n = t ? t.count : themes.reduce((a, x) => a + x.count, 0);
      return { audience: n, note: t ? `${n} asks for “${t.label.toLowerCase()}” in the last 30 days` : `${n} concierge asks for ${c.studio.category} in the last 30 days`, simulated: true, occurrences: 1 };
    },
    conversion: 0.12,
  },
  {
    key: "first_visit", label: "A guest's first Open Seats visit", source: "bilt", simulatedData: false,
    description: "Someone new to you books through Open Seats. Follow up after their class.",
    dataNote: "Your Open Seats bookings from new customers, last 30 days.",
    params: () => [],
    text: () => "A first-time Open Seats guest attends a class",
    audienceText: () => "New members",
    reach: (c) => {
      const n = c.newGuests30();
      return { audience: n, note: `${n} first-time guests came through Open Seats in the last 30 days`, simulated: false, occurrences: 1 };
    },
    conversion: 0.22,
  },
  {
    key: "lapsed", label: "A guest hasn't come back", source: "bilt", simulatedData: false,
    description: "A past guest goes quiet. Win them back before they forget you.",
    dataNote: "Your visit history and Open Seats bookings.",
    params: () => [{ key: "days", label: "No visit in", kind: "number", min: 7, max: 90, step: 1, unit: "days", default: 21 }],
    text: (p) => `A guest hasn't booked in ${num(p, "days", 21)} days`,
    audienceText: () => "At risk of churning",
    reach: (c, p) => {
      const d = num(p, "days", 21), now = Date.now();
      // People who cross the line in a 30-day window: last visit between d and d+30 days ago.
      const n = c.guests().filter((g) => g.last <= now - d * DAY && g.last > now - (d + 30) * DAY).length;
      return { audience: n, note: `${n} guests last came ${d} to ${d + 30} days ago`, simulated: false, occurrences: 1 };
    },
    conversion: 0.09,
  },
  {
    key: "cross_category", label: "Guests who also book something related", source: "bilt", simulatedData: true,
    description: "Your guests who also spend on a related category with their Bilt card.",
    dataNote: "Cross-category habits from Bilt card data (simulated in this prototype).",
    params: (c) => {
      const h = c.demand()?.habits ?? [];
      return [{ key: "category", label: "Also books", kind: "select", default: h[0]?.category ?? "Dining out", options: h.map((x) => ({ value: x.category, label: `${x.category} (${x.pct}%)` })) }];
    },
    text: (p) => `A guest who also books ${str(p, "category", "Dining out").toLowerCase()}`,
    audienceText: (p) => `Your guests who also book ${str(p, "category", "Dining out").toLowerCase()}`,
    reach: (c, p) => {
      const h = c.demand()?.habits.find((x) => x.category === str(p, "category", ""));
      const pct = h?.pct ?? 20;
      const n = Math.round((c.guests().length * pct) / 100);
      return { audience: n, note: `${pct}% of your ${c.guests().length} guests also book ${str(p, "category", "Dining out").toLowerCase()}${h ? `, mostly ${h.when}` : ""}`, simulated: true, occurrences: 1 };
    },
    conversion: 0.04,
  },

  // ---- Public web data, found by String ----
  {
    key: "competitor_sellout", label: "A nearby competitor sells out", source: "string", simulatedData: false,
    description: "A studio near you sells out or opens a waitlist. Offer the people turned away a seat with you.",
    dataNote: "String searches public schedules for your category near you.",
    params: () => [milesParam(1, 2), AUDIENCE_PARAM],
    text: (p) => `A competitor within ${num(p, "miles", 1)} mi sells out or waitlists a class`,
    audienceText: (p) => AUDIENCE_TEXT[str(p, "audience", "nearby")],
    reach: (c, p) => ({ ...audienceReach(c, p), occurrences: 3 }),
    conversion: 0.07,
    web: {
      query: (s, p) => `${s.category} class ${s.neighborhood} New York sold out OR waitlist this week within ${num(p, "miles", 1)} miles`,
      simulate: (s, _p, seed) => (COMPETITORS[s.category] ?? COMPETITORS.fitness).slice(0, 3).map((name, i) => ({
        title: `${name}: ${["Saturday", "Friday", "Sunday"][i]} ${s.category} class ${seed(name) > 0.5 ? "sold out" : "waitlist open"}`,
        url: `https://www.${slug(name)}.com/schedule`, snippet: `${seed(name + "n") > 0.5 ? "Join the waitlist" : "This class is full"}. ${s.neighborhood}, New York.`,
        source: slug(name) + ".com", position: i + 1,
      })),
    },
  },
  {
    key: "price_drop", label: "ClassPass price drop near you", source: "string", simulatedData: false,
    description: "ClassPass or a competitor cuts the price for your category nearby. Answer with a points offer.",
    dataNote: "String searches ClassPass and competitor pages for your category and area.",
    params: () => [{ key: "pct", label: "Drop of at least", kind: "number", min: 5, max: 50, step: 5, unit: "%", default: 20 }, AUDIENCE_PARAM],
    text: (p, c) => `ClassPass or a competitor drops ${c.studio.category} prices ${num(p, "pct", 20)}%+ nearby`,
    audienceText: (p) => AUDIENCE_TEXT[str(p, "audience", "nearby")],
    reach: (c, p) => ({ ...audienceReach(c, p), occurrences: 1 }),
    conversion: 0.04,
    web: {
      query: (s) => `ClassPass ${s.category} class ${s.neighborhood} New York credits price`,
      simulate: (s, p, seed) => [
        { title: `ClassPass: ${s.category} classes in ${s.neighborhood}`, url: `https://classpass.com/search/new-york/${slug(s.neighborhood)}/${s.category}`, snippet: `Spots from ${Math.round(4 + seed("c") * 6)} credits, down ${num(p, "pct", 20)}% this week.`, source: "classpass.com", position: 1 },
        ...(COMPETITORS[s.category] ?? []).slice(0, 2).map((name, i) => ({
          title: `${name}: intro offer`, url: `https://www.${slug(name)}.com/pricing`, snippet: `First class $${Math.round(18 + seed(name) * 12)}, limited time.`, source: slug(name) + ".com", position: i + 2,
        })),
      ],
    },
  },
  {
    key: "local_event", label: "A local event nearby", source: "string", simulatedData: false,
    description: "A street fair, marathon or concert brings people to your block. Catch them before or after.",
    dataNote: "String searches public event listings for your neighborhood.",
    params: () => [milesParam(1, 2), {
      key: "kind", label: "Event", kind: "select", default: "any",
      options: [{ value: "any", label: "Any event" }, { value: "street fair", label: "Street fair" }, { value: "marathon", label: "Marathon or race" }, { value: "concert", label: "Concert" }, { value: "festival", label: "Festival" }],
    }, AUDIENCE_PARAM],
    text: (p) => `${str(p, "kind", "any") === "any" ? "A local event" : cap(str(p, "kind", "any"))} within ${num(p, "miles", 1)} mi`,
    audienceText: (p) => AUDIENCE_TEXT[str(p, "audience", "nearby")],
    reach: (c, p) => ({ ...audienceReach(c, p), occurrences: 2 }),
    conversion: 0.03,
    web: {
      query: (s, p) => `${str(p, "kind", "any") === "any" ? "street fair OR concert OR festival" : str(p, "kind", "any")} ${s.neighborhood} New York this weekend`,
      simulate: (s, p, seed) => {
        const kind = str(p, "kind", "any");
        const names = kind === "marathon" ? ["NYC Half: course passes Houston St", "Turkey Trot 5K, East River Park"]
          : kind === "concert" ? ["Free concert at Tompkins Square Park", "Bowery Ballroom: Saturday show"]
          : ["Avenue A street fair", `${s.neighborhood} holiday market`, "Second Ave Winter Festival"];
        return names.map((t, i) => ({
          title: t, url: `https://www.nycgovparks.org/events/${slug(t)}`, snippet: `${["Saturday", "Sunday", "Friday"][i % 3]}, ${Math.round(10 + seed(t) * 6)}:00. ${s.neighborhood}.`,
          source: "nycgovparks.org", position: i + 1,
        }));
      },
    },
  },
  {
    key: "weather", label: "Weather changes", source: "string", simulatedData: false,
    description: "A rainy weekend or a cold snap keeps people inside. Invite them in.",
    dataNote: "String searches the public forecast for your neighborhood.",
    params: () => [
      { key: "condition", label: "When it's", kind: "select", default: "rain", options: [{ value: "rain", label: "Rainy" }, { value: "snow", label: "Snowy" }, { value: "cold", label: "Very cold" }, { value: "heat", label: "Very hot" }] },
      { key: "when", label: "On", kind: "select", default: "weekend", options: [{ value: "weekend", label: "A weekend" }, { value: "saturday", label: "A Saturday" }, { value: "any", label: "Any day" }] },
      AUDIENCE_PARAM,
    ],
    text: (p) => `${{ rain: "Rain", snow: "Snow", cold: "A cold snap", heat: "A heat wave" }[str(p, "condition", "rain")] ?? "Rain"} in the forecast ${{ weekend: "for the weekend", saturday: "for Saturday", any: "" }[str(p, "when", "weekend")] ?? ""}`.trim(),
    audienceText: (p) => AUDIENCE_TEXT[str(p, "audience", "nearby")],
    reach: (c, p) => ({ ...audienceReach(c, p), occurrences: { rain: 1.5, snow: 0.6, cold: 1, heat: 0.5 }[str(p, "condition", "rain")] ?? 1 }),
    conversion: 0.05,
    web: {
      query: (s, p) => `${s.neighborhood} New York weather forecast ${{ weekend: "this weekend", saturday: "Saturday", any: "this week" }[str(p, "when", "weekend")] ?? "this week"} ${str(p, "condition", "rain")}`,
      simulate: (s, p, seed) => [
        { title: `${s.neighborhood}, NY 10-day forecast`, url: "https://weather.com/weather/tenday/l/New+York+NY", snippet: `Saturday: ${str(p, "condition", "rain") === "rain" ? `${Math.round(50 + seed("r") * 40)}% chance of rain` : str(p, "condition", "rain")}, high ${Math.round(34 + seed("t") * 12)}°F.`, source: "weather.com", position: 1 },
        { title: "New York City weekend forecast", url: "https://forecast.weather.gov/MapClick.php?CityName=New+York&state=NY", snippet: "Showers likely Saturday afternoon. Breezy.", source: "weather.gov", position: 2 },
      ],
    },
  },

  // ---- The studio's own schedule ----
  {
    key: "empty_seats", label: "A class still has empty seats", source: "studio", simulatedData: false,
    description: "A class is under your fill target close to start. Tell people who'd come.",
    dataNote: "Your schedule and bookings; members nearby from Bilt signals.",
    params: () => [
      { key: "hours", label: "Hours before class", kind: "number", min: 2, max: 72, step: 1, unit: "hours", default: 24 },
      { key: "belowPct", label: "Booked under", kind: "number", min: 30, max: 95, step: 5, unit: "%", default: 60 },
      AUDIENCE_PARAM,
    ],
    text: (p) => `A class is under ${num(p, "belowPct", 60)}% full, ${num(p, "hours", 24)} hours out`,
    audienceText: (p) => AUDIENCE_TEXT[str(p, "audience", "nearby")],
    reach: (c, p) => {
      const under = c.upcoming(num(p, "hours", 24)).filter((s) => s.booked / s.capacity < num(p, "belowPct", 60) / 100);
      const empty = under.reduce((a, s) => a + s.capacity - s.booked, 0);
      const a = audienceReach(c, p);
      return { ...a, note: `${under.length} classes this week are under ${num(p, "belowPct", 60)}% full (${empty} empty seats). ${a.note}.`, occurrences: Math.min(4, Math.max(1, under.length / 2)) };
    },
    conversion: 0.05,
  },
];

const BY_KEY = new Map(TRIGGERS.map((t) => [t.key, t]));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function fmtHour(h: number) { return `${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? "pm" : "am"}`; }

// ---------------- Templates ----------------

function templates(c: Ctx): Template[] {
  const pts = Math.max(400, Math.round((c.studio.minPointsPrice * 0.9) / 100) * 100);
  return [
    {
      id: "tpl_cash", name: "Spend your Bilt Cash here", blurb: "Bilt Cash is expiring nearby: offer a bonus, then a reminder.",
      triggerKey: "bilt_cash_expiring", triggerParams: { miles: 1, days: 14 },
      steps: [
        { type: "send", channel: "bilt", message: "Your Bilt Cash expires soon. Use it on a class at {studio} this week and get 10% back.", biltCashBonusPct: 0.1 },
        { type: "wait", hours: 48 }, { type: "branch", if: "not_booked", else: "stop" },
        { type: "send", channel: "sms", message: "Last few days to use your Bilt Cash: {class} at {studio}, {when}." },
      ],
    },
    {
      id: "tpl_rain", name: "Rainy weekend, come inside", blurb: "String watches the forecast; members with expiring Bilt Cash hear first.",
      triggerKey: "weather", triggerParams: { condition: "rain", when: "weekend", audience: "expiring" },
      steps: [{ type: "send", channel: "sms", message: "Rain all weekend? Come in from it. Seats open Saturday at {studio}, {points} pts.", offerPoints: pts }],
    },
    {
      id: "tpl_rent", name: "Rent day treat", blurb: "Members just earned points on rent. Show them where to use them.",
      triggerKey: "rent_day", triggerParams: { miles: 1, hour: 9 },
      steps: [{ type: "send", channel: "bilt", message: "You just earned points on rent. Treat yourself: a class at {studio} for {points} pts.", offerPoints: pts }],
    },
    {
      id: "tpl_sellout", name: "Competitor sold out", blurb: "String spots a full class nearby; offer the people turned away a seat.",
      triggerKey: "competitor_sellout", triggerParams: { miles: 1, audience: "nearby" },
      steps: [{ type: "send", channel: "bilt", message: "Couldn't get a spot this weekend? {studio} has seats in {class}, {when}." }],
    },
    {
      id: "tpl_asks", name: "Answer concierge asks", blurb: "Members asked Bilt's concierge for something you teach.",
      triggerKey: "concierge_ask", triggerParams: { theme: "any" },
      steps: [{ type: "wait", hours: 1 }, { type: "send", channel: "bilt", message: "You asked the concierge for a class like this. {studio} has seats in {class}, {when}." }],
    },
    {
      id: "tpl_empty", name: "Last-minute seats", blurb: "A class is under 60% a day out: text first, then add an offer.",
      triggerKey: "empty_seats", triggerParams: { hours: 24, belowPct: 60, audience: "nearby" },
      steps: [
        { type: "send", channel: "sms", message: "{seats} seats left in {class} tomorrow at {studio}. Book on Bilt." },
        { type: "wait", hours: 6 }, { type: "branch", if: "not_booked", else: "stop" },
        { type: "send", channel: "bilt", message: "Still a seat for you in {class}, now {points} pts.", offerPoints: pts },
      ],
    },
  ];
}

// ---------------- Catalog, validation, projections ----------------

function studioOrThrow(studioId: string) {
  const s = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!s) throw new FlowError("Unknown studio");
  return s;
}

export function catalog(studioId: string): { triggers: TriggerInfo[]; templates: Template[] } {
  const c = context(studioOrThrow(studioId));
  return {
    triggers: TRIGGERS.map((t) => ({ key: t.key, label: t.label, source: t.source, description: t.description, dataNote: t.dataNote, params: t.params(c), simulatedData: t.simulatedData })),
    templates: templates(c),
  };
}

function validateParams(t: TriggerDef, c: Ctx, raw: unknown): TriggerParams {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: TriggerParams = {};
  for (const d of t.params(c)) {
    const v = input[d.key];
    if (d.kind === "number") {
      if (v === undefined || v === null || v === "") { out[d.key] = d.default; continue; }
      const n = Number(v);
      if (!Number.isFinite(n) || n < d.min || n > d.max) throw new FlowError(`${d.label} must be ${d.min} to ${d.max} ${d.unit}`);
      out[d.key] = Math.round(n / d.step) * d.step;
    } else {
      if (v === undefined || v === null || v === "") { out[d.key] = d.default; continue; }
      if (!d.options.some((o) => o.value === v)) throw new FlowError(`${d.label}: choose one of the options`);
      out[d.key] = String(v);
    }
  }
  return out;
}

export function validateSteps(raw: unknown): Step[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new FlowError("Add at least one step");
  if (raw.length > MAX_STEPS) throw new FlowError(`A flow can have at most ${MAX_STEPS} steps`);
  const steps: Step[] = raw.map((s: unknown, i): Step => {
    const o = s && typeof s === "object" ? (s as Record<string, unknown>) : {};
    const n = i + 1;
    if (o.type === "wait") {
      const h = Number(o.hours);
      if (!Number.isInteger(h) || h < 0 || h > MAX_WAIT_HOURS) throw new FlowError(`Step ${n}: wait must be 0 to ${MAX_WAIT_HOURS} hours`);
      return { type: "wait", hours: h };
    }
    if (o.type === "send") {
      if (!CHANNELS.includes(o.channel as FlowChannel)) throw new FlowError(`Step ${n}: choose a channel`);
      const m = String(o.message ?? "").trim();
      if (!m || m.length > MAX_MESSAGE) throw new FlowError(`Step ${n}: message must be 1 to ${MAX_MESSAGE} characters`);
      const step: Step = { type: "send", channel: o.channel as FlowChannel, message: m };
      if (o.offerPoints != null && o.offerPoints !== "") {
        const p = Number(o.offerPoints);
        if (!Number.isInteger(p) || p < 0 || p > MAX_OFFER_POINTS) throw new FlowError(`Step ${n}: offer must be 0 to ${MAX_OFFER_POINTS.toLocaleString()} pts`);
        if (p > 0) step.offerPoints = p;
      }
      if (o.biltCashBonusPct != null && o.biltCashBonusPct !== "") {
        const b = Number(o.biltCashBonusPct);
        if (!Number.isFinite(b) || b < 0 || b > MAX_BILT_CASH_BONUS) throw new FlowError(`Step ${n}: Bilt Cash bonus must be 0 to ${MAX_BILT_CASH_BONUS * 100}%`);
        if (b > 0) step.biltCashBonusPct = Math.round(b * 100) / 100;
      }
      return step;
    }
    if (o.type === "branch") {
      if (o.if !== "not_booked" && o.if !== "not_opened") throw new FlowError(`Step ${n}: branch must be “not booked” or “not opened”`);
      return { type: "branch", if: o.if, else: "stop" };
    }
    throw new FlowError(`Step ${n}: unknown step type`);
  });
  if (!steps.some((s) => s.type === "send")) throw new FlowError("Add at least one Send step");
  steps.forEach((s, i) => {
    if (s.type !== "branch") return;
    if (!steps.slice(0, i).some((x) => x.type === "send")) throw new FlowError(`Step ${i + 1}: a branch needs a Send before it`);
    if (!steps.slice(i + 1).some((x) => x.type === "send")) throw new FlowError(`Step ${i + 1}: a branch needs a Send after it`);
  });
  return steps;
}

const CHANNEL_FACTOR: Record<FlowChannel, number> = { sms: 1.2, bilt: 1, email: 0.7, instagram: 0.45 };

function project(t: TriggerDef, r: Reach, steps: Step[], c: Ctx) {
  const floored = t.source !== "studio" && r.audience > 0 && r.audience < PRIVACY_MIN_MEMBERS;
  const sends = steps.filter((s): s is Extract<Step, { type: "send" }> => s.type === "send");
  let conv = t.conversion * (sends[0] ? CHANNEL_FACTOR[sends[0].channel] : 0);
  sends.slice(1).forEach((s, i) => {
    const afterBranch = steps.findIndex((x) => x === s) > steps.findIndex((x) => x.type === "branch") && steps.some((x) => x.type === "branch");
    conv += t.conversion * CHANNEL_FACTOR[s.channel] * (afterBranch ? 0.35 : 0.2) / (i + 1);
  });
  if (sends.some((s) => (s.offerPoints ?? 0) > 0)) conv *= 1.25;
  const bonus = Math.max(0, ...sends.map((s) => s.biltCashBonusPct ?? 0));
  conv *= 1 + bonus * 2;
  conv = Math.min(0.4, conv);
  const reach = floored ? 0 : r.audience;
  const boost = Math.min(2, 1 + 0.25 * (r.occurrences - 1));
  const bookings = Math.round(reach * conv * boost * 10) / 10;
  return {
    reach, floored, conversionPct: Math.round(conv * 1000) / 10,
    bookings: Math.round(bookings), revenueUsd: Math.round(bookings * c.avgPrice),
  };
}

export async function preview(studioId: string, body: { triggerKey?: unknown; triggerParams?: unknown; steps?: unknown }): Promise<FlowPreview> {
  const studio = studioOrThrow(studioId);
  const c = context(studio);
  const t = BY_KEY.get(String(body.triggerKey ?? ""));
  if (!t) throw new FlowError("Choose a trigger");
  const params = validateParams(t, c, body.triggerParams);
  let steps: Step[];
  try { steps = validateSteps(body.steps); } catch { steps = [{ type: "send", channel: "bilt", message: "-" }]; }
  const r = t.reach(c, params);
  const p = project(t, r, steps, c);
  let web: FlowPreview["web"] = null;
  if (t.web) {
    const q = t.web.query(studio, params);
    const out = await webSearch({ query: q, location: "New York, NY", searchCount: 5 }, (_q, seed) => t.web!.simulate(studio, params, seed));
    web = { query: out.query, simulated: out.simulated, matches: out.results.slice(0, 5).map((x) => ({ title: x.title, url: x.url, snippet: x.snippet, source: x.source })) };
  }
  return {
    trigger: { key: t.key, label: t.text(params, c), source: t.source },
    reach: p.reach, floored: p.floored,
    reachNote: p.floored ? `Under ${PRIVACY_MIN_MEMBERS} members, so the count stays hidden. The flow still runs.` : r.note,
    reachSimulated: r.simulated,
    projected: { bookings: p.bookings, revenueUsd: p.revenueUsd, conversionPct: p.conversionPct },
    web,
  };
}

// ---------------- Rows <-> flows ----------------

/** Seeded rows predate the catalog: map their trigger text to the closest trigger for source and projections. */
function legacyTrigger(text: string): { key: string; params: TriggerParams } | null {
  const s = text.toLowerCase();
  if (/first-time|first visit/.test(s)) return { key: "first_visit", params: {} };
  const lapsed = s.match(/hasn't booked in (\d+)/);
  if (lapsed) return { key: "lapsed", params: { days: Math.min(90, Number(lapsed[1])) } };
  const under = s.match(/under (\d+)% full, (\d+) hours/);
  if (under) return { key: "empty_seats", params: { belowPct: Number(under[1]), hours: Math.min(72, Number(under[2])), audience: "nearby" } };
  return null;
}

function legacySteps(a: Row): Step[] {
  const send: Step = { type: "send", channel: (CHANNELS.includes(a.channel as FlowChannel) ? a.channel : "bilt") as FlowChannel, message: a.message, ...(a.offerPoints != null ? { offerPoints: a.offerPoints } : {}) };
  return a.waitHours > 0 ? [{ type: "wait", hours: a.waitHours }, send] : [send];
}

function parseJson<T>(s: string | null, d: T): T {
  if (!s) return d;
  try { return JSON.parse(s) as T; } catch { return d; }
}

function toFlow(a: Row, c: Ctx): FlowAutomation {
  const legacy = a.triggerKey ? null : legacyTrigger(a.trigger);
  const key = a.triggerKey ?? legacy?.key ?? null;
  const t = key ? BY_KEY.get(key) : undefined;
  const steps = parseJson<Step[] | null>(a.steps, null) ?? legacySteps(a);
  const params = a.triggerKey ? parseJson<TriggerParams>(a.triggerParams, {}) : legacy?.params ?? {};
  let projected = { reach: 0, bookings: 0, revenueUsd: 0 };
  if (t) {
    try {
      const p = project(t, t.reach(c, params), steps, c);
      projected = { reach: p.reach, bookings: p.bookings, revenueUsd: p.revenueUsd };
    } catch { /* keep zeros */ }
  }
  return {
    id: a.id, name: a.name, channel: a.channel as FlowChannel, trigger: a.trigger, waitHours: a.waitHours, message: a.message,
    offerPoints: a.offerPoints, audience: a.audience, status: a.status === "paused" ? "paused" : "running",
    triggered: a.triggered, converted: a.converted, revenueUsd: a.revenueUsd, updatedAt: a.updatedAt,
    triggerKey: key, triggerParams: params, triggerSource: t?.source ?? "studio", steps, projected,
  };
}

/** Every automation for a studio with its flow parsed (used by marketing()). */
export function flowsFor(studioId: string): FlowAutomation[] {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) return [];
  const c = context(studio);
  return db.select().from(automations).where(eq(automations.studioId, studioId)).all().map((a) => toFlow(a, c));
}

/** The legacy columns, kept filled so older readers (concierge, teaser) keep working. */
function legacyColumns(t: TriggerDef, params: TriggerParams, steps: Step[], c: Ctx) {
  const first = steps.findIndex((s) => s.type === "send");
  const send = steps[first] as Extract<Step, { type: "send" }>;
  const waitHours = steps.slice(0, first).reduce((a, s) => a + (s.type === "wait" ? s.hours : 0), 0);
  return {
    trigger: t.text(params, c), audience: t.audienceText(params), channel: send.channel, message: send.message,
    offerPoints: send.offerPoints ?? null, waitHours: Math.min(MAX_WAIT_HOURS, waitHours),
  };
}

function cleanName(raw: unknown) {
  const n = String(raw ?? "").trim();
  if (!n || n.length > 60) throw new FlowError("Name must be 1 to 60 characters");
  return n;
}

export function createAutomation(studioId: string, body: { name?: unknown; triggerKey?: unknown; triggerParams?: unknown; steps?: unknown; status?: unknown }) {
  const studio = studioOrThrow(studioId);
  const c = context(studio);
  const t = BY_KEY.get(String(body.triggerKey ?? ""));
  if (!t) throw new FlowError("Choose a trigger");
  const name = cleanName(body.name);
  const params = validateParams(t, c, body.triggerParams);
  const steps = validateSteps(body.steps);
  const id = `auto_${crypto.randomBytes(5).toString("hex")}`;
  db.insert(automations).values({
    id, studioId, name, ...legacyColumns(t, params, steps, c),
    status: body.status === "paused" ? "paused" : "running", triggered: 0, converted: 0, revenueUsd: 0,
    updatedAt: new Date().toISOString(), triggerKey: t.key, triggerParams: JSON.stringify(params), steps: JSON.stringify(steps),
  }).run();
  return toFlow(db.select().from(automations).where(eq(automations.id, id)).get()!, c);
}

export type FlowPatch = {
  status?: unknown; name?: unknown; triggerKey?: unknown; triggerParams?: unknown; steps?: unknown;
  waitHours?: unknown; message?: unknown; offerPoints?: unknown;
};

/**
 * Change an automation. Accepts the flow (name, trigger, params, steps) and the older single-step fields
 * (waitHours, message, offerPoints), which edit the first wait / first send so the card's quick tweaks still work.
 */
export function patchAutomation(studioId: string, id: string, patch: FlowPatch) {
  const studio = studioOrThrow(studioId);
  const c = context(studio);
  const a = db.select().from(automations).where(and(eq(automations.id, id), eq(automations.studioId, studioId))).get();
  if (!a) throw new FlowError("Automation not found");
  const set: Partial<Row> = { updatedAt: new Date().toISOString() };
  if (patch.status !== undefined) {
    if (patch.status !== "running" && patch.status !== "paused") throw new FlowError("Status must be running or paused");
    set.status = patch.status;
  }
  if (patch.name !== undefined) set.name = cleanName(patch.name);

  const flowTouched = patch.triggerKey !== undefined || patch.triggerParams !== undefined || patch.steps !== undefined
    || patch.waitHours !== undefined || patch.message !== undefined || patch.offerPoints !== undefined;
  if (flowTouched) {
    const current = toFlow(a, c);
    const key = patch.triggerKey !== undefined ? String(patch.triggerKey) : current.triggerKey;
    const t = key ? BY_KEY.get(key) : undefined;
    let steps = patch.steps !== undefined ? validateSteps(patch.steps) : current.steps;
    // Older single-step fields edit the first wait and first send.
    if (patch.waitHours !== undefined || patch.message !== undefined || patch.offerPoints !== undefined) {
      steps = steps.map((s) => ({ ...s }));
      const si = steps.findIndex((s) => s.type === "send");
      if (patch.waitHours !== undefined) {
        const wi = steps.findIndex((s) => s.type === "wait");
        if (wi >= 0 && wi < si) (steps[wi] as Extract<Step, { type: "wait" }>).hours = Number(patch.waitHours);
        else if (Number(patch.waitHours) !== 0) steps.unshift({ type: "wait", hours: Number(patch.waitHours) });
      }
      const send = steps.find((s) => s.type === "send") as Extract<Step, { type: "send" }>;
      if (patch.message !== undefined) send.message = String(patch.message);
      if (patch.offerPoints !== undefined) send.offerPoints = patch.offerPoints === null ? null : Number(patch.offerPoints);
      steps = validateSteps(steps);
    }
    if (t) {
      const params = patch.triggerKey !== undefined || patch.triggerParams !== undefined
        ? validateParams(t, c, patch.triggerParams ?? (patch.triggerKey === current.triggerKey ? current.triggerParams : {}))
        : current.triggerParams;
      const legacy = legacyColumns(t, params, steps, c);
      // A seeded row keeps its own trigger wording until the owner picks a trigger.
      Object.assign(set, a.triggerKey || patch.triggerKey !== undefined ? legacy : { ...legacy, trigger: a.trigger, audience: a.audience });
      if (a.triggerKey || patch.triggerKey !== undefined || patch.triggerParams !== undefined || patch.steps !== undefined) {
        set.triggerKey = t.key; set.triggerParams = JSON.stringify(params);
      }
    } else if (patch.triggerKey !== undefined) {
      throw new FlowError("Choose a trigger");
    } else {
      const first = steps.findIndex((s) => s.type === "send");
      const send = steps[first] as Extract<Step, { type: "send" }>;
      Object.assign(set, { channel: send.channel, message: send.message, offerPoints: send.offerPoints ?? null,
        waitHours: steps.slice(0, first).reduce((x, s) => x + (s.type === "wait" ? s.hours : 0), 0) });
    }
    // Rows that were never flows stay that way for single-field tweaks; anything else stores the steps.
    if (a.steps || patch.steps !== undefined || patch.triggerKey !== undefined) set.steps = JSON.stringify(steps);
  }
  db.update(automations).set(set).where(eq(automations.id, id)).run();
  return toFlow(db.select().from(automations).where(eq(automations.id, id)).get()!, c);
}

export function deleteAutomation(studioId: string, id: string) {
  const r = db.delete(automations).where(and(eq(automations.id, id), eq(automations.studioId, studioId))).run();
  if (!r.changes) throw new FlowError("Automation not found");
  return { deleted: id };
}

// ---------------- Drafting from a plain-language description ----------------

const KEYWORDS: [RegExp, string][] = [
  [/rain|snow|weather|storm|cold snap|heat wave|forecast/, "weather"],
  [/sold out|sells out|waitlist|competitor|full class/, "competitor_sellout"],
  [/classpass|price drop|cheaper|discount war/, "price_drop"],
  [/street fair|marathon|concert|festival|event|parade/, "local_event"],
  [/rent/, "rent_day"],
  [/expir|bilt cash/, "bilt_cash_expiring"],
  [/asked|asks|concierge|date night|beginner/, "concierge_ask"],
  [/haven't|hasn't|lapsed|miss|win back|come back|churn/, "lapsed"],
  [/first visit|first-time|first time|welcome|new guest/, "first_visit"],
  [/also book|also go|dining|restaurant|spa|related/, "cross_category"],
  [/empty|last-minute|last minute|unsold|slow class|seats left/, "empty_seats"],
];

function ruleDraft(c: Ctx, text: string): FlowDraft {
  const s = text.toLowerCase();
  const hits = KEYWORDS.filter(([re]) => re.test(s)).map(([, k]) => k);
  const key = hits[0] ?? "empty_seats";
  const tpl = templates(c).find((t) => t.triggerKey === key);
  const t = BY_KEY.get(key)!;
  const params: TriggerParams = { ...Object.fromEntries(t.params(c).map((d) => [d.key, d.default])), ...(tpl?.triggerParams ?? {}) };
  if (key === "weather") {
    params.condition = /snow/.test(s) ? "snow" : /cold/.test(s) ? "cold" : /heat|hot/.test(s) ? "heat" : "rain";
    params.when = /saturday/.test(s) ? "saturday" : /weekend|sunday/.test(s) ? "weekend" : "any";
  }
  // A second keyword that names an audience ("people with expiring Bilt Cash") becomes the String trigger's audience.
  if (t.params(c).some((d) => d.key === "audience")) {
    params.audience = /expir|bilt cash/.test(s) ? "expiring" : /guest|regular|past/.test(s) ? "guests" : str(params, "audience", "nearby");
  }
  const days = s.match(/(\d+)\s*days?/);
  if (days && t.params(c).some((d) => d.key === "days")) params.days = Number(days[1]);
  const channel: FlowChannel = /\btext|sms\b/.test(s) ? "sms" : /email/.test(s) ? "email" : /instagram|\big\b/.test(s) ? "instagram" : "bilt";
  const steps: Step[] = tpl ? tpl.steps.map((x) => ({ ...x })) : [{ type: "send", channel, message: `A seat for you at {studio}: {class}, {when}.` }];
  const first = steps.find((x) => x.type === "send") as Extract<Step, { type: "send" }>;
  first.channel = channel;
  const pts = s.match(/(\d[\d,]*)\s*(pts|points)/);
  if (pts) first.offerPoints = Math.min(MAX_OFFER_POINTS, Number(pts[1].replace(/,/g, "")));
  return { name: tpl?.name ?? t.label, triggerKey: key, triggerParams: params, steps };
}

export async function draft(studioId: string, text: string): Promise<{ draft: FlowDraft; by: "claude" | "rules" }> {
  const studio = studioOrThrow(studioId);
  const c = context(studio);
  const t = text.trim();
  if (!t) throw new FlowError("Describe the automation you want");
  if (t.length > 500) throw new FlowError("Keep the description under 500 characters");
  const cat = catalog(studioId);
  const out = await draftAutomation(t, { name: studio.name, category: studio.category, neighborhood: studio.neighborhood }, cat.triggers);
  if (out) {
    const def = BY_KEY.get(out.triggerKey);
    if (def) {
      try {
        const params = validateParams(def, c, out.triggerParams);
        const steps = validateSteps(out.steps);
        return { draft: { name: out.name.slice(0, 60) || def.label, triggerKey: def.key, triggerParams: params, steps }, by: "claude" };
      } catch { /* fall through to rules */ }
    }
  }
  return { draft: ruleDraft(c, t), by: "rules" };
}
