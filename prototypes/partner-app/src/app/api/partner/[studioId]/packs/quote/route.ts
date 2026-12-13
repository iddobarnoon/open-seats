import { quotePack, type Audience } from "#partner/lib/packs";

/** Projected buyers and revenue for a pack being drafted. */
export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  const b = (await req.json()) as { classCount?: number; priceUsd?: number; slotKeys?: string[] | null; audience?: Audience };
  const classCount = Math.max(1, Math.round(Number(b.classCount) || 1));
  const priceUsd = Math.max(0, Number(b.priceUsd) || 0);
  const audience: Audience = b.audience && ["occasional", "new", "lapsed", "everyone"].includes(b.audience) ? b.audience : "occasional";
  return Response.json(quotePack(studioId, { classCount, priceUsd, slotKeys: Array.isArray(b.slotKeys) ? b.slotKeys : null, audience }));
}
