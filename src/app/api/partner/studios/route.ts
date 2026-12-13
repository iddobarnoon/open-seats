import { studioList } from "@/lib/partner";

export async function GET() {
  return Response.json({ studios: studioList() });
}
