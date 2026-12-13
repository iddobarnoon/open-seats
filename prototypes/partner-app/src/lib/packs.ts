// Class packs: N classes for one price, valid for a number of days. Always sold to Bilt members in the Bilt app
// (points, Bilt Cash or card). Sales are simulated until Bilt Checkout supports
// packs (one line item, many redemptions) and the booking tool is connected.
import "server-only";
import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, classPacks, classSessions, studios, visitHistory } from "@/db/schema";
import { POINT_VALUE_USD } from "./time";

export class PackError extends Error {}

const DAY = 86400000;
export const AUDIENCES = {
  occasional: "Guests who came 2 to 4 times",
  new: "First-time guests",
  lapsed: "Guests who haven't been back in 45 days",
  everyone: "Everyone, including Bilt members nearby",
} as const;
export type Audience = keyof typeof AUDIENCES;
export type PackInput = {
  name: string; classCount: number; priceUsd: number; validDays: number; slotKeys: string[] | null;
  audience: Audience; suggestionId?: string | null;
};

/** How many guests are in each audience, from the studio's visit history and Open Seats bookings. */
export function audienceSizes(studioId: string) {
  const now = Date.now();
  const visits = new Map<string, number[]>();
  const add = (ref: string, at: string) => visits.set(ref, [...(visits.get(ref) ?? []), new Date(at).getTime()]);
  for (const v of db.select().from(visitHistory).where(eq(visitHistory.studioId, studioId)).all()) add(v.memberRef, v.visitedAt);
  for (const b of db.select().from(bookings).where(eq(bookings.studioId, studioId)).all()) add(b.memberRef, b.createdAt);
  let occasional = 0, fresh = 0, lapsed = 0;
  for (const at of visits.values()) {
    const recent = at.filter((t) => t >= now - 60 * DAY).length;
    const last = Math.max(...at);
    if (recent >= 2 && recent <= 4) occasional++;
    if (at.length === 1 && last >= now - 30 * DAY) fresh++;
    if (last < now - 45 * DAY) lapsed++;
  }
  return { occasional, new: fresh, lapsed, everyone: visits.size };
}

/** Share of an audience likely to buy, by how deep the discount is. 15% off ≈ 1 in 4 occasional guests. */
function buyRate(audience: Audience, discount: number) {
  const base = { occasional: 0.25, new: 0.12, lapsed: 0.08, everyone: 0.06 }[audience];
  return Math.max(0.02, Math.min(0.6, base * (0.5 + discount / 0.15 * 0.5)));
}

function dropIn(studioId: string, slotKeys: string[] | null) {
  const rows = db.select({ k: classSessions.slotKey, p: classSessions.cashPrice }).from(classSessions).where(eq(classSessions.studioId, studioId)).all();
  const pick = slotKeys?.length ? rows.filter((r) => slotKeys.includes(r.k)) : rows;
  return pick.length ? pick.reduce((a, r) => a + r.p, 0) / pick.length : 40;
}

/** Projected buyers and revenue for a pack, before it's saved. */
export function quotePack(studioId: string, p: Pick<PackInput, "classCount" | "priceUsd" | "slotKeys" | "audience">) {
  const perClass = dropIn(studioId, p.slotKeys);
  const full = perClass * p.classCount;
  const discount = full > 0 ? Math.max(0, 1 - p.priceUsd / full) : 0;
  const size = audienceSizes(studioId)[p.audience];
  const buyers = Math.round(size * buyRate(p.audience, discount));
  return {
    dropInUsd: Math.round(perClass), fullUsd: Math.round(full), discountPct: Math.round(discount * 100),
    perClassUsd: Math.round((p.priceUsd / Math.max(1, p.classCount)) * 100) / 100,
    pointsPrice: Math.round(p.priceUsd / POINT_VALUE_USD), audienceSize: size, buyers, revenueUsd: Math.round(buyers * p.priceUsd),
  };
}

function validate(studioId: string, input: PackInput) {
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 60) throw new PackError("Give the pack a name (up to 60 characters)");
  const classCount = Number(input.classCount);
  if (!Number.isInteger(classCount) || classCount < 2 || classCount > 50) throw new PackError("A pack holds 2 to 50 classes");
  const priceUsd = Math.round(Number(input.priceUsd) * 100) / 100;
  if (!Number.isFinite(priceUsd) || priceUsd < 10 || priceUsd > 5000) throw new PackError("Price must be $10 to $5,000");
  const validDays = Number(input.validDays);
  if (!Number.isInteger(validDays) || validDays < 7 || validDays > 365) throw new PackError("Valid for 7 to 365 days");
  if (!(input.audience in AUDIENCES)) throw new PackError("Pick who it's for");
  const sellIn = ["bilt"]; // Packs are always sold in the Bilt app.
  let slotKeys: string[] | null = null;
  if (Array.isArray(input.slotKeys) && input.slotKeys.length) {
    const mine = new Set(db.select({ k: classSessions.slotKey }).from(classSessions).where(eq(classSessions.studioId, studioId)).all().map((r) => r.k));
    slotKeys = [...new Set(input.slotKeys.map(String))].filter((k) => mine.has(k));
    if (!slotKeys.length) throw new PackError("Pick classes from your schedule");
  }
  const q = quotePack(studioId, { classCount, priceUsd, slotKeys, audience: input.audience });
  if (priceUsd >= q.fullUsd) throw new PackError(`${classCount} drop-ins cost $${q.fullUsd}, so price the pack below that`);
  return { name, classCount, priceUsd, validDays, slotKeys, audience: input.audience, sellIn, pointsPrice: q.pointsPrice };
}

export function createPack(studioId: string, input: PackInput) {
  if (!db.select().from(studios).where(eq(studios.id, studioId)).get()) throw new PackError("Unknown studio");
  const v = validate(studioId, input);
  const row = {
    id: `pack_${crypto.randomBytes(5).toString("hex")}`, studioId, ...v, slotKeys: v.slotKeys ? JSON.stringify(v.slotKeys) : null,
    sellIn: JSON.stringify(v.sellIn), status: "live", sold: 0, suggestionId: input.suggestionId ?? null, createdAt: new Date().toISOString(),
  };
  db.insert(classPacks).values(row).run();
  return packView(row);
}

export function updatePack(studioId: string, id: string, patch: Partial<PackInput> & { status?: "live" | "paused" }) {
  const p = db.select().from(classPacks).where(and(eq(classPacks.id, id), eq(classPacks.studioId, studioId))).get();
  if (!p) throw new PackError("Pack not found");
  const cur = packView(p);
  const set: Partial<typeof p> = {};
  if (patch.status === "live" || patch.status === "paused") set.status = patch.status;
  const edits = { ...patch }; delete edits.status;
  if (Object.keys(edits).length) {
    const v = validate(studioId, { ...cur, ...edits } as PackInput);
    Object.assign(set, { ...v, slotKeys: v.slotKeys ? JSON.stringify(v.slotKeys) : null, sellIn: JSON.stringify(v.sellIn) });
  }
  if (Object.keys(set).length) db.update(classPacks).set(set).where(eq(classPacks.id, id)).run();
  return packView(db.select().from(classPacks).where(eq(classPacks.id, id)).get()!);
}

export function deletePack(studioId: string, id: string) {
  const p = db.select().from(classPacks).where(and(eq(classPacks.id, id), eq(classPacks.studioId, studioId))).get();
  if (!p) throw new PackError("Pack not found");
  if (p.sold > 0) throw new PackError("People have bought this pack, so pause it instead");
  db.delete(classPacks).where(eq(classPacks.id, id)).run();
  return { ok: true };
}

function packView(p: typeof classPacks.$inferSelect) {
  return {
    id: p.id, name: p.name, classCount: p.classCount, priceUsd: p.priceUsd, pointsPrice: p.pointsPrice, validDays: p.validDays,
    slotKeys: p.slotKeys ? (JSON.parse(p.slotKeys) as string[]) : null, audience: p.audience as Audience,
    sellIn: JSON.parse(p.sellIn) as ("bilt" | "booking")[], status: p.status as "live" | "paused", sold: p.sold,
    suggestionId: p.suggestionId, createdAt: p.createdAt,
  };
}
export type ClassPack = ReturnType<typeof packView> & { quote: ReturnType<typeof quotePack> };

export function listPacks(studioId: string): ClassPack[] {
  return db.select().from(classPacks).where(eq(classPacks.studioId, studioId)).orderBy(desc(classPacks.createdAt)).all()
    .map((p) => { const v = packView(p); return { ...v, quote: quotePack(studioId, v) }; });
}
