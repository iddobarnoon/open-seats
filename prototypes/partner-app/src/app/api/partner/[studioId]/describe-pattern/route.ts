import { eq } from "drizzle-orm";
import { db, classSessions, studios } from "#partner/db";
import { DescribeError, describePattern } from "#partner/lib/patterns";
import { RulesError, planOf, validatePlan, weeklySlots, type PlanDraft } from "#partner/lib/pricing";

type Body = { text?: string; draft?: PlanDraft };

/** The owner describes a pattern in plain words; returns a proposed rule set (or a question). Changes nothing. */
export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) return Response.json({ error: "Unknown studio" }, { status: 404 });
  try {
    const b = (await req.json()) as Body;
    const week = weeklySlots(db.select().from(classSessions).where(eq(classSessions.studioId, studioId)).all());
    const saved = planOf(studio, week);
    const plan = b.draft ? validatePlan(b.draft, saved, week) : saved;
    return Response.json(await describePattern(String(b.text ?? ""), week, plan));
  } catch (e) {
    const msg = e instanceof DescribeError || e instanceof RulesError ? e.message : "Couldn't read that. Try naming a day or time.";
    return Response.json({ error: msg }, { status: 422 });
  }
}
