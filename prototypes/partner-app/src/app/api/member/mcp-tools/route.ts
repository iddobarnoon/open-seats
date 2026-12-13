import { getSession } from "@/lib/session";
import { listTools } from "@/lib/bilt-mcp";

// Lists the tools the Bilt MCP exposes to this member, marking which ones
// Open Seats is allowed to call (read-only).
export async function GET() {
  const s = (await getSession())!;
  if (!s.tokens) return Response.json({ connected: false, tools: [] });
  try {
    return Response.json({ connected: true, tools: await listTools(s) });
  } catch (e) {
    return Response.json({ connected: true, tools: [], error: (e as Error).message.slice(0, 200) }, { status: 502 });
  }
}
