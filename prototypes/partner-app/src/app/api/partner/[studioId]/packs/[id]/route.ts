import { deletePack, PackError, updatePack } from "#partner/lib/packs";

export async function PATCH(req: Request, ctx: { params: Promise<{ studioId: string; id: string }> }) {
  const { studioId, id } = await ctx.params;
  try {
    return Response.json(updatePack(studioId, id, await req.json()));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof PackError ? 400 : 500 });
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ studioId: string; id: string }> }) {
  const { studioId, id } = await ctx.params;
  try {
    return Response.json(deletePack(studioId, id));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof PackError ? 400 : 500 });
  }
}
