import { NextResponse, type NextRequest } from "next/server";
import { COLLECTIONS, read, write, type Collection } from "@/desk/store";

/* The desk's one API. Local only: 404 in a production build. */
const off = () => process.env.NODE_ENV === "production";
const today = () => new Date().toISOString();

export async function GET() {
  if (off()) return new NextResponse(null, { status: 404 });
  return NextResponse.json(await read());
}

export async function POST(req: NextRequest) {
  if (off()) return new NextResponse(null, { status: 404 });
  const { collection, entry } = (await req.json()) as { collection: Collection; entry: Record<string, unknown> };
  if (!COLLECTIONS.includes(collection)) return NextResponse.json({ error: "unknown collection" }, { status: 400 });
  const e = { ...entry, id: `${collection[0]}${Date.now().toString(36)}`, date: today() };
  await write((s) => {
    s[collection].push(e);
  });
  return NextResponse.json(e);
}

export async function PATCH(req: NextRequest) {
  if (off()) return new NextResponse(null, { status: 404 });
  const { collection, id, patch } = (await req.json()) as { collection: Collection; id: string; patch: Record<string, unknown> };
  if (!COLLECTIONS.includes(collection)) return NextResponse.json({ error: "unknown collection" }, { status: 400 });
  const out = await write((s) => {
    const list = s[collection];
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return;
    const cur = list[i] as Record<string, unknown> & { id: string };
    if (collection === "screens" && patch.push) {
      /* a push: this screen's open notes go In progress together */
      const round = (cur.rounds as { n: number }[] | undefined)?.length ?? 1;
      s.feedback = s.feedback.map((f) =>
        f.screen === id && f.status === "Open" && (f.round ?? 1) === round ? { ...f, status: "In progress", pushed: today() } : f,
      );
      list[i] = { ...cur, pushed: today() };
      return;
    }
    if (collection === "screens" && patch.round) {
      const r = patch.round as { src: string; ask: string };
      const rounds = [...((cur.rounds as unknown[]) ?? [])] as { n: number }[];
      rounds.push({ n: rounds.length + 1, src: r.src, ask: r.ask, date: today() } as never);
      list[i] = { ...cur, src: r.src, ask: r.ask, rounds, pushed: undefined, fresh: true };
      return;
    }
    list[i] = { ...cur, ...patch };
  });
  return NextResponse.json(out);
}
