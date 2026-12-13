"use client";

import Link from "next/link";
import TopBar from "@/components/TopBar";
import { useState } from "react";

/* Seat agent (/agent), from the handoff: "Watch for a seat" with the two example chips (they fill, they don't
   submit), "Create watch" ("Creating…" while it works), the two modes, watch cards with their actions by status,
   and the activity panel (newest first, up to
   12). Everything here is local sample state. */
type Mode = "notify" | "hold";
type Status = "Active" | "Paused" | "Fulfilled" | "Cancelled";
type Watch = { id: number; text: string; window: string; cats: string; mode: Mode; status: Status };

const SEED: Watch[] = [
  { id: 1, text: "Pottery after 6pm, near home, under $50", window: "Next 7 days, after 6 PM", cats: "Pottery", mode: "hold", status: "Fulfilled" },
  { id: 2, text: "Live music this weekend for 2", window: "Sat 4 AM – Mon 4 AM", cats: "Music", mode: "notify", status: "Active" },
  { id: 3, text: "A morning reformer class in Fort Greene", window: "Next 7 days, mornings", cats: "Fitness", mode: "notify", status: "Paused" },
];
const ACTIVITY = [
  { kind: "Hold", at: "2 min ago", text: "Held 1 seat: Wheel throwing for beginners", link: "Review checkout" },
  { kind: "Match", at: "18 min ago", text: "Late set: Mara Quinn trio matches “Live music this weekend”" },
  { kind: "Watch", at: "1h ago", text: "Watching for pottery after 6pm, near home" },
];

export default function Agent() {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("notify");
  const [busy, setBusy] = useState(false);
  const [watches, setWatches] = useState(SEED);

  const create = () => {
    if (!text.trim()) return;
    setBusy(true);
    setTimeout(() => {
      setWatches((w) => [{ id: Date.now(), text: text.trim(), window: "Next 7 days", cats: "From your words", mode, status: "Active" }, ...w]);
      setText("");
      setBusy(false);
    }, 900);
  };
  const setStatus = (id: number, status: Status) => setWatches((w) => w.map((x) => (x.id === id ? { ...x, status } : x)));


  return (
    <>
      <TopBar title="Watches" sub="Say when you're free. The agent tells you when a seat opens, or holds the best one." />
      <div className="flex flex-col gap-8 px-5 pb-8">
        {/* create a watch */}
        <section className="flex flex-col gap-3 rounded-[18px] border border-line p-4">
          <label htmlFor="watch" className="text-[13px] font-medium text-ink-2">
            Watch for a seat
          </label>
          <textarea
            id="watch"
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Thursday after 7, pottery, under $60, for two"
            className="resize-none text-[17px] leading-[1.35] outline-none placeholder:text-ink-3"
          />
          <div className="flex flex-wrap gap-2">
            {["Thursday pottery", "Weekend music"].map((c) => (
              <button key={c} onClick={() => setText(c)} className="h-8 rounded-full bg-soft px-3 text-[13px] text-ink-2">
                {c}
              </button>
            ))}
          </div>
          <div className="flex rounded-full bg-soft p-1" role="radiogroup" aria-label="When a seat matches">
            {(
              [
                ["notify", "Let me know"],
                ["hold", "Hold it for me"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                role="radio"
                aria-checked={mode === k}
                onClick={() => setMode(k)}
                className={`h-9 flex-1 rounded-full text-[14px] ${mode === k ? "bg-white font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-ink-2"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-[12.5px] text-ink-3">{mode === "hold" ? "Holds the biggest discount for 30 minutes. You still check out." : "One heads-up per match."}</p>
          <button onClick={create} disabled={!text.trim() || busy} className="h-12 rounded-full bg-ink text-[15px] font-medium text-white disabled:opacity-40">
            {busy ? "Creating…" : "Create watch"}
          </button>
        </section>

        {/* watches */}
        <section className="flex flex-col">
          <h2 className="pb-2 text-[13px] text-ink-3">Your watches</h2>
          {watches.length === 0 && <p className="border-t border-line py-6 text-[15px] text-ink-2">No watches yet</p>}
          {watches.map((w) => (
            <article key={w.id} className="flex flex-col gap-2 border-t border-line py-4">
              <div className="flex items-start justify-between gap-3">
                <span className="text-[15.5px] font-medium leading-[1.3]">{w.text}</span>
                <span className={`flex shrink-0 items-center gap-1.5 pt-0.5 text-[12.5px] ${w.status === "Active" ? "text-good" : "text-ink-3"}`}>
                  <i className={`h-1.5 w-1.5 rounded-full ${w.status === "Active" ? "bg-good" : "bg-ink-3"}`} />
                  {w.status}
                </span>
              </div>
              <span className="text-[12.5px] text-ink-3">
                {w.window} · {w.mode === "hold" ? "Hold it for me" : "Let me know"}
              </span>
              <span className="flex gap-5 pt-1 text-[14px]">
                {w.status === "Active" && <button onClick={() => setStatus(w.id, "Paused")} className="text-ink-2">Pause</button>}
                {w.status === "Paused" && <button onClick={() => setStatus(w.id, "Active")} className="text-ink-2">Resume</button>}
                {(w.status === "Active" || w.status === "Paused") && <button onClick={() => setStatus(w.id, "Cancelled")} className="text-ink-3">Cancel watch</button>}
                {w.status === "Fulfilled" && <Link href="/listing/wheel-101" className="font-medium underline underline-offset-4">View held seat</Link>}
              </span>
            </article>
          ))}
        </section>

        {/* activity */}
        <section className="flex flex-col">
          <h2 className="flex items-center gap-2 pb-2 text-[13px] text-ink-3">
            Activity <span className="flex items-center gap-1 text-good"><i className="h-1.5 w-1.5 rounded-full bg-good" />Live</span>
          </h2>
          {ACTIVITY.map((a, i) => (
            <div key={i} className="flex flex-col gap-1 border-t border-line py-3">
              <span className="text-[12px] text-ink-3">{a.kind} · {a.at}</span>
              <span className="text-[14px]">{a.text}</span>
              {a.link && <span className="text-[13px] font-medium underline underline-offset-4">{a.link}</span>}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
