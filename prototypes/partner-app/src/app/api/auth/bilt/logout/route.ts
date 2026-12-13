import { getSession } from "@/lib/session";

export async function POST() {
  const s = await getSession(false);
  if (s) { s.tokens = undefined; s.balance = undefined; s.tools = undefined; s.memberKey = undefined; }
  return Response.json({ ok: true });
}
