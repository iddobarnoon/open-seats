import type { NextRequest } from "next/server";
import { ensureRecommendations } from "@/lib/engine";
import { ensureOutboundSms, headline, liveListingsFor, smsThread } from "@/lib/partner";
import { claudeEnabled } from "@/lib/claude";
import { overview } from "@/lib/insights";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/partner/[studioId]">) {
  const { studioId } = await ctx.params;
  const regenerate = req.nextUrl.searchParams.get("regenerate") === "1";
  const asked = Number(req.nextUrl.searchParams.get("days"));
  // Any window from 1 day to a year, ending today (the Home date picker sends presets or a custom start date).
  const days = Number.isFinite(asked) && asked >= 1 && asked <= 365 ? Math.round(asked) : 30;
  const h = headline(studioId);
  if (!h.studio) return Response.json({ error: "Unknown studio" }, { status: 404 });
  const recs = h.studio.isBiltPartner ? await ensureRecommendations(studioId, { regenerate }) : [];
  if (h.studio.isBiltPartner) ensureOutboundSms(studioId);
  return Response.json({
    studio: h.studio,
    expiringBiltCashUsd: h.expiringBiltCashUsd,
    recommendations: recs.map((r) => ({ ...r, payload: JSON.parse(r.payload) })),
    listings: liveListingsFor(studioId),
    sms: smsThread(studioId),
    claudeEnabled: claudeEnabled(),
    overview: h.studio.isBiltPartner ? overview(studioId, days) : null,
  });
}
