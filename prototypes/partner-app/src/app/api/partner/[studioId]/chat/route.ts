import { partnerChat, type ChatMsg } from "#partner/lib/partner-agent";

export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  const { messages } = (await req.json()) as { messages?: ChatMsg[] };
  const clean = (messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
    .map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }))
    .slice(-20);
  if (!clean.length || clean[clean.length - 1].role !== "user") return Response.json({ error: "Ask something" }, { status: 400 });
  const out = await partnerChat(studioId, clean);
  if (!out) return Response.json({ error: "Unknown studio" }, { status: 404 });
  return Response.json(out);
}
