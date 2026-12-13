import { acquisitionPreview } from "#partner/lib/partner";

export async function GET(_req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  return Response.json(acquisitionPreview(studioId));
}
