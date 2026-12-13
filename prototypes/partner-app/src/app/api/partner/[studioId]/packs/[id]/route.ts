import { deletePack, PackError, updatePack } from "@/lib/packs";

export async function PATCH(req: Request, ctx: RouteContext<"/api/partner/[studioId]/packs/[id]">) {
  const { studioId, id } = await ctx.params;
  try {
    return Response.json(updatePack(studioId, id, await req.json()));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof PackError ? 400 : 500 });
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/partner/[studioId]/packs/[id]">) {
  const { studioId, id } = await ctx.params;
  try {
    return Response.json(deletePack(studioId, id));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof PackError ? 400 : 500 });
  }
}
