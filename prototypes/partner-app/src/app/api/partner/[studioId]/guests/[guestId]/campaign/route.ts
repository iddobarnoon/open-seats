import { hasNeighborhoodOs } from "#partner/lib/insights";
import { CampaignError, buildCampaign } from "#partner/lib/winback";

/** A personal campaign drafted for one guest from everything we know about them. Changes nothing. */
export async function POST(_req: Request, ctx: { params: Promise<{ studioId: string; guestId: string }> }) {
  const { studioId, guestId } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json({ error: "Neighborhood OS is part of the Bilt partner plan" }, { status: 403 });
  try {
    return Response.json(await buildCampaign(studioId, guestId));
  } catch (e) {
    return Response.json({ error: e instanceof CampaignError ? e.message : "Couldn't draft a campaign for this guest." }, { status: 400 });
  }
}
