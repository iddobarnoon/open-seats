import { listingPool, memberContext } from "@/lib/member";
import { planWeek } from "@/lib/claude";

export async function GET() {
  const { ctx } = await memberContext();
  const pool = listingPool();
  const plan = await planWeek(ctx.balances, pool.map(({ neighborhood: _n, cashPrice: _c, studioId: _s, lat: _la, lng: _ln, ...x }) => x));
  const byId = new Map(pool.map((l) => [l.listingId, l]));
  return Response.json({
    context: ctx,
    plan: { ...plan, picks: plan.picks.map((p) => ({ ...p, listing: byId.get(p.listingId) })) },
    pool,
  });
}
