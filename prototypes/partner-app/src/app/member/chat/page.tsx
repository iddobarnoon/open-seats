"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/ui";
import { CategoryGlyph, IconChevron, IconEdit, IconThumb } from "@/components/icons";
import { ConciergeEmpty, ConciergeInput, groupByStudio, StudioRow, SuggestionChip, type ListingView } from "../shared";

type Turn = { q: string; reply?: string; listings?: ListingView[]; by?: string; err?: string; at: number };

const EXAMPLES = [
  { label: "Something creative Thursday", q: "Find me something creative Thursday under 3,000 points", category: "pottery" },
  { label: "Evening fitness this week", q: "Any evening fitness classes this week?", category: "fitness" },
  { label: "Pottery tomorrow night", q: "Pottery tomorrow night", category: "pottery" },
];

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "now" : m < 60 ? `${m}m` : `${Math.round(m / 60)}h`;
};

export default function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true);
    setTurns((t) => [...t, { q: text, at: Date.now() }]);
    const r = await fetch("/api/member/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: text }) });
    const j = await r.json();
    setTurns((t) => t.map((x, i) => (i === t.length - 1 ? (r.ok ? { ...x, reply: j.reply, listings: j.listings, by: j.by } : { ...x, err: j.error }) : x)));
    setBusy(false);
  }

  // A question typed in the side panel arrives as ?q=.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) { window.history.replaceState(null, "", "/member/chat"); void Promise.resolve().then(() => ask(q)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);

  return (
    <div className="flex h-screen gap-4 bg-surface p-3">
      <aside className="hidden w-[280px] shrink-0 flex-col rounded-[24px] border border-hairline px-5 py-6 md:flex">
        <div className="flex items-center justify-between">
          <Link href="/member"><Wordmark /></Link>
          <Link href="/member" aria-label="Back to home" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-secondary hover:text-ink"><IconChevron dir="left" size={18} /></Link>
        </div>
        <button onClick={() => setTurns([])} className="mt-10 flex items-center gap-3 rounded-xl px-2 py-2 text-[17px] text-ink hover:bg-secondary">
          <IconEdit size={19} />New chat
        </button>
        <p className="mt-6 px-2 text-[17px] text-muted">History</p>
        <div className="mt-2 flex flex-col gap-1">
          {turns.length === 0 && <p className="px-2 t-small text-subtle">Your questions this session show here.</p>}
          {turns.map((t, i) => (
            <a key={i} href={`#turn-${i}`} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[16px] text-ink ${i === turns.length - 1 ? "bg-[#f3f4f5]" : "hover:bg-secondary"}`}>
              <span className="truncate">{t.q}</span><span className="shrink-0 t-small text-muted">{ago(t.at)}</span>
            </a>
          ))}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex justify-end gap-2">
          <button onClick={() => setTurns([])} aria-label="New chat" className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-ink hover:bg-secondary-hover"><IconEdit size={18} /></button>
        </div>
        <div className="mx-auto flex w-full max-w-[680px] min-h-0 flex-1 flex-col overflow-y-auto">
          {turns.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <ConciergeEmpty title="What do you feel like doing?" sub="Ask for a day, a vibe or a budget. Answers come from live Open Seats listings." />
            </div>
          ) : (
            <div className="flex flex-col gap-8 py-6">
              {turns.map((t, i) => (
                <div key={i} id={`turn-${i}`} className="flex flex-col gap-4">
                  <div className="flex flex-col items-end gap-1.5">
                    <p className="max-w-[80%] rounded-2xl bg-primary px-5 py-3 text-[18px] leading-[1.4] text-on-primary">{t.q}</p>
                    <span className="t-small text-muted">Now</span>
                  </div>
                  {t.err ? <p className="t-body text-warning">{t.err}</p> : !t.reply ? <p className="t-body text-muted">Looking at open seats…</p> : (
                    <div className="mo-fade-in flex flex-col gap-2">
                      <p className="text-[18px] leading-[1.45] tracking-[-0.2px] text-ink">{t.reply}</p>
                      <p className="flex items-center gap-3 text-muted">
                        <IconThumb /><IconThumb down />
                        <span className="t-small">Now{t.by === "rules" ? " · rule-based" : " · Claude"}</span>
                      </p>
                      {!!t.listings?.length && (
                        <div className="mt-2">{groupByStudio(t.listings).map((g, j) => <StudioRow key={g[0].listingId} items={g} index={j} compact />)}</div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <div ref={end} />
            </div>
          )}
        </div>
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-2 pb-3 pt-2">
          {turns.length === 0 && EXAMPLES.map((e) => (
            <SuggestionChip key={e.q} onClick={() => ask(e.q)} icon={<CategoryGlyph category={e.category} size={16} />}>{e.label}</SuggestionChip>
          ))}
          <ConciergeInput onAsk={ask} busy={busy} placeholder="Ask anything…" />
        </div>
      </section>
    </div>
  );
}
