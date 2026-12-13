import { hasNeighborhoodOs } from "#partner/lib/insights";
import { FlowError, preview } from "#partner/lib/flows";

/** { triggerKey, triggerParams, steps? } → estimated reach, projected bookings and revenue, and String matches. Changes nothing. */
export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json({ error: "Neighborhood OS is part of the Bilt partner plan" }, { status: 403 });
  try {
    return Response.json(await preview(studioId, await req.json()));
  } catch (e) {
    return Response.json({ error: e instanceof FlowError ? e.message : "Couldn't preview that" }, { status: 400 });
  }
}
