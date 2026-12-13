import { hasNeighborhoodOs } from "@/lib/insights";
import { FlowError, draft } from "@/lib/flows";

/** { text } → a draft flow { name, triggerKey, triggerParams, steps } written by Claude, or the closest template without a key. Changes nothing. */
export async function POST(req: Request, ctx: RouteContext<"/api/partner/[studioId]/automations/draft">) {
  const { studioId } = await ctx.params;
  if (!hasNeighborhoodOs(studioId)) return Response.json({ error: "Neighborhood OS is part of the Bilt partner plan" }, { status: 403 });
  try {
    const b = (await req.json()) as { text?: unknown };
    return Response.json(await draft(studioId, String(b.text ?? "")));
  } catch (e) {
    return Response.json({ error: e instanceof FlowError ? e.message : "Couldn't draft that. Try naming what should happen and who hears about it." }, { status: 400 });
  }
}
