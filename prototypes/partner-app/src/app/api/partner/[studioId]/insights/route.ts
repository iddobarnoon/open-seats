import type { NextRequest } from "next/server";
import { crm, hasNeighborhoodOs, marketing, neighborhoodOsTeaser, reports } from "@/lib/insights";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/partner/[studioId]/insights">) {
  const { studioId } = await ctx.params;
  const view = req.nextUrl.searchParams.get("view");
  // CRM and marketing are Neighborhood OS: Bilt's member data, for full Bilt partners only.
  if ((view === "crm" || view === "marketing") && !hasNeighborhoodOs(studioId)) {
    return Response.json({ error: "Neighborhood OS is part of the Bilt partner plan" }, { status: 403 });
  }
  if (view === "nos-teaser") {
    const t = neighborhoodOsTeaser(studioId);
    return t ? Response.json(t) : Response.json({ error: "Unknown studio" }, { status: 404 });
  }
  const data = view === "reports" ? reports(studioId) : view === "crm" ? crm(studioId) : view === "marketing" ? marketing(studioId) : undefined;
  if (data === undefined) return Response.json({ error: "Unknown view" }, { status: 400 });
  if (data === null) return Response.json({ error: "Unknown studio" }, { status: 404 });
  return Response.json(data);
}
