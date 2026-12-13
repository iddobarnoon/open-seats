"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, RoundBtn, Wordmark } from "@/components/desktop/Shell";
import { WATCHES, WATCH_CAP, type Watch } from "@/components/watch/watches";

/* Your concierge, the member's rules page (Kaya, Dec 12: a rules section "where you can establish rules about what
   your agent is going to surface", "similarly to the Muse feed where you can guide in natural language", and
   Instagram's "Your algorithm" with a summary up top plus "see more of" and "see less of"). Everything here is
   stated by the member or summarized from their activity, and can be edited or deleted. Sample data. */

const NAV = [["pin", "Neighborhood"], ["home", "My Home"], ["plane", "Travel"], ["rewards", "Rewards"], ["wallet", "Wallet"]] as const;
const DEFAULT_PROMPT = "Look for creative classes and small live music near home on weeknights after 6. Keep it under $50 a seat and use my Bilt Cash first. Skip anything before work. Only ping me when it’s really worth it.";

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-[#000a14]" : "bg-[#d9d9d9]"}`}>
      <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

function ChipSet({ items, suggested, onRemove, onAdd, placeholder }: { items: string[]; suggested: string[]; onRemove: (x: string) => void; onAdd: (x: string) => void; placeholder: string }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const commit = () => { const v = draft.trim(); if (v) onAdd(v); setDraft(""); setAdding(false); };
  return (
    <div className="flex flex-wrap gap-2.5">
      {items.map((x) => (
        <span key={x} className="flex h-11 items-center gap-2 rounded-full bg-[#e6e8eb] pl-5 pr-2 text-[15px] font-medium">
          {x}<button onClick={() => onRemove(x)} aria-label={`Remove ${x}`} className="grid size-7 place-items-center rounded-full text-[#6b6b6b] hover:bg-white hover:text-[#000a14]">×</button>
        </span>
      ))}
      {suggested.filter((x) => !items.includes(x)).map((x) => (
        <button key={x} onClick={() => onAdd(x)} className="flex h-11 items-center gap-1.5 rounded-full border border-[#e1e4e6] bg-white px-5 text-[15px] font-medium hover:border-[#b3b7bb]">+ {x}</button>
      ))}
      {adding ? (
        <form onSubmit={(e) => { e.preventDefault(); commit(); }} className="flex h-11 items-center rounded-full border border-[#b3b7bb] bg-white pl-5 pr-1.5">
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} placeholder={placeholder} className="w-[180px] bg-transparent text-[15px] outline-none" />
          <button className="h-8 rounded-full bg-[#000a14] px-3 text-[13px] font-medium text-white">Add</button>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="flex h-11 items-center gap-1.5 rounded-full border border-[#e1e4e6] bg-white px-5 text-[15px] font-medium text-[#6b6b6b] hover:border-[#b3b7bb] hover:text-[#000a14]">+ Add your own</button>
      )}
    </div>
  );
}

export default function ConciergeRules() {
  const [more, setMore] = useState(["Pottery", "Live music", "Sauna", "Greenpoint", "Weeknights"]);
  const [less, setLess] = useState<string[]>(["Spin classes"]);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [watches, setWatches] = useState<Watch[]>(WATCHES);
  const [lastPass, setLastPass] = useState<Watch | null>(null);
  const mine = watches.filter((w) => w.lane === "you"), picks = watches.filter((w) => w.lane === "concierge");
  const upd = (id: string, f: (w: Watch) => Watch) => setWatches((ws) => ws.map((w) => (w.id === id ? f(w) : w)));
  const drop = (id: string) => setWatches((ws) => ws.filter((w) => w.id !== id));
  const [ping, setPing] = useState("Only when it’s worth it");
  const summary = more.length ? `Lately you’ve been into ${more.slice(0, 3).join(", ").toLowerCase().replace(/, ([^,]*)$/, " and $1")}${more.includes("Weeknights") ? ", mostly on weeknights" : ""}.` : "Tell your concierge what you’re into and it’ll start looking.";

  return (
    <div className="flex min-h-screen justify-center bg-white text-[#000a14]">
      <div className="flex w-full max-w-[1512px]">
        <aside className="flex w-[245px] shrink-0 flex-col justify-between px-7 pb-8 pt-7">
          <div>
            <Wordmark />
            <nav className="mt-[150px] flex flex-col">
              {NAV.map(([icon, label], i) => (
                <Link key={label} href={i === 0 ? "/desktop" : "#"} className="flex h-[52px] items-center gap-2.5 text-[15px] font-medium text-[#6b6b6b] hover:text-[#000a14]"><Icon name={icon} /> {label}</Link>
              ))}
              <span className="flex h-[52px] items-center gap-2.5 text-[15px] font-medium text-[#000a14]"><Icon name="bell" /> Your concierge</span>
            </nav>
          </div>
          <span className="grid size-12 place-items-center rounded-full bg-[#f0f0f0] text-[17px] font-semibold">EY</span>
        </aside>

        <main className="min-w-0 flex-1 px-10 pb-20 pt-8">
          <div className="mx-auto max-w-[760px]">
            <div className="flex items-center gap-3"><RoundBtn icon="left" label="Back" href="/desktop" size={40} /><h1 className="text-[22px] font-semibold">Your concierge</h1></div>

            <p className="mt-10 text-[38px] font-semibold leading-[1.15] tracking-[-0.02em]">{summary}</p>
            <p className="mt-3 text-[14px] text-[#6b6b6b]">Summarized from what you told us and what you hold, book and pass on.</p>

            <section className="mt-12">
              <div className="flex items-end justify-between">
                <div><h2 className="text-[20px] font-medium">Instructions</h2><p className="mt-1 text-[14px] text-[#6b6b6b]">Tell your concierge what to look for, in your own words. It follows this for every pick and alert.</p></div>
              </div>
              {draft === null ? (
                <button onClick={() => setDraft(prompt)} className="mt-4 w-full rounded-[20px] bg-[#f8f8f8] p-5 text-left text-[17px] leading-relaxed hover:bg-[#f0f0f0]">
                  {prompt}<span className="mt-3 block text-[13px] font-medium text-[#6b6b6b] underline underline-offset-4">Edit instructions</span>
                </button>
              ) : (
                <div className="mt-4 rounded-[20px] border border-[#c4c8cc] p-5">
                  <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} className="w-full resize-none bg-transparent text-[17px] leading-relaxed outline-none" />
                  <div className="mt-2 flex flex-wrap gap-2">
                    {["Only near home", "Nothing before 6 PM", "Prefer places I’ve been", "Always ask before holding 2 seats"].map((t) => <button key={t} onClick={() => setDraft((d) => `${(d ?? "").trim()} ${t}.`)} className="h-8 rounded-full border border-[#e1e4e6] bg-white px-3 text-[13px] hover:border-[#b3b7bb]">+ {t}</button>)}
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button onClick={() => setDraft(null)} className="h-11 flex-1 rounded-full bg-[#f0f0f0] text-[14px] font-medium">Cancel</button>
                    <button disabled={draft === prompt} onClick={() => { setPrompt(draft); setDraft(null); setSaved(true); }} className="h-11 flex-1 rounded-full bg-[#000a14] text-[14px] font-medium text-white disabled:opacity-30">Save</button>
                  </div>
                </div>
              )}
              {saved && draft === null && <p className="mt-2 text-[13px] text-good">Saved. Your next picks and alerts follow this.</p>}
            </section>

            <section className="mt-12">
              <h2 className="text-[20px] font-medium">What you want more of</h2>
              <p className="mt-1 mb-4 text-[14px] text-[#6b6b6b]">From onboarding and your activity. Tap a suggestion to add it.</p>
              <ChipSet items={more} suggested={["Tufting", "Supper clubs", "Bringing a friend"]} onRemove={(x) => setMore((m) => m.filter((y) => y !== x))} onAdd={(x) => setMore((m) => (m.includes(x) ? m : [...m, x]))} placeholder="e.g. Salsa" />
            </section>

            <section className="mt-10">
              <h2 className="text-[20px] font-medium">What you want less of</h2>
              <p className="mt-1 mb-4 text-[14px] text-[#6b6b6b]">Things you pass on show up here too.</p>
              <ChipSet items={less} suggested={["Morning classes", "Manhattan"]} onRemove={(x) => setLess((m) => m.filter((y) => y !== x))} onAdd={(x) => setLess((m) => (m.includes(x) ? m : [...m, x]))} placeholder="e.g. Loud venues" />
            </section>

            <section className="mt-12">
              <div className="flex items-end justify-between">
                <div><h2 className="text-[20px] font-medium">Watching</h2><p className="mt-1 text-[14px] text-[#6b6b6b]">Watches you set can hold a seat for 30 minutes. Concierge picks only ever tell you.</p></div>
                <div className="flex shrink-0 items-center gap-4"><span className="text-[13px] text-[#8f9294]">{mine.length} of {WATCH_CAP}</span><Link href="/desktop/chat?q=rule" className="text-[14px] font-medium underline underline-offset-4">+ New watch</Link></div>
              </div>

              <p className="mt-6 mb-2 text-[13px] font-medium text-[#6b6b6b]">You set</p>
              <div className="flex flex-col rounded-[20px] bg-[#f8f8f8]">
                {mine.map((w) => (
                  <div key={w.id} className="border-t border-white px-5 py-4 first:border-t-0">
                    <div className="flex items-start gap-4">
                      <div className={`min-w-0 flex-1 ${w.status === "paused" ? "text-[#8f9294]" : ""}`}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15.5px] font-medium">{w.what}</span>
                          <button onClick={() => upd(w.id, (x) => ({ ...x, action: x.action === "hold" ? "tell" : "hold" }))} title="Tap to switch" className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${w.action === "hold" ? "bg-[#e6f4ff] text-[#000a14]" : "bg-white text-[#6b6b6b]"}`}>{w.action === "hold" ? "Holds a seat" : "Tells you"}</button>
                        </div>
                        <p className="mt-0.5 text-[13.5px] text-[#6b6b6b]">{w.detail}</p>
                        <p className="mt-1.5 text-[12.5px] text-[#8f9294]">{w.note}</p>
                      </div>
                      <div className="flex items-center gap-3 pt-0.5">
                        <button onClick={() => drop(w.id)} aria-label={`Delete ${w.what}`} className="text-[12.5px] text-[#8f9294] hover:text-[#000a14]">Delete</button>
                        <Toggle on={w.status === "watching"} onClick={() => upd(w.id, (x) => ({ ...x, status: x.status === "watching" ? "paused" : "watching", note: x.status === "watching" ? "Paused by you" : "Back on · watching" }))} />
                      </div>
                    </div>
                    {w.note.startsWith("Paused after") && (
                      <div className="mt-3 flex items-center gap-3 rounded-[12px] bg-white px-3.5 py-2.5 text-[13.5px]">
                        <span className="flex-1">Still want this?</span>
                        <button onClick={() => upd(w.id, (x) => ({ ...x, status: "watching", note: "Back on · watching" }))} className="font-medium underline underline-offset-4">Keep watching</button>
                        <button onClick={() => drop(w.id)} className="text-[#6b6b6b] underline underline-offset-4">Stop</button>
                      </div>
                    )}
                  </div>
                ))}
                {!mine.length && <p className="px-5 py-4 text-[14px] text-[#6b6b6b]">Nothing yet. Ask your concierge to watch something, or add a pick below.</p>}
              </div>

              <p className="mt-7 mb-2 text-[13px] font-medium text-[#6b6b6b]">Concierge picks <span className="font-normal text-[#8f9294]">· follows your alert setting, never holds</span></p>
              <div className="flex flex-col rounded-[20px] border border-[#e1e4e6]">
                {picks.map((w) => (
                  <div key={w.id} className="flex items-center gap-4 border-t border-[#f0f0f0] px-5 py-4 first:border-t-0">
                    <div className="min-w-0 flex-1">
                      <span className="text-[15.5px] font-medium">{w.what}</span>
                      <p className="mt-0.5 text-[13.5px] text-[#6b6b6b]">{w.detail} · <span className="text-[#8f9294]">{w.note}</span></p>
                    </div>
                    <button onClick={() => { setLastPass(w); drop(w.id); }} className="text-[12.5px] text-[#8f9294] hover:text-[#000a14]">Not for me</button>
                    <button disabled={mine.length >= WATCH_CAP} onClick={() => upd(w.id, (x) => ({ ...x, lane: "you", note: "Added from concierge picks" }))} className="h-9 rounded-full border border-[#e1e4e6] bg-white px-4 text-[13.5px] font-medium hover:border-[#b3b7bb] disabled:opacity-40">Watch this</button>
                  </div>
                ))}
                {!picks.length && <p className="px-5 py-4 text-[14px] text-[#6b6b6b]">No new picks right now. Your concierge adds them as it learns.</p>}
              </div>
              {lastPass && (
                <p className="mt-2 text-[13px] text-[#6b6b6b]">Got it, fewer like {lastPass.what.toLowerCase()}. <button onClick={() => { setWatches((ws) => [...ws, lastPass]); setLastPass(null); }} className="font-medium text-[#000a14] underline underline-offset-4">Undo</button></p>
              )}
            </section>

            <section className="mt-12">
              <h2 className="text-[20px] font-medium">Alerts</h2>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[["Only when it’s worth it", "About 1 a day at most"], ["A weekly roundup", "Sundays"], ["Everything that matches", "Every match"]].map(([t, sub]) => (
                  <button key={t} onClick={() => setPing(t)} className={`rounded-[16px] border-2 p-4 text-left ${ping === t ? "border-[#99d5ff] bg-[#eef8ff]" : "border-transparent bg-[#f8f8f8] hover:bg-[#f0f0f0]"}`}><span className="block text-[15px] font-medium">{t}</span><span className="text-[13px] text-[#6b6b6b]">{sub}</span></button>
                ))}
              </div>
              <p className="mt-3 text-[13px] text-[#6b6b6b]">Quiet hours: 10 PM to 8 AM. Nothing is sent then.</p>
            </section>

            <section className="mt-12 rounded-[20px] bg-[#f8f8f8] p-5">
              <h2 className="text-[16px] font-medium">What your concierge knows</h2>
              <p className="mt-1 text-[14px] text-[#6b6b6b]">Everything above, your home neighborhood, and what you held, booked or passed on. Studios never see this. They only see totals.</p>
              <div className="mt-4 flex gap-4 text-[14px] font-medium"><button className="underline underline-offset-4">Download it</button><button className="text-[#a33] underline underline-offset-4">Delete it</button></div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
