import { listingPool, memberContext } from "@/lib/member";
import { answerChat, parseQuery } from "@/lib/claude";
import { DAY_NAMES, nyParts } from "@/lib/time";

const CREATIVE = ["pottery", "tufting", "printmaking", "cooking"];

export async function POST(req: Request) {
  const { q } = (await req.json()) as { q?: string };
  if (!q?.trim()) return Response.json({ error: "Ask something" }, { status: 400 });
  const { ctx } = await memberContext();
  const { query, by } = await parseQuery(q.slice(0, 500), DAY_NAMES[nyParts(new Date()).dow]);

  // Filtering happens in code; Claude only reads the result.
  const pool = listingPool().filter((l) => {
    const cats = query.categories.flatMap((c) => (c === "creative" ? CREATIVE : [c]));
    if (cats.length && !cats.includes(l.category)) return false;
    const p = nyParts(new Date(l.startsAt));
    if (query.dayOfWeek != null && p.dow !== query.dayOfWeek) return false;
    if (query.maxPoints != null && l.pointsPrice > query.maxPoints) return false;
    if (query.timeOfDay === "morning" && p.hour >= 12) return false;
    if (query.timeOfDay === "afternoon" && (p.hour < 12 || p.hour >= 17)) return false;
    if (query.timeOfDay === "evening" && p.hour < 17) return false;
    return true;
  });
  const a = await answerChat(q, ctx.balances, pool.map(({ neighborhood: _n, cashPrice: _c, studioId: _s, lat: _la, lng: _ln, ...x }) => x));
  const byId = new Map(pool.map((l) => [l.listingId, l]));
  return Response.json({ reply: a.reply, listings: a.listingIds.map((id) => byId.get(id)).filter(Boolean), filters: query, by: a.by === "claude" || by === "claude" ? "claude" : "rules" });
}
