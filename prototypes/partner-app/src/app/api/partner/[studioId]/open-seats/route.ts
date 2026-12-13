import { ensureRecommendations } from "@/lib/engine";
import { rulesView } from "@/lib/offering";
import { RulesError, saveOfferedSlots, saveRules, type Rules } from "@/lib/pricing";

type Body = { rules?: Partial<Rules>; slots?: string[] };
const fail = (e: unknown, fallback: string) =>
  Response.json({ error: e instanceof RulesError ? e.message : fallback }, { status: 422 });

/** The studio's weekly classes, which are on Open Seats, the rules, and what they do to the next classes. */
export async function GET(_req: Request, ctx: RouteContext<"/api/partner/[studioId]/open-seats">) {
  const { studioId } = await ctx.params;
  const view = await rulesView(studioId);
  return view ? Response.json(view) : Response.json({ error: "Unknown studio" }, { status: 404 });
}

/** Preview a draft (rules and/or chosen classes) without saving. */
export async function POST(req: Request, ctx: RouteContext<"/api/partner/[studioId]/open-seats">) {
  const { studioId } = await ctx.params;
  try {
    const b = (await req.json()) as Body;
    const view = await rulesView(studioId, b.rules, new Date(), b.slots);
    return view ? Response.json(view) : Response.json({ error: "Unknown studio" }, { status: 404 });
  } catch (e) { return fail(e, "Invalid rules"); }
}

/** Save the chosen classes and rules, then redo pending recommendations so they follow them. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/partner/[studioId]/open-seats">) {
  const { studioId } = await ctx.params;
  try {
    const b = (await req.json()) as Body;
    if (b.rules) saveRules(studioId, b.rules);
    if (b.slots) saveOfferedSlots(studioId, b.slots);
    await ensureRecommendations(studioId, { regenerate: true });
    return Response.json(await rulesView(studioId));
  } catch (e) { return fail(e, "Could not save"); }
}
