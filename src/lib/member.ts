import "server-only";
import { and, eq, gt } from "drizzle-orm";
import crypto from "node:crypto";
import { db, listings, classSessions, studios, bookings, visitHistory, checkoutDrafts } from "@/db";
import { getSession, memberRef, type MemberSession } from "./session";
import { readBalances } from "./bilt-mcp";
import { miles } from "./engine";
import { pointsToUsd, whenLabel } from "./time";
import type { Balances, ListingForAgent } from "./claude";

// Member location is not exposed by the Bilt MCP: simulated home near Tompkins Square.
export const SIMULATED_HOME = { label: "E 7th St & Avenue B", lat: 40.7243, lng: -73.979 };

// Fallback balances when the member hasn't connected Bilt (or a field isn't exposed).
const SIMULATED_BALANCE = { points: 14000, biltCashUsd: 60, unusedCreditsUsd: 16, statusTier: "Blue" };

export type FieldSource = "bilt-mcp" | "simulated";
export type MemberContext = {
  connected: boolean;
  mcpError: string | null;
  balances: Balances & { statusTier: string | null };
  sources: Record<"points" | "biltCashUsd" | "unusedCreditsUsd" | "statusTier" | "location", FieldSource>;
  toolsUsed: string[];
  readAt: number | null;
  home: typeof SIMULATED_HOME;
};

export async function memberContext(force = false): Promise<{ ctx: MemberContext; session: MemberSession }> {
  const s = (await getSession())!;
  let snap = null;
  let err: string | null = null;
  if (s.tokens) {
    try {
      snap = await readBalances(s, force);
    } catch (e) {
      const msg = (e as Error).message;
      err = msg === "NOT_CONNECTED" ? null : msg === "RATE_LIMITED_LOCAL" ? "Paused Bilt reads for a minute (rate limit)" : msg.slice(0, 200);
      snap = s.balance ?? null; // last good read
      s.mcpError = err ?? undefined;
    }
  }
  const pick = <K extends keyof typeof SIMULATED_BALANCE>(k: K) => {
    const v = snap?.[k];
    return v == null ? { v: SIMULATED_BALANCE[k], src: "simulated" as const } : { v, src: "bilt-mcp" as const };
  };
  const p = pick("points"), c = pick("biltCashUsd"), u = pick("unusedCreditsUsd"), st = pick("statusTier");
  return {
    session: s,
    ctx: {
      connected: Boolean(s.tokens),
      mcpError: err,
      balances: { points: Number(p.v), biltCashUsd: Number(c.v), unusedCreditsUsd: Number(u.v), statusTier: st.v as string | null },
      sources: { points: p.src, biltCashUsd: c.src, unusedCreditsUsd: u.src, statusTier: st.src, location: "simulated" },
      toolsUsed: snap?.toolsUsed ?? [],
      readAt: snap?.readAt ?? null,
      home: SIMULATED_HOME,
    },
  };
}

/** Live listings a member can book now, nearest first. */
export function listingPool(): (ListingForAgent & { neighborhood: string; cashPrice: number; studioId: string; lat: number; lng: number })[] {
  const now = new Date().toISOString();
  const rows = db.select({ l: listings, s: classSessions, st: studios })
    .from(listings)
    .innerJoin(classSessions, eq(listings.sessionId, classSessions.id))
    .innerJoin(studios, eq(classSessions.studioId, studios.id))
    .where(and(eq(listings.status, "live"), gt(listings.seats, 0), gt(listings.lockedUntil, now), gt(classSessions.startsAt, now)))
    .all();
  return rows.map(({ l, s, st }) => ({
    listingId: l.id, studio: st.name, studioId: st.id, category: s.category, title: s.title,
    when: whenLabel(s.startsAt), startsAt: s.startsAt,
    distanceMi: Math.round(miles(SIMULATED_HOME, st) * 10) / 10,
    pointsPrice: l.pointsPrice, priceUsd: pointsToUsd(l.pointsPrice), seatsLeft: l.seats,
    neighborhood: st.neighborhood, cashPrice: s.cashPrice, lat: st.lat, lng: st.lng,
  })).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function listingDetail(listingId: string) {
  return listingPool().find((l) => l.listingId === listingId) ?? null;
}

export type Split = { points: number; biltCashUsd: number; cardUsd: number };

/** Validate a payment split against the locked price and the member's balances. */
export function validateSplit(priceUsd: number, split: Split, b: Balances): string | null {
  if ([split.points, split.biltCashUsd, split.cardUsd].some((x) => !Number.isFinite(x) || x < 0)) return "Invalid amounts";
  if (split.points % 100 !== 0) return "Points go in steps of 100";
  if (split.points > b.points) return "Not enough points";
  if (split.biltCashUsd > b.biltCashUsd + 1e-9) return "Not enough Bilt Cash";
  const total = pointsToUsd(split.points) + split.biltCashUsd + split.cardUsd;
  if (Math.abs(total - priceUsd) > 0.01) return `Split must add up to the locked price ($${priceUsd.toFixed(2)})`;
  return null;
}

/** Writes the Booking once checkout succeeds. Idempotent per draft. */
export function completeDraft(draftId: string, checkoutSessionId: string | null) {
  const d = db.select().from(checkoutDrafts).where(eq(checkoutDrafts.id, draftId)).get();
  if (!d) throw new Error("Unknown checkout");
  if (d.status === "completed" && d.bookingId) return db.select().from(bookings).where(eq(bookings.id, d.bookingId)).get()!;

  const l = db.select().from(listings).where(eq(listings.id, d.listingId)).get()!;
  const s = db.select().from(classSessions).where(eq(classSessions.id, l.sessionId)).get()!;
  const seen = db.select().from(visitHistory).where(and(eq(visitHistory.studioId, s.studioId), eq(visitHistory.memberRef, d.memberRef))).get()
    || db.select().from(bookings).where(and(eq(bookings.studioId, s.studioId), eq(bookings.memberRef, d.memberRef))).get();
  const paidWith = d.pointsUsed * 0.0125 >= Math.max(d.biltCashUsed, d.cardUsd) ? "points" : d.biltCashUsed >= d.cardUsd ? "biltCash" : "card";
  const bookingId = `bk_${crypto.randomBytes(5).toString("hex")}`;
  const createdAt = new Date().toISOString();

  db.transaction((tx) => {
    tx.insert(bookings).values({
      id: bookingId, listingId: l.id, studioId: s.studioId, memberRef: d.memberRef, pricePaid: d.priceUsd, paidWith,
      pointsUsed: d.pointsUsed, biltCashUsed: d.biltCashUsed, cardUsd: d.cardUsd, isNewCustomer: !seen,
      checkoutSessionId, checkoutMode: d.mode, createdAt,
    }).run();
    const left = Math.max(0, l.seats - 1);
    tx.update(listings).set({ seats: left, status: left === 0 ? "sold-out" : "live" }).where(eq(listings.id, l.id)).run();
    tx.update(classSessions).set({ booked: Math.min(s.capacity, s.booked + 1) }).where(eq(classSessions.id, s.id)).run();
    tx.update(checkoutDrafts).set({ status: "completed", bookingId, checkoutSessionId }).where(eq(checkoutDrafts.id, d.id)).run();
  });
  return db.select().from(bookings).where(eq(bookings.id, bookingId)).get()!;
}

export function draftWithBooking(draftId: string) {
  const d = db.select().from(checkoutDrafts).where(eq(checkoutDrafts.id, draftId)).get();
  if (!d) return null;
  const l = db.select().from(listings).where(eq(listings.id, d.listingId)).get()!;
  const s = db.select().from(classSessions).where(eq(classSessions.id, l.sessionId)).get()!;
  const st = db.select().from(studios).where(eq(studios.id, s.studioId)).get()!;
  const b = d.bookingId ? db.select().from(bookings).where(eq(bookings.id, d.bookingId)).get() : null;
  return { draft: d, listing: l, session: s, studio: { id: st.id, name: st.name, neighborhood: st.neighborhood }, booking: b ?? null, when: whenLabel(s.startsAt) };
}

export { memberRef };
