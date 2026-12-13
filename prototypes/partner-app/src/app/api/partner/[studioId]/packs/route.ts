import { createPack, PackError, type PackInput } from "#partner/lib/packs";

export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  try {
    return Response.json(createPack(studioId, (await req.json()) as PackInput));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof PackError ? 400 : 500 });
  }
}
