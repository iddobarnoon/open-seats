import { acquisitionPreview } from "@/lib/partner";

export async function GET(_req: Request, ctx: RouteContext<"/api/partner/[studioId]/preview">) {
  const { studioId } = await ctx.params;
  return Response.json(acquisitionPreview(studioId));
}
