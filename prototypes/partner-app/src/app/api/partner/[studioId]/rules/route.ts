import { ensureRecommendations } from "@/lib/engine";
import { rulesView } from "@/lib/offering";
import { RulesError, saveRules, type Rules } from "@/lib/pricing";

export async function GET(_req: Request, ctx: RouteContext<"/api/partner/[studioId]/rules">) {
  const { studioId } = await ctx.params;
  const view = await rulesView(studioId);
  return view ? Response.json(view) : Response.json({ error: "Unknown studio" }, { status: 404 });
}

/** Preview draft rules without saving. */
export async function POST(req: Request, ctx: RouteContext<"/api/partner/[studioId]/rules">) {
  const { studioId } = await ctx.params;
  try {
    const view = await rulesView(studioId, { rules: (await req.json()) as Partial<Rules> });
    return view ? Response.json(view) : Response.json({ error: "Unknown studio" }, { status: 404 });
  } catch (e) {
    return Response.json({ error: e instanceof RulesError ? e.message : "Invalid rules" }, { status: 422 });
  }
}

/** Save rules, then redo pending recommendations so they follow the new rules. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/partner/[studioId]/rules">) {
  const { studioId } = await ctx.params;
  try {
    saveRules(studioId, (await req.json()) as Partial<Rules>);
    await ensureRecommendations(studioId, { regenerate: true });
    return Response.json(await rulesView(studioId));
  } catch (e) {
    return Response.json({ error: e instanceof RulesError ? e.message : "Could not save" }, { status: 422 });
  }
}
