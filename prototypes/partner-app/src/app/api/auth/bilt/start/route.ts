import { redirect } from "next/navigation";
import { authorizeUrl, newPkce } from "@/lib/bilt-mcp";
import { getSession, putPkce } from "@/lib/session";

export async function GET() {
  const s = (await getSession())!;
  const { verifier, challenge, state } = newPkce();
  putPkce(state, { verifier, sessionId: s.id, createdAt: Date.now() });
  redirect(await authorizeUrl(state, challenge));
}
