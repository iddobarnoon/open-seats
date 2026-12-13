import { decideRecommendation, GuardrailError } from "@/lib/partner";

export async function POST(req: Request, ctx: RouteContext<"/api/partner/recommendations/[id]">) {
  const { id } = await ctx.params;
  const body = (await req.json()) as { action?: string; seats?: number; pointsPrice?: number };
  if (body.action !== "approve" && body.action !== "skip") {
    return Response.json({ error: "action must be approve or skip" }, { status: 400 });
  }
  try {
    const r = decideRecommendation(id, { action: body.action, seats: body.seats, pointsPrice: body.pointsPrice, via: "web" });
    return Response.json(r);
  } catch (e) {
    if (e instanceof GuardrailError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
