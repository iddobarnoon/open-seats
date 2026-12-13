"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookingResult, Bubble, ErrorLine, HoldReceipt, MatchAlert, OrderStatus, ProfileCard, QuickReplies, SeatDetail, SeatResults, ToolLine, WatchList, WatchReceipt,
} from "@/components/concierge/Replies";
import { QUESTIONS, STARTERS, route, type Question, type Step } from "@/lib/questions";

/* The concierge, playable (Kaya, Dec 12: "you can ask questions in natural language … we only need to figure out
   ai ui specifically for chat"). It opens empty with suggested questions; tap one or type something close and it
   answers with the steps from the question bank (src/lib/questions.ts), one at a time, the way a real reply
   streams in: a working line, then words, then the card. ?q=<id> plays one straight away. */
type Turn = { you: string; steps: Step[]; shown: number; working: boolean };

function Reply({ s, onPick }: { s: Step; onPick: (o: string) => void }) {
  switch (s.t) {
    case "tool": return <ToolLine done>{s.text}</ToolLine>;
    case "say": return <Bubble from="agent">{s.text}</Bubble>;
    case "results": return <SeatResults ids={s.ids} total={s.total} />;
    case "detail": return <SeatDetail id={s.id} />;
    case "hold": return <HoldReceipt id={s.id} qty={s.qty} />;
    case "ask": return <QuickReplies options={s.options} onPick={onPick} />;
    case "watch": return <WatchReceipt mode={s.mode} />;
    case "watchlist": return <WatchList />;
    case "order": return <OrderStatus at={s.at} />;
    case "booking": return <BookingResult kind={s.kind} />;
    case "profile": return <ProfileCard />;
    case "error": return <ErrorLine />;
  }
}

const FALLBACK: Step[] = [
  { t: "say", text: "I find last-minute seats at New York classes, shows and workshops, hold them, and keep watch for new ones. Try one of these:" },
  { t: "ask", text: "", options: ["anything fun to do tonight near me?", "how many points do i have"] },
];

export default function Concierge() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);

  const ask = (text: string, q?: Question | null) => {
    const match = q ?? route(text);
    const steps = match ? match.steps : FALLBACK;
    setTurns((t) => [...t, { you: text, steps, shown: 0, working: true }]);
  };

  /* reveal the newest turn's replies one by one */
  useEffect(() => {
    const i = turns.length - 1;
    const t = turns[i];
    if (!t || t.shown >= t.steps.length) return;
    const delay = t.shown === 0 ? 900 : 650;
    const id = setTimeout(() => setTurns((all) => all.map((x, n) => (n === i ? { ...x, shown: x.shown + 1, working: false } : x))), delay);
    return () => clearTimeout(id);
  }, [turns]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  /* ?q=<id> plays one question on load (links from the question bank) */
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("q");
    const q = QUESTIONS.find((x) => x.id === id);
    if (!q) return;
    /* deferred a frame so it isn't a state change straight out of the effect */
    const f = requestAnimationFrame(() => ask(q.q, q));
    return () => cancelAnimationFrame(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on load
  }, []);

  return (
    <>
      <header className="flex items-center justify-between px-5 pb-2 pt-2">
        <h1 className="text-[17px] font-semibold tracking-[-0.01em]">Concierge</h1>
        <span className="rounded-full bg-soft px-3 py-1.5 text-[12.5px] font-medium text-ink-2">12,480 pts</span>
      </header>

      {turns.length === 0 ? (
        <div className="flex flex-1 flex-col justify-end gap-5 px-5 pb-4">
          <div className="flex flex-col gap-2">
            <h2 className="text-[28px] font-semibold leading-[1.12] tracking-[-0.03em]">What are you up for?</h2>
            <p className="text-[15px] leading-[1.45] text-ink-2">Ask for anything happening in New York today or this week. I&rsquo;ll find open seats, hold one, or keep watch.</p>
          </div>
          <div className="flex flex-col gap-2">
            {STARTERS.map((id) => {
              const q = QUESTIONS.find((x) => x.id === id)!;
              return (
                <button key={id} onClick={() => ask(q.q, q)} className="flex min-h-12 items-center rounded-[16px] bg-soft px-4 py-3 text-left text-[15px]">
                  {q.q}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4 px-4 pb-4 pt-2">
          {turns.map((t, i) => (
            <div key={i} className="flex flex-col gap-4">
              <Bubble from="you">{t.you}</Bubble>
              {t.working && <ToolLine>Thinking…</ToolLine>}
              {t.steps.slice(0, t.shown).map((s, n) => (
                <Reply key={n} s={s} onPick={(o) => ask(o)} />
              ))}
            </div>
          ))}
          {/* a seat matched one of your watches: the agent speaking first, shown after a couple of turns */}
          {turns.length >= 3 && turns[turns.length - 1].shown >= turns[turns.length - 1].steps.length && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 text-[11.5px] text-ink-3">
                <span className="h-px flex-1 bg-line" />
                Sat 10:12 AM
                <span className="h-px flex-1 bg-line" />
              </div>
              <Bubble from="agent">A seat you were watching for just opened.</Bubble>
              <MatchAlert id="late-set" />
            </div>
          )}
          <div ref={end} />
        </div>
      )}

      {/* the composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          ask(draft.trim());
          setDraft("");
        }}
        className="sticky bottom-0 bg-gradient-to-t from-white via-white to-white/0 px-3 pb-7 pt-4"
      >
        <div className="flex items-center gap-2 rounded-full border border-line bg-white p-1.5 pl-4 shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
          <label htmlFor="msg" className="sr-only">Your message</label>
          <input
            id="msg"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask for a seat, a watch or an order"
            className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
          />
          <button aria-label="Send message" disabled={!draft.trim()} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white disabled:opacity-30">
            <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true">
              <path d="M8 13V3M4 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </form>
    </>
  );
}
