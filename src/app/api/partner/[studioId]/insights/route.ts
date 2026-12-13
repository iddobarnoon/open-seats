import type { NextRequest } from "next/server";
import { crm, marketing, reports } from "@/lib/insights";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/partner/[studioId]/insights">) {
  const { studioId } = await ctx.params;
  const view = req.nextUrl.searchParams.get("view");
  const data = view === "reports" ? reports(studioId) : view === "crm" ? crm(studioId) : view === "marketing" ? marketing(studioId) : undefined;
  if (data === undefined) return Response.json({ error: "Unknown view" }, { status: 400 });
  if (data === null) return Response.json({ error: "Unknown studio" }, { status: 404 });
  return Response.json(data);
}
