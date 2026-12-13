import { ensureRecommendations } from "#partner/lib/engine";
import { rulesView } from "#partner/lib/offering";
import { db, classSessions } from "#partner/db";
import { eq } from "drizzle-orm";
import { RulesError, savePlan, weeklySlots, type PlanDraft } from "#partner/lib/pricing";

const fail = (e: unknown, fallback: string) =>
  Response.json({ error: e instanceof RulesError ? e.message : fallback }, { status: 422 });

/** The studio's weekly classes, which are on Open Seats, the rule sets, and what they do to the next classes. */
export async function GET(_req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  const view = await rulesView(studioId);
  return view ? Response.json(view) : Response.json({ error: "Unknown studio" }, { status: 404 });
}

/** Preview a draft (rules and/or chosen classes) without saving. */
export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  try {
    const view = await rulesView(studioId, (await req.json()) as PlanDraft);
    return view ? Response.json(view) : Response.json({ error: "Unknown studio" }, { status: 404 });
  } catch (e) { return fail(e, "Invalid rules"); }
}

/** Save the chosen classes, rule sets and which set each class uses, then redo pending recommendations so they follow them. */
export async function PATCH(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  try {
    const all = db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all();
    savePlan(studioId, (await req.json()) as PlanDraft, weeklySlots(all));
    await ensureRecommendations(studioId, { regenerate: true });
    return Response.json(await rulesView(studioId));
  } catch (e) { return fail(e, "Could not save"); }
}
