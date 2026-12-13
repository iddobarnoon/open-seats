"use client";

import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { ClassCard, MemberNav, type ListingView } from "../shared";

type Turn = { q: string; reply?: string; listings?: ListingView[]; by?: string; err?: string };

const EXAMPLES = [
  "Find me something creative Thursday under 3,000 points",
  "Any evening fitness classes this week?",
  "Pottery tomorrow night",
];

export default function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true); setQ("");
    setTurns((t) => [...t, { q: text }]);
    const r = await fetch("/api/member/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: text }) });
    const j = await r.json();
    setTurns((t) => t.map((x, i) => (i === t.length - 1 ? (r.ok ? { ...x, reply: j.reply, listings: j.listings, by: j.by } : { ...x, err: j.error }) : x)));
    setBusy(false);
  }

  return (
    <>
      <MemberNav active="chat" />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 pb-24 pt-10">
        <div className="map-bg -mx-5 flex flex-col items-center gap-3 px-5 py-16 text-center">
          <h1 className="t-h1">What do you feel like doing?</h1>
          <p className="t-lead">Ask for a day, a vibe or a budget. Answers come from live Open Seats listings.</p>
        </div>
        {turns.length === 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {EXAMPLES.map((e) => <Button key={e} variant="secondary" onClick={() => ask(e)}>{e}</Button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className="flex flex-col gap-3">
            <p className="self-end rounded-2xl bg-primary px-4 py-2 t-body text-on-primary">{t.q}</p>
            {t.err ? <p className="t-small text-warning">{t.err}</p> : !t.reply ? <p className="t-small text-muted">Looking at open seats…</p> : (
              <>
                <Card className="self-start px-4 py-3 t-body">{t.reply}{t.by === "rules" && <span className="ml-2 t-label text-muted">(rule-based)</span>}</Card>
                {!!t.listings?.length && <div className="grid gap-x-6 gap-y-10 md:grid-cols-3">{t.listings.map((l, j) => <ClassCard key={l.listingId} index={j} l={l} />)}</div>}
              </>
            )}
          </div>
        ))}
        <form className="sticky bottom-4 flex gap-2 rounded-full bg-surface p-2 shadow-float" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find me something creative Thursday under 3,000 points"
            className="flex-1 bg-transparent px-4 t-body outline-none" aria-label="Ask the Open Seats agent" />
          <Button type="submit" size="lg" disabled={busy}>Ask</Button>
        </form>
      </main>
    </>
  );
}
