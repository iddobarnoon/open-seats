import { listingDetail, memberContext } from "@/lib/member";

export async function GET(_req: Request, ctx: RouteContext<"/api/member/listings/[id]">) {
  const { id } = await ctx.params;
  const l = listingDetail(id);
  if (!l) return Response.json({ error: "This listing is sold out or no longer available" }, { status: 404 });
  const m = await memberContext();
  return Response.json({ listing: l, context: m.ctx });
}
