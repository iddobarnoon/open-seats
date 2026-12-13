import { updateAutomation, type AutomationPatch } from "@/lib/insights";

export async function PATCH(req: Request, ctx: RouteContext<"/api/partner/[studioId]/automations/[id]">) {
  const { studioId, id } = await ctx.params;
  try {
    const body = (await req.json()) as AutomationPatch;
    return Response.json(updateAutomation(studioId, id, body));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 });
  }
}
