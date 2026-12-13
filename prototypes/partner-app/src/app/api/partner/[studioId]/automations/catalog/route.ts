import { hasNeighborhoodOs } from "@/lib/insights";
import { catalog } from "@/lib/flows";
import { stringEnabled } from "@/lib/string-web";

/** Triggers (grouped by source in the UI) and starter templates for this studio. */
export async function GET(_req: Request, ctx: RouteContext<"/api/partner/[studioId]/automations/catalog">) {
  const { studioId } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json({ error: "Neighborhood OS is part of the Bilt partner plan" }, { status: 403 });
  return Response.json({ ...catalog(studioId), stringLive: stringEnabled() });
}
