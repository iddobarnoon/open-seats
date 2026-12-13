import { studioList } from "#partner/lib/partner";

export async function GET() {
  return Response.json({ studios: studioList() });
}
