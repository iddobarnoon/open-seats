import "server-only";
import crypto from "node:crypto";
import { and, eq, gte } from "drizzle-orm";
import { db, studios, classSessions } from "@/db";
import { guests, type Guest } from "./neighborhood";
import { DAY_NAMES, hourLabel, nyParts, POINT_VALUE_USD } from "./time";
import { personalCampaign } from "./claude";

// A campaign for one guest: everything we know about them, pulled together, and a short sequence of messages
// written for them alone. Nothing sends from here; the owner reviews and launches it in the guest profile.
// Bilt-side signals (spend elsewhere, points balance) are simulated per guest and labeled in the UI.

const DAY = 86400000;
const h01 = (s: string) => parseInt(crypto.createHash("sha256").update(s).digest("hex").slice(0, 8), 16) / 0xffffffff;

export type Signal = { label: string; value: string; detail: string; simulated?: boolean };
export type Step = { day: number; channel: "sms" | "email" | "bilt"; title: string; message: string; offer: string | null; costUsd: number };
export type PersonalCampaign = {
  guestId: string; name: string; goal: "win_back" | "second_visit" | "thank_you" | "upgrade" | "keep_warm";
  headline: string;
  /** Days between their visits while they were regular, and days since the last one. */
  cadence: { usualGapDays: number | null; daysSince: number; overdueX: number | null };
  /** Every visit we know of, oldest first, as days before today, for the dot timeline. */
  visits: { daysAgo: number; title: string; via: string }[];
  signals: Signal[];
  hold: { sessionId: string; label: string; seatsLeft: number } | null;
  steps: Step[];
  worthUsd: number;
  by: "claude" | "rules";
};

export class CampaignError extends Error {}

const GOAL_OF: Record<Guest["segment"], PersonalCampaign["goal"]> = {
  risk: "win_back", new: "second_visit", vip: "thank_you", convert: "upgrade", regular: "keep_warm", occasional: "keep_warm",
};

export async function buildCampaign(studioId: string, guestId: string): Promise<PersonalCampaign> {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  const data = guests(studioId);
  const g = data?.guests.find((x) => x.id === guestId);
  if (!studio || !data || !g) throw new CampaignError("Couldn't find that guest");
  const first = g.name.startsWith("Bilt member") ? null : g.name.split(" ")[0] ?? null;
  const now = Date.now();

  // Their rhythm: the median gap between visits, and how far past it they are.
  const times = g.history.map((h) => new Date(h.at).getTime()).sort((a, b) => a - b);
  const gaps = times.slice(1).map((t, i) => (t - times[i]!) / DAY).filter((d) => d > 0.5).sort((a, b) => a - b);
  const usualGapDays = gaps.length ? Math.max(1, Math.round(gaps[Math.floor(gaps.length / 2)]!)) : null;
  const overdueX = usualGapDays ? Math.round((g.lastDays / usualGapDays) * 10) / 10 : null;
  const visits = times.map((t, i) => ({ daysAgo: Math.round((now - t) / DAY), title: g.history.find((h) => new Date(h.at).getTime() === t)?.title ?? "Class", via: g.history[i]?.via ?? "" }));

  // The next session of their favorite class, nearest their usual day, with a seat to hold for them.
  const upcoming = db.select().from(classSessions)
    .where(and(eq(classSessions.studioId, studioId), gte(classSessions.startsAt, new Date(now + DAY / 2).toISOString()))).all()
    .filter((s) => s.booked < s.capacity)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const usualDow = g.usualTime ? DAY_NAMES.findIndex((d) => g.usualTime!.startsWith(d)) : -1;
  const score = (s: (typeof upcoming)[number]) => {
    const p = nyParts(new Date(s.startsAt));
    return (s.title === g.favoriteClass ? 0 : 10) + (p.dow === usualDow ? 0 : 3) + (new Date(s.startsAt).getTime() - now) / (7 * DAY);
  };
  const best = [...upcoming].sort((a, b) => score(a) - score(b))[0];
  const hold = best ? (() => {
    const p = nyParts(new Date(best.startsAt));
    return { sessionId: best.id, label: `${DAY_NAMES[p.dow]} ${hourLabel(p.hour)} ${best.title}`, seatsLeft: best.capacity - best.booked, instructor: best.instructor };
  })() : null;

  // Bilt-side signals (simulated, deterministic per guest).
  const r = h01(g.id + "bilt");
  const pointsBalance = g.isBiltMember ? Math.round((4000 + r * 38000) / 100) * 100 : 0;
  const elsewhere = g.segment === "risk" && g.isBiltMember && r > 0.35
    ? (["a climbing gym", "a yoga studio", "another pottery studio", "a spin studio"][Math.floor(r * 4)] ?? "a yoga studio") : null;
  const paysWith = Object.entries(g.payments).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "studio";
  const payLabel = { points: "Bilt Points", biltCash: "Bilt Cash", card: "their Bilt Card", studio: "card at the studio" }[paysWith] ?? "card";
  const avgTicket = g.visits ? g.spendUsd / g.visits : 40;

  const signals: Signal[] = [
    { label: "With you", value: `${g.visits} visits · $${Math.round(g.spendUsd).toLocaleString()}`, detail: `Since ${new Date(g.firstAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })}` },
    ...(g.favoriteClass ? [{ label: "Their class", value: g.favoriteClass, detail: g.usualTime ? `Usually ${g.usualTime}` : "No set time" }] : []),
    ...(usualGapDays ? [{ label: "Their rhythm", value: `Every ${usualGapDays} days`, detail: `${g.lastDays} days since the last one` }] : []),
    { label: "Pays with", value: `Pays with ${payLabel}`, detail: `About $${Math.round(avgTicket)} a visit` },
    ...(g.isBiltMember ? [{ label: "Bilt Points", value: `${pointsBalance.toLocaleString()} pts`, detail: `Worth about $${Math.round(pointsBalance * POINT_VALUE_USD)} here`, simulated: true }] : []),
    ...(elsewhere ? [{ label: "Since they stopped", value: `Started at ${elsewhere}`, detail: "3 Bilt Card visits in the last month", simulated: true }] : []),
  ];

  // What a year of them is worth, so the owner sees why the offer is worth its cost.
  const worthUsd = Math.round(usualGapDays ? (365 / usualGapDays) * avgTicket : avgTicket * 6);
  const goal = GOAL_OF[g.segment];
  const offerPts = Math.round(Math.min(2400, Math.max(500, avgTicket / POINT_VALUE_USD / 2)) / 100) * 100;

  const facts = {
    studio: studio.name, category: studio.category, neighborhood: studio.neighborhood, firstName: first, goal,
    visits: g.visits, spendUsd: Math.round(g.spendUsd), favoriteClass: g.favoriteClass, usualTime: g.usualTime,
    usualGapDays, daysSince: g.lastDays, paysWith: payLabel, isBiltMember: g.isBiltMember, canEmail: g.known,
    pointsBalance: g.isBiltMember ? pointsBalance : null, startedElsewhere: elsewhere,
    heldSeat: hold ? { label: hold.label, seatsLeft: hold.seatsLeft, instructor: hold.instructor } : null,
    offerPoints: g.isBiltMember ? offerPts : null, lastClasses: g.history.slice(0, 3).map((h) => h.title),
  };
  const written = await personalCampaign(facts);
  const steps = written?.steps.filter((s) => s.channel !== "email" || g.known).filter((s) => s.channel !== "bilt" || g.isBiltMember)
    ?? fallbackSteps(g, first, studio.name, hold ? { label: hold.label, seatsLeft: hold.seatsLeft, instructor: hold.instructor } : null, offerPts, pointsBalance);
  const headline = written?.headline ?? fallbackHeadline(g, first, usualGapDays);

  return {
    guestId: g.id, name: g.name, goal, headline,
    cadence: { usualGapDays, daysSince: g.lastDays, overdueX },
    visits, signals, hold: hold ? { sessionId: hold.sessionId, label: hold.label, seatsLeft: hold.seatsLeft } : null,
    steps: steps.slice(0, 3).map((s) => ({ ...s, costUsd: s.offer && /pts|points/i.test(s.offer) ? Math.round(offerPts * POINT_VALUE_USD) : 0 })),
    worthUsd, by: written ? "claude" : "rules",
  };
}

function fallbackHeadline(g: Guest, first: string | null, gap: number | null) {
  const who = first ?? "This guest";
  if (g.segment === "risk") return `${who} came every ${gap ?? "few"} days and has been gone ${g.lastDays}`;
  if (g.segment === "new") return `${who} tried ${g.favoriteClass ?? "a class"} once: get the second visit`;
  if (g.segment === "vip") return `${who} is one of your best guests: thank them`;
  return `Keep ${who} coming back`;
}

function fallbackSteps(g: Guest, first: string | null, studio: string, hold: { label: string; seatsLeft: number; instructor: string | null } | null, pts: number, balance: number): Omit<Step, "costUsd">[] {
  const hi = first ? `Hi ${first}` : "Hi";
  const cls = g.favoriteClass ?? "your class";
  const weeks = Math.max(2, Math.round(g.lastDays / 7));
  // "Tuesday evenings" reads as a plural already; keep the day capitalized.
  const usual = g.usualTime ?? null;
  // Guests who still come get a thank-you, not a "we miss you".
  if (g.segment !== "risk" && g.lastDays < 14) {
    const thanks: Omit<Step, "costUsd">[] = [
      { day: 0, channel: "sms", title: "A thank-you", offer: null,
        message: `${hi}, ${g.visits} visits and counting. Thank you for being part of ${studio}! – the team` },
    ];
    if (hold) thanks.push({ day: 3, channel: "sms", title: "First pick", offer: "Seat held 48h",
      message: `${hi}, I saved you a seat at ${hold.label} before it goes public. Want it?` });
    if (g.isBiltMember) thanks.push({ day: 7, channel: "bilt", title: "Points on us", offer: `${pts.toLocaleString()} pts`,
      message: `${pts.toLocaleString()} bonus points on your next ${cls}, as a thank-you.` });
    return thanks;
  }
  const steps: Omit<Step, "costUsd">[] = [
    { day: 0, channel: "sms", title: "A note from you", offer: hold ? "Seat held 48h" : null,
      message: `${hi}, ${usual ? `${usual} haven't been the same` : `it's been ${weeks} weeks`} without you! ` +
        (hold ? `${hold.seatsLeft <= 3 ? `Only ${hold.seatsLeft} left, but I` : "I"}'m holding you a seat at ${hold.label}${hold.instructor ? ` with ${hold.instructor}` : ""}. Want it?` : `${cls} misses you. Come back this week?`) + ` – ${studio}` },
  ];
  if (g.isBiltMember) steps.push({ day: 3, channel: "bilt", title: "Points to come back", offer: `${pts.toLocaleString()} pts`,
    message: `${pts.toLocaleString()} bonus points on your next ${cls}. You already have ${balance.toLocaleString()} to use.` });
  if (g.known) steps.push({ day: 7, channel: "email", title: "Bring a friend", offer: "Free friend pass",
    message: `${hi}, you've made ${g.visits} visits to ${studio}, and your next ${cls} comes with a free pass for a friend. ${usual ? `${usual} are yours whenever you're ready.` : "Pick any night that works."}` });
  return steps;
}
