import { hasNeighborhoodOs } from "#partner/lib/insights";
import { FlowError, deleteAutomation, patchAutomation, type FlowPatch } from "#partner/lib/flows";

const LOCKED = { error: "Neighborhood OS is part of the Bilt partner plan" };

/** Change status, name, trigger (triggerKey + triggerParams), steps, or the first step's waitHours / message / offerPoints. */
export async function PATCH(req: Request, ctx: { params: Promise<{ studioId: string; id: string }> }) {
  const { studioId, id } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json(LOCKED, { status: 403 });
  try {
    const body = (await req.json()) as FlowPatch;
    return Response.json(patchAutomation(studioId, id, body));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof FlowError && e.message === "Automation not found" ? 404 : 400 });
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ studioId: string; id: string }> }) {
  const { studioId, id } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json(LOCKED, { status: 403 });
  try {
    return Response.json(deleteAutomation(studioId, id));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 404 });
  }
}
