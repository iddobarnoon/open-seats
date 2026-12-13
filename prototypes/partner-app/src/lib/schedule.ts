// Schedule changes the owner makes from the partner app: add a weekly class, move one to another day and hour,
// or pause it for a few weeks. Each change writes to class_session (the same rows the forecast, Open Seats and
// reports read) and keeps a snapshot so Undo puts everything back.
//
// The studio's booking tool isn't connected (MISSING.md #6), so changes land in our database only.
import crypto from "node:crypto";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { db } from "#partner/db";
import { automations, classSessions, listings, scheduleChanges, slotRules, studios } from "#partner/db/schema";
import { weeklySlots } from "./pricing";
import { DAY_NAMES, hourLabel, nyDate, nyParts } from "./time";

type Session = typeof classSessions.$inferSelect;
type Listing = typeof listings.$inferSelect;
type SlotRuleRow = typeof slotRules.$inferSelect;

export class ScheduleError extends Error {}

const DAY = 86400000;
const id = (p: string) => `${p}_${crypto.randomBytes(5).toString("hex")}`;
const slotKeyOf = (studioId: string, title: string, dow: number, hour: number) => `${studioId}|${title}|${dow}|${hour}`;
const when = (dow: number, hour: number) => `${DAY_NAMES[dow]} ${hourLabel(hour)}`;

export type ClassInput = {
  title: string; dow: number; hour: number; capacity: number; cashPrice: number; weeks: number; materialCostPerSeat?: number;
  durationMinutes: number; description?: string; instructor?: string;
};
/** Move a weekly class; optionally rename it or change who teaches it at the new time. */
export type MoveInput = { slotKey: string; dow: number; hour: number; title?: string; instructor?: string };
export type FollowUp = { id: string; text: string; done: boolean };
export type PauseInput = { slotKey: string; weeks: number };

type Snapshot = {
  inserted?: string[];
  before?: Session[];
  deleted?: Session[];
  deletedListings?: Listing[];
  rekey?: { from: string; to: string; offeredBefore: string | null; ruleBefore: SlotRuleRow | null };
};

function studioOrThrow(studioId: string) {
  const s = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!s) throw new ScheduleError("Unknown studio");
  return s;
}

const int = (v: unknown, lo: number, hi: number, what: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new ScheduleError(`${what} must be ${lo} to ${hi}`);
  return n;
};

/** The next `count` starts on a weekday and hour, the first at least two hours from now. */
function nextStarts(dow: number, hour: number, count: number, now = new Date()) {
  const p = nyParts(now);
  const out: Date[] = [];
  for (let i = 0; out.length < count && i < count * 7 + 14; i++) {
    const day = new Date(Date.UTC(p.y, p.m, p.d + i));
    if (day.getUTCDay() !== dow) continue;
    const at = nyDate(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour);
    if (at.getTime() > now.getTime() + 2 * 3600000) out.push(at);
  }
  return out;
}

/** The same week, another weekday and hour; pushed a week later if that would already have started. */
function shifted(startsAt: string, dow: number, hour: number, now = new Date()) {
  const p = nyParts(new Date(startsAt));
  const monday = (p.dow + 6) % 7;
  const target = (dow + 6) % 7;
  let at = nyDate(p.y, p.m, p.d - monday + target, hour);
  if (at.getTime() <= now.getTime() + 2 * 3600000) at = new Date(at.getTime() + 7 * DAY);
  return at.toISOString();
}

const endLabel = (hour: number, minutes: number) => {
  const t = hour * 60 + minutes, h = Math.floor(t / 60) % 24, m = t % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
const text = (v: unknown, max: number, what: string) => {
  const t = String(v ?? "").trim();
  if (t.length > max) throw new ScheduleError(`${what} can be up to ${max} characters`);
  return t || null;
};

/** Automations whose messages name this class, so the owner knows to update them after a rename or move. */
function automationsMentioning(studioId: string, title: string) {
  const t = title.toLowerCase();
  return db.select().from(automations).where(eq(automations.studioId, studioId)).all().filter((a) => `${a.name} ${a.message}`.toLowerCase().includes(t));
}
const todo = (items: (string | false | null | undefined)[]): FollowUp[] =>
  items.filter((x): x is string => !!x).map((t, i) => ({ id: `f${i}`, text: t, done: false }));

function record(studioId: string, kind: string, summary: string, snapshot: Snapshot, suggestionId: string | null, followUps: FollowUp[] = []) {
  const row = { id: id("chg"), studioId, kind, summary, suggestionId, snapshot: JSON.stringify(snapshot), status: "active", createdAt: new Date().toISOString(), followUps: JSON.stringify(followUps) };
  db.insert(scheduleChanges).values(row).run();
  return view(row);
}

export function addClass(studioId: string, input: ClassInput, suggestionId: string | null = null) {
  const studio = studioOrThrow(studioId);
  const title = String(input.title ?? "").trim();
  if (!title || title.length > 60) throw new ScheduleError("Give the class a name (up to 60 characters)");
  const dow = int(input.dow, 0, 6, "Day");
  const hour = int(input.hour, 6, 22, "Start hour");
  const capacity = int(input.capacity, 1, 200, "Seats");
  const weeks = int(input.weeks, 1, 12, "Weeks");
  const durationMinutes = int(input.durationMinutes, 15, 480, "Length in minutes");
  const description = text(input.description, 500, "Description");
  const instructor = text(input.instructor, 60, "Instructor");
  const cashPrice = Number(input.cashPrice);
  if (!Number.isFinite(cashPrice) || cashPrice < 5 || cashPrice > 1000) throw new ScheduleError("Price must be $5 to $1,000");
  const key = slotKeyOf(studioId, title, dow, hour);
  const clash = db.select({ id: classSessions.id }).from(classSessions)
    .where(and(eq(classSessions.slotKey, key), gt(classSessions.startsAt, new Date().toISOString()))).get();
  if (clash) throw new ScheduleError(`${title} already runs ${when(dow, hour)}`);
  const sample = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).get();
  const material = input.materialCostPerSeat ?? sample?.materialCostPerSeat ?? 0;
  const rows = nextStarts(dow, hour, weeks).map((at) => ({
    id: id("cls"), studioId, title, category: studio.category, startsAt: at.toISOString(), capacity, booked: 0,
    cashPrice: Math.round(cashPrice * 100) / 100, materialCostPerSeat: material, slotKey: key, description, instructor, durationMinutes,
  }));
  db.insert(classSessions).values(rows).run();
  const end = endLabel(hour, durationMinutes);
  return record(studioId, "add",
    `Added ${title}, ${when(dow, hour)}–${end}${instructor ? ` with ${instructor}` : ""}, ${capacity} seats at $${Math.round(cashPrice)} for ${weeks} week${weeks === 1 ? "" : "s"}`,
    { inserted: rows.map((r) => r.id) }, suggestionId,
    todo([
      `Add ${title} to your website and ${studio.bookingTool}`,
      instructor ? `Confirm ${instructor} for ${when(dow, hour)}–${end}, ${weeks} week${weeks === 1 ? "" : "s"}` : "Pick who teaches it",
      !description && "Write a class description for your listings",
    ]));
}

export function moveClass(studioId: string, input: MoveInput, suggestionId: string | null = null) {
  studioOrThrow(studioId);
  const dow = int(input.dow, 0, 6, "Day");
  const hour = int(input.hour, 6, 22, "Start hour");
  const now = new Date().toISOString();
  const future = db.select().from(classSessions)
    .where(and(eq(classSessions.studioId, studioId), eq(classSessions.slotKey, String(input.slotKey)), gt(classSessions.startsAt, now))).all();
  if (!future.length) throw new ScheduleError("That class has no upcoming dates to move");
  const oldTitle = future[0].title;
  const title = text(input.title, 60, "Class name") ?? oldTitle;
  const oldInstructor = future[0].instructor;
  const instructor = input.instructor === undefined ? oldInstructor : text(input.instructor, 60, "Instructor");
  const from = nyParts(new Date(future[0].startsAt));
  if (from.dow === dow && from.hour === hour && title === oldTitle) throw new ScheduleError(`${title} already runs ${when(dow, hour)}`);
  const to = slotKeyOf(studioId, title, dow, hour);
  const taken = db.select({ id: classSessions.id }).from(classSessions).where(and(eq(classSessions.slotKey, to), gt(classSessions.startsAt, now))).get();
  if (taken) throw new ScheduleError(`${title} already runs ${when(dow, hour)}`);

  const studio = studioOrThrow(studioId);
  const ruleBefore = db.select().from(slotRules).where(and(eq(slotRules.studioId, studioId), eq(slotRules.slotKey, input.slotKey))).get() ?? null;
  db.transaction((tx) => {
    const sameTime = from.dow === dow && from.hour === hour;
    for (const s of future) tx.update(classSessions).set({ startsAt: sameTime ? s.startsAt : shifted(s.startsAt, dow, hour), slotKey: to, title, instructor }).where(eq(classSessions.id, s.id)).run();
    if (studio.offeredSlots) {
      const keys = (JSON.parse(studio.offeredSlots) as string[]).map((k) => (k === input.slotKey ? to : k));
      tx.update(studios).set({ offeredSlots: JSON.stringify(keys) }).where(eq(studios.id, studioId)).run();
    }
    if (ruleBefore) tx.update(slotRules).set({ slotKey: to }).where(and(eq(slotRules.studioId, studioId), eq(slotRules.slotKey, input.slotKey))).run();
  });
  const booked = future.reduce((a, s) => a + s.booked, 0);
  const renamed = title !== oldTitle;
  const mentions = automationsMentioning(studioId, oldTitle);
  return record(studioId, "move",
    `Moved ${oldTitle} from ${when(from.dow, from.hour)} to ${when(dow, hour)}${renamed ? `, now called ${title}` : ""}${instructor && instructor !== oldInstructor ? `, taught by ${instructor}` : ""}`,
    { before: future, rekey: { from: input.slotKey, to, offeredBefore: studio.offeredSlots, ruleBefore } }, suggestionId,
    todo([
      booked > 0 && `Tell the ${booked} guest${booked === 1 ? "" : "s"} already booked about the new time`,
      `Update ${renamed ? `the name and time` : "the time"} on your website and ${studio.bookingTool}`,
      instructor ? `Check ${instructor} can teach ${when(dow, hour)}` : "Check who teaches it at the new time",
      renamed && `Rename "${oldTitle}" anywhere you've promoted it (Instagram, emails, flyers)`,
      ...mentions.map((a) => `Update the "${a.name}" automation, which mentions ${oldTitle}`),
    ]));
}

/** Pause a weekly class for the next N weeks. Dates that already have bookings stay on the schedule. */
export function pauseClass(studioId: string, input: PauseInput, suggestionId: string | null = null) {
  studioOrThrow(studioId);
  const weeks = int(input.weeks, 1, 12, "Weeks");
  const now = new Date();
  const until = new Date(now.getTime() + weeks * 7 * DAY).toISOString();
  const future = db.select().from(classSessions)
    .where(and(eq(classSessions.studioId, studioId), eq(classSessions.slotKey, String(input.slotKey)), gt(classSessions.startsAt, now.toISOString()))).all()
    .filter((s) => s.startsAt <= until);
  if (!future.length) throw new ScheduleError("That class has no dates in that window");
  const drop = future.filter((s) => s.booked === 0);
  const kept = future.length - drop.length;
  if (!drop.length) throw new ScheduleError("Every upcoming date already has bookings, so nothing was paused");
  const ids = drop.map((s) => s.id);
  const deletedListings = db.select().from(listings).where(inArray(listings.sessionId, ids)).all();
  db.transaction((tx) => {
    if (deletedListings.length) tx.delete(listings).where(inArray(listings.sessionId, ids)).run();
    tx.delete(classSessions).where(inArray(classSessions.id, ids)).run();
  });
  const p = nyParts(new Date(future[0].startsAt));
  return record(studioId, "pause",
    `Paused ${future[0].title}, ${when(p.dow, p.hour)}: ${drop.length} date${drop.length === 1 ? "" : "s"} off${kept ? `, ${kept} with bookings kept` : ""}`,
    { deleted: drop, deletedListings }, suggestionId,
    todo([
      `Take the paused dates off your website and ${studioOrThrow(studioId).bookingTool}`,
      "Offer this class's regulars the nearest other class",
      ...automationsMentioning(studioId, future[0].title).map((a) => `Pause or update the "${a.name}" automation, which mentions ${future[0].title}`),
    ]));
}

export function undoChange(studioId: string, changeId: string) {
  const c = db.select().from(scheduleChanges).where(and(eq(scheduleChanges.id, changeId), eq(scheduleChanges.studioId, studioId))).get();
  if (!c) throw new ScheduleError("Change not found");
  if (c.status !== "active") throw new ScheduleError("Already undone");
  const snap = JSON.parse(c.snapshot) as Snapshot;
  db.transaction((tx) => {
    if (snap.inserted?.length) {
      const booked = tx.select().from(classSessions).where(inArray(classSessions.id, snap.inserted)).all().filter((s) => s.booked > 0);
      if (booked.length) throw new ScheduleError(`${booked.length} date${booked.length === 1 ? " has" : "s have"} bookings now, so this can't be undone`);
      tx.delete(listings).where(inArray(listings.sessionId, snap.inserted)).run();
      tx.delete(classSessions).where(inArray(classSessions.id, snap.inserted)).run();
    }
    for (const s of snap.before ?? []) tx.update(classSessions).set({ startsAt: s.startsAt, slotKey: s.slotKey, title: s.title, instructor: s.instructor }).where(eq(classSessions.id, s.id)).run();
    if (snap.rekey) {
      tx.update(studios).set({ offeredSlots: snap.rekey.offeredBefore }).where(eq(studios.id, studioId)).run();
      if (snap.rekey.ruleBefore) tx.update(slotRules).set({ slotKey: snap.rekey.from }).where(and(eq(slotRules.studioId, studioId), eq(slotRules.slotKey, snap.rekey.to))).run();
    }
    if (snap.deleted?.length) tx.insert(classSessions).values(snap.deleted).run();
    if (snap.deletedListings?.length) tx.insert(listings).values(snap.deletedListings).run();
    tx.update(scheduleChanges).set({ status: "undone" }).where(eq(scheduleChanges.id, changeId)).run();
  });
  return { ok: true };
}

function view(c: typeof scheduleChanges.$inferSelect) {
  return {
    id: c.id, kind: c.kind as "add" | "move" | "pause", summary: c.summary, suggestionId: c.suggestionId, status: c.status, createdAt: c.createdAt,
    followUps: c.followUps ? (JSON.parse(c.followUps) as FollowUp[]) : [],
  };
}

export function setFollowUp(studioId: string, changeId: string, followUpId: string, done: boolean) {
  const c = db.select().from(scheduleChanges).where(and(eq(scheduleChanges.id, changeId), eq(scheduleChanges.studioId, studioId))).get();
  if (!c) throw new ScheduleError("Change not found");
  const list = (c.followUps ? (JSON.parse(c.followUps) as FollowUp[]) : []).map((f) => (f.id === followUpId ? { ...f, done } : f));
  db.update(scheduleChanges).set({ followUps: JSON.stringify(list) }).where(eq(scheduleChanges.id, changeId)).run();
  return view({ ...c, followUps: JSON.stringify(list) });
}
export type ScheduleChange = ReturnType<typeof view>;

/** What the schedule editor needs: every weekly class, the studio's usual price and size, and recent changes. */
export function scheduleView(studioId: string) {
  studioOrThrow(studioId);
  const sessions = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  const now = new Date().toISOString();
  const slots = weeklySlots(sessions);
  const upcoming = new Map<string, { dates: number; booked: number; capacity: number; instructor: string | null; description: string | null; durationMinutes: number | null; nextDates: string[] }>();
  for (const s of [...sessions].sort((x, y) => x.startsAt.localeCompare(y.startsAt))) if (s.startsAt > now) {
    const e = upcoming.get(s.slotKey) ?? { dates: 0, booked: 0, capacity: s.capacity, instructor: s.instructor, description: s.description, durationMinutes: s.durationMinutes, nextDates: [] };
    e.dates++; e.booked += s.booked; e.nextDates.push(s.startsAt); upcoming.set(s.slotKey, e);
  }
  const classes = slots.filter((s) => upcoming.has(s.key)).map((s) => ({
    key: s.key, title: s.title, dow: s.dow, hour: s.hour, minute: s.minute, cashPrice: s.cashPrice, avgFillPct: s.avgFillPct, ...upcoming.get(s.key)!,
  }));
  const avgPrice = classes.length ? classes.reduce((a, c) => a + c.cashPrice, 0) / classes.length : 40;
  const avgCap = classes.length ? Math.round(classes.reduce((a, c) => a + c.capacity, 0) / classes.length) : 12;
  const changes = db.select().from(scheduleChanges).where(eq(scheduleChanges.studioId, studioId)).orderBy(desc(scheduleChanges.createdAt)).limit(20).all().map(view);
  const studio = studioOrThrow(studioId);
  const known = classes.map((c) => c.durationMinutes).filter((m): m is number => m != null);
  const defaultDuration = known.length ? known[0] : studio.category === "fitness" ? 60 : 120;
  return { classes, avgPrice: Math.round(avgPrice), avgCapacity: avgCap, defaultDuration, bookingTool: studio.bookingTool, changes };
}
