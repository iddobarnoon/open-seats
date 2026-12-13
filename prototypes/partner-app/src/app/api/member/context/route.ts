import type { NextRequest } from "next/server";
import { memberContext } from "@/lib/member";

export async function GET(req: NextRequest) {
  const { ctx } = await memberContext(req.nextUrl.searchParams.get("refresh") === "1");
  return Response.json(ctx);
}
