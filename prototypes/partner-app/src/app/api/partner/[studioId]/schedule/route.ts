import { addClass, moveClass, pauseClass, scheduleView, ScheduleError } from "@/lib/schedule";
import { AUDIENCES, audienceSizes, listPacks } from "@/lib/packs";

export async function GET(_req: Request, ctx: RouteContext<"/api/partner/[studioId]/schedule">) {
  const { studioId } = await ctx.params;
  try {
    return Response.json({ ...scheduleView(studioId), packs: listPacks(studioId), audiences: AUDIENCES, audienceSizes: audienceSizes(studioId) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 404 });
  }
}

/** Body: { action: "add" | "move" | "pause", suggestionId?, ...the fields that action takes }. */
export async function POST(req: Request, ctx: RouteContext<"/api/partner/[studioId]/schedule">) {
  const { studioId } = await ctx.params;
  try {
    const b = (await req.json()) as Record<string, unknown> & { action?: string; suggestionId?: string };
    const sid = typeof b.suggestionId === "string" ? b.suggestionId : null;
    const change =
      b.action === "add" ? addClass(studioId, { title: String(b.title ?? ""), dow: Number(b.dow), hour: Number(b.hour), capacity: Number(b.capacity), cashPrice: Number(b.cashPrice), weeks: Number(b.weeks), durationMinutes: Number(b.durationMinutes ?? 60), description: typeof b.description === "string" ? b.description : undefined, instructor: typeof b.instructor === "string" ? b.instructor : undefined }, sid)
      : b.action === "move" ? moveClass(studioId, { slotKey: String(b.slotKey ?? ""), dow: Number(b.dow), hour: Number(b.hour), title: typeof b.title === "string" ? b.title : undefined, instructor: typeof b.instructor === "string" ? b.instructor : undefined }, sid)
      : b.action === "pause" ? pauseClass(studioId, { slotKey: String(b.slotKey ?? ""), weeks: Number(b.weeks) }, sid)
      : null;
    if (!change) return Response.json({ error: "action must be add, move or pause" }, { status: 400 });
    return Response.json(change);
  } catch (e) {
    const status = e instanceof ScheduleError ? 400 : 500;
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status });
  }
}
