import { draftWithBooking } from "@/lib/member";

export async function GET(_req: Request, ctx: RouteContext<"/api/checkout/draft/[id]">) {
  const { id } = await ctx.params;
  const d = draftWithBooking(id);
  if (!d) return Response.json({ error: "Unknown checkout" }, { status: 404 });
  return Response.json(d);
}
