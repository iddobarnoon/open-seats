import { hasNeighborhoodOs } from "#partner/lib/insights";
import { catalog } from "#partner/lib/flows";
import { stringEnabled } from "#partner/lib/string-web";

/** Triggers (grouped by source in the UI) and starter templates for this studio. */
export async function GET(_req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json({ error: "Neighborhood OS is part of the Bilt partner plan" }, { status: 403 });
  return Response.json({ ...catalog(studioId), stringLive: stringEnabled() });
}
