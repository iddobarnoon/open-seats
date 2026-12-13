import { hasNeighborhoodOs } from "@/lib/insights";
import { FlowError, createAutomation } from "@/lib/flows";

const LOCKED = { error: "Neighborhood OS is part of the Bilt partner plan" };

/** Create an automation: { name, triggerKey, triggerParams, steps, status? }. It starts running unless status is "paused". */
export async function POST(req: Request, ctx: RouteContext<"/api/partner/[studioId]/automations">) {
  const { studioId } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json(LOCKED, { status: 403 });
  try {
    return Response.json(createAutomation(studioId, await req.json()), { status: 201 });
  } catch (e) {
    return Response.json({ error: e instanceof FlowError ? e.message : "Couldn't create that automation" }, { status: 400 });
  }
}
