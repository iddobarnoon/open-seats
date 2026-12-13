import type { NextRequest } from "next/server";
import { crm, hasNeighborhoodOs, marketing, neighborhoodOsTeaser, reports } from "@/lib/insights";
import { demand, guests } from "@/lib/neighborhood";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/partner/[studioId]/insights">) {
  const { studioId } = await ctx.params;
  const view = req.nextUrl.searchParams.get("view");
  // CRM and marketing are Neighborhood OS: Bilt's member data, for full Bilt partners only.
  if ((view === "crm" || view === "marketing" || view === "demand" || view === "guests") && !hasNeighborhoodOs(studioId)) {
    return Response.json({ error: "Neighborhood OS is part of the Bilt partner plan" }, { status: 403 });
  }
  if (view === "nos-teaser") {
    const t = neighborhoodOsTeaser(studioId);
    if (!t) return Response.json({ error: "Unknown studio" }, { status: 404 });
    // How many schedule ideas are waiting and what they're worth a week; the ideas themselves stay locked.
    const ideas = demand(studioId)?.suggestions ?? [];
    const weeklyUsd = ideas.reduce((a, s) => a + (s.impactUnit === "a week" ? s.impactUsd : 0), 0);
    return Response.json({ ...t, scheduleIdeas: { count: ideas.length, weeklyUsd } });
  }
  const data = view === "reports" ? reports(studioId) : view === "crm" ? crm(studioId) : view === "marketing" ? marketing(studioId)
    : view === "demand" ? demand(studioId) : view === "guests" ? guests(studioId) : undefined;
  if (data === undefined) return Response.json({ error: "Unknown view" }, { status: 400 });
  if (data === null) return Response.json({ error: "Unknown studio" }, { status: 404 });
  return Response.json(data);
}
