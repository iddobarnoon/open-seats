import { handleInboundSms, smsThread } from "@/lib/partner";

// Simulated SMS inbound. A String (Pipedream) or Twilio webhook would map the
// sender's phone number to a studio and call handleInboundSms the same way.
export async function POST(req: Request) {
  const { studioId, body } = (await req.json()) as { studioId?: string; body?: string };
  if (!studioId || !body?.trim()) return Response.json({ error: "studioId and body required" }, { status: 400 });
  handleInboundSms(studioId, body.slice(0, 300));
  return Response.json({ sms: smsThread(studioId) });
}
