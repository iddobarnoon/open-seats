import { results } from "@/lib/partner";

export async function GET(_req: Request, ctx: RouteContext<"/api/partner/[studioId]/results">) {
  const { studioId } = await ctx.params;
  return Response.json(results(studioId));
}
