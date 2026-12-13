import { eq } from "drizzle-orm";
import { db, checkoutDrafts } from "@/db";
import { completeDraft, draftWithBooking } from "@/lib/member";
import { getSessionStatus, CheckoutError } from "@/lib/bilt-checkout";

// Called by the success page. In staging mode the booking is written only after
// Bilt's session read says COMPLETED (webhooks need a public URL; this is the
// documented fallback). Simulated mode completes only simulated drafts.
export async function POST(req: Request) {
  const { draftId, sessionId } = (await req.json()) as { draftId?: string; sessionId?: string };
  if (!draftId) return Response.json({ error: "draftId required" }, { status: 400 });
  const d = db.select().from(checkoutDrafts).where(eq(checkoutDrafts.id, draftId)).get();
  if (!d) return Response.json({ error: "Unknown checkout" }, { status: 404 });

  if (d.status !== "completed") {
    if (d.mode === "bilt-staging") {
      if (!d.checkoutSessionId || (sessionId && sessionId !== d.checkoutSessionId)) {
        return Response.json({ error: "Session mismatch" }, { status: 409 });
      }
      try {
        const st = await getSessionStatus(d.checkoutSessionId);
        if (st.status !== "COMPLETED") return Response.json({ status: st.status, pending: true });
      } catch (e) {
        return Response.json({ error: e instanceof CheckoutError ? e.message : "Could not verify payment" }, { status: 502 });
      }
    }
    completeDraft(d.id, d.checkoutSessionId);
  }
  return Response.json(draftWithBooking(d.id));
}
