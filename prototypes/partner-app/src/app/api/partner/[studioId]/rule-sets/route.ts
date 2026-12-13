import { eq } from "drizzle-orm";
import { db, classSessions } from "#partner/db";
import { ensureRecommendations } from "#partner/lib/engine";
import { RulesError, addRuleSet, weeklySlots, type SetRules } from "#partner/lib/pricing";

type Body = { name?: string; keys?: string[]; rules?: Partial<SetRules> };

/** Add (or update by name) one rule set and move classes into it, then reprice pending recommendations. */
export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  try {
    const b = (await req.json()) as Body;
    const week = weeklySlots(db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all());
    const plan = addRuleSet(studioId, { name: b.name, keys: b.keys, rules: b.rules ?? {} }, week);
    await ensureRecommendations(studioId, { regenerate: true });
    return Response.json({ sets: plan.sets });
  } catch (e) {
    return Response.json({ error: e instanceof RulesError ? e.message : "Could not save the rule set" }, { status: 422 });
  }
}
