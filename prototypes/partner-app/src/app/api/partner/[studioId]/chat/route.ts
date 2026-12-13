import { z } from "zod/v4";
import { partnerChat } from "#partner/lib/partner-agent";

const request = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1) })).min(1),
});

export async function POST(req: Request, ctx: { params: Promise<{ studioId: string }> }) {
  const { studioId } = await ctx.params;
  const body = request.safeParse(await req.json().catch(() => null));
  if (!body.success || body.data.messages.at(-1)?.role !== "user") {
    return Response.json({ error: "Ask something" }, { status: 400 });
  }
  const clean = body.data.messages.slice(-20).map(m => ({ role: m.role, text: m.text.slice(0, 2000) }));
  const out = await partnerChat(studioId, clean);
  if (!out) return Response.json({ error: "Unknown studio" }, { status: 404 });
  return Response.json(out);
}
