import { setFollowUp, undoChange, ScheduleError } from "#partner/lib/schedule";

/** Tick a follow-up: { followUpId, done }. */
export async function PATCH(req: Request, ctx: { params: Promise<{ studioId: string; id: string }> }) {
  const { studioId, id } = await ctx.params;
  try {
    const b = (await req.json()) as { followUpId?: string; done?: boolean };
    return Response.json(setFollowUp(studioId, id, String(b.followUpId ?? ""), b.done === true));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof ScheduleError ? 400 : 500 });
  }
}

/** Undo a schedule change. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ studioId: string; id: string }> }) {
  const { studioId, id } = await ctx.params;
  try {
    return Response.json(undoChange(studioId, id));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: e instanceof ScheduleError ? 400 : 500 });
  }
}
