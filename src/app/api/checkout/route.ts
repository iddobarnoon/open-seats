import crypto from "node:crypto";
import { db, checkoutDrafts } from "@/db";
import { eq } from "drizzle-orm";
import { listingDetail, memberContext, memberRef, validateSplit, type Split } from "@/lib/member";
import { checkoutConfigured, createHostedSession, CheckoutError } from "@/lib/bilt-checkout";
import { pointsToUsd } from "@/lib/time";

// Creates the Bilt Checkout (staging) session for one class seat, server-side.
// Returns only the URL the browser needs; credentials stay here.
export async function POST(req: Request) {
  const { listingId, split } = (await req.json()) as { listingId?: string; split?: Split };
  if (!listingId || !split) return Response.json({ error: "listingId and split required" }, { status: 400 });
  const l = listingDetail(listingId);
  if (!l) return Response.json({ error: "This listing is sold out or no longer available" }, { status: 409 });
  const { ctx, session } = await memberContext();
  const price = pointsToUsd(l.pointsPrice);
  const bad = validateSplit(price, split, ctx.balances);
  if (bad) return Response.json({ error: bad }, { status: 422 });

  const ref = memberRef(session);
  const draftId = `chk_${crypto.randomBytes(6).toString("hex")}`;
  const mode = checkoutConfigured() ? "bilt-staging" : "simulated";
  db.insert(checkoutDrafts).values({
    id: draftId, listingId, memberRef: ref, priceUsd: price, pointsUsed: split.points, biltCashUsed: split.biltCashUsd,
    cardUsd: split.cardUsd, checkoutSessionId: null, mode, status: "open", bookingId: null, createdAt: new Date().toISOString(),
  }).run();

  if (mode === "simulated") {
    return Response.json({ mode, draftId, checkoutUrl: `/member/booking/simulated?draft=${draftId}` });
  }

  const app = process.env.APP_URL || "http://localhost:3000";
  const when = new Date(l.startsAt).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  try {
    const s = await createHostedSession({
      customerRef: `os_${ref}`,
      orderId: draftId,
      items: [{ sku: `seat_${listingId}`, title: `${l.title} · ${l.studio} · ${when}`, unitPriceCents: Math.round(price * 100), quantity: 1 }],
      successUrl: `${app}/member/booking/complete?draft=${draftId}`,
      cancelUrl: `${app}/member/booking/${listingId}?cancelled=1`,
      metadata: {
        listingId, lockedPointsPrice: String(l.pointsPrice), requestedPoints: String(split.points),
        requestedBiltCashUsd: split.biltCashUsd.toFixed(2), requestedCardUsd: split.cardUsd.toFixed(2),
      },
    });
    db.update(checkoutDrafts).set({ checkoutSessionId: s.sessionId }).where(eq(checkoutDrafts.id, draftId)).run();
    return Response.json({ mode, draftId, checkoutUrl: s.checkoutUrl });
  } catch (e) {
    db.update(checkoutDrafts).set({ status: "failed" }).where(eq(checkoutDrafts.id, draftId)).run();
    const ce = e instanceof CheckoutError ? e : null;
    console.warn(`[checkout] create failed: ${ce?.code ?? "UNKNOWN"}${ce?.requestId ? ` request ${ce.requestId}` : ""}`);
    return Response.json({ error: `Bilt Checkout: ${ce?.message ?? "request failed"}`, code: ce?.code }, { status: 502 });
  }
}
