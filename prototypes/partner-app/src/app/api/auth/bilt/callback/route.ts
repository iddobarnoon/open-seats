import type { NextRequest } from "next/server";
import { exchangeCode } from "@/lib/bilt-mcp";
import { getSessionById, takePkce } from "@/lib/session";

// Reached via the listener on :45454 (scripts/oauth-callback.mjs), which
// forwards Bilt's redirect to http://localhost:45454/callback here.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const app = process.env.APP_URL || "http://localhost:3000";
  const fail = (why: string) => Response.redirect(`${app}/member?bilt=${encodeURIComponent(why)}`, 302);
  if (sp.get("error")) return fail(sp.get("error_description") || sp.get("error")!);
  const code = sp.get("code"), state = sp.get("state");
  if (!code || !state) return fail("missing_code");
  const p = takePkce(state);
  if (!p) return fail("state_mismatch");
  const s = getSessionById(p.sessionId);
  if (!s) return fail("session_expired");
  try {
    s.tokens = await exchangeCode(code, p.verifier);
    s.balance = undefined;
  } catch (e) {
    return fail((e as Error).message.slice(0, 120));
  }
  return Response.redirect(`${app}/member?bilt=connected`, 302);
}
