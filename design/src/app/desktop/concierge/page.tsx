"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { RoundBtn } from "@/components/desktop/Shell";
import { WATCHES, type Watch } from "@/components/watch/watches";
import { ActivityView, AiMark, AlertSettings, WatchesView } from "@/components/watch/WatchViews";

/* Your concierge, the member's rules page (Kaya, Dec 12: a rules section "where you can establish rules about what
   your agent is going to surface", "similarly to the Muse feed where you can guide in natural language", and
   Instagram's "Your algorithm" with a summary up top plus "see more of" and "see less of"). Everything here is
   stated by the member or summarized from their activity, and can be edited or deleted. Sample data. */

const DEFAULT_PROMPT = "Look for creative classes and small live music near home on weeknights after 6. Keep it under $50 a seat and use my Bilt Cash first. Skip anything before work. Only ping me when it’s really worth it.";


function ChipSet({ items, suggested, onRemove, onAdd, placeholder }: { items: string[]; suggested: string[]; onRemove: (x: string) => void; onAdd: (x: string) => void; placeholder: string }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const commit = () => { const v = draft.trim(); if (v) onAdd(v); setDraft(""); setAdding(false); };
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((x) => (
        <span key={x} className="flex h-9 items-center gap-1 rounded-full bg-[#eef0f2] pl-3.5 pr-1 text-[14px] font-medium">
          {x}<button onClick={() => onRemove(x)} aria-label={`Remove ${x}`} className="grid size-7 place-items-center rounded-full text-[#8f9294] hover:bg-white hover:text-[#000a14]">×</button>
        </span>
      ))}
      {suggested.filter((x) => !items.includes(x)).map((x) => (
        <button key={x} onClick={() => onAdd(x)} className="flex h-9 items-center gap-1 rounded-full border border-dashed border-[#d4d7da] bg-white px-3.5 text-[14px] text-[#4a4f55] hover:border-[#b3b7bb]">+ {x}</button>
      ))}
      {adding ? (
        <form onSubmit={(e) => { e.preventDefault(); commit(); }} className="flex h-9 items-center rounded-full border border-[#b3b7bb] bg-white pl-3.5 pr-1">
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} placeholder={placeholder} className="w-[140px] bg-transparent text-[14px] outline-none" />
          <button className="h-7 rounded-full bg-[#000a14] px-3 text-[12.5px] font-medium text-white">Add</button>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="flex h-9 items-center rounded-full px-2.5 text-[14px] font-medium text-[#3d64a0] hover:underline">+ Add</button>
      )}
    </div>
  );
}

type Tab = "activity" | "watches" | "alerts" | "taste";
const TABS: [Tab, string][] = [["activity", "Activity"], ["watches", "Watches"], ["alerts", "Alerts"], ["taste", "Your taste"]];

export default function ConciergePage() {
  return <Suspense><ConciergeRules /></Suspense>;
}

function ConciergeRules() {
  const params = useSearchParams();
  const t0 = params.get("tab");
  const [tab, setTab] = useState<Tab>(TABS.some(([k]) => k === t0) ? (t0 as Tab) : "activity");
  const [open, setOpen] = useState<string | null>(params.get("watch"));
  const go = (k: Tab) => { setTab(k); setOpen(null); };
  const [more, setMore] = useState(["Pottery", "Live music", "Sauna", "Greenpoint", "Weeknights"]);
  const [less, setLess] = useState<string[]>(["Spin classes"]);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [watches, setWatches] = useState<Watch[]>(WATCHES);
  const need = watches.filter((w) => w.lane === "you" && w.status === "attention").length;
  const summary = more.length ? `Lately you’ve been into ${more.slice(0, 3).join(", ").toLowerCase().replace(/, ([^,]*)$/, " and $1")}${more.includes("Weeknights") ? ", mostly on weeknights" : ""}.` : "Tell your concierge what you’re into and it’ll start looking.";

  return (
    <div className="flex min-h-screen justify-center bg-white text-[#000a14]">
      <div className="flex w-full max-w-[1512px]">
        {/* Left nav removed (Kaya, Dec 13: "we dont need this"); Back leads out. */}
        <main className="min-w-0 flex-1 px-10 pb-20 pt-8">
          <div className="mx-auto max-w-[760px]">
            <div className="flex items-center gap-3"><RoundBtn icon="left" label="Back" href="/desktop" size={40} /><h1 className="text-[22px] font-semibold">Your concierge</h1></div>

            <div className="mt-6 inline-flex rounded-full bg-[#f0f1f2] p-1">
              {TABS.map(([k, t]) => (
                <button key={k} onClick={() => go(k)} className={`relative flex h-9 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium transition-colors ${tab === k ? "bg-white shadow-[0_1px_3px_rgba(0,10,20,0.12)]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
                  {t}{k === "activity" && <span className="size-1.5 rounded-full bg-[#4b78b8]" aria-label="New" />}
                  {k === "watches" && need > 0 && <span className="size-1.5 rounded-full bg-[#e0533d]" aria-label="Needs you" />}
                </button>
              ))}
            </div>
            <div key={`${tab}-${open ?? ""}`} className="os-fade mt-6">
              {tab === "activity" && <ActivityView watches={watches} onFix={(id) => setWatches((ws) => ws.map((w) => (w.id === id ? { ...w, status: "watching", checked: "just now", note: "Back on · watching" } : w)))} />}
              {tab === "watches" && <WatchesView watches={watches} setWatches={setWatches} open={open} setOpen={setOpen} />}
              {tab === "alerts" && <AlertSettings />}
              {tab === "taste" && <div className="flex flex-col gap-7">
                <div className="rounded-[24px] bg-[#f0f7fe] p-6">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#1f5a85]"><AiMark size={15} />Your concierge thinks</p>
                  <p className="mt-1.5 text-[21px] font-semibold leading-[1.3] tracking-[-0.01em]">{summary}</p>
                  <p className="mt-2 text-[12.5px] text-[#5f7d96]">From what you told us and what you save, book and pass on.</p>
                </div>

                <section>
                  <div className="flex items-center justify-between px-1"><h3 className="text-[13px] font-medium text-[#6b6b6b]">In your words</h3>{draft === null && <button onClick={() => setDraft(prompt)} className="text-[13px] font-medium text-[#3d64a0] hover:underline">Edit</button>}</div>
                  {draft === null ? (
                    <p className="mt-2 rounded-[20px] p-4 text-[15px] leading-[23px] ring-1 ring-[#e6e8ea]">{prompt}</p>
                  ) : (
                    <div className="mt-2 rounded-[20px] p-4 ring-1 ring-[#b3b7bb]">
                      <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} className="w-full resize-none bg-transparent text-[15px] leading-[23px] outline-none" />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {["Only near home", "Nothing before 6 PM", "Prefer places I’ve been", "Always ask before holding 2 seats"].map((t) => <button key={t} onClick={() => setDraft((d) => `${(d ?? "").trim()} ${t}.`)} className="h-8 rounded-full border border-dashed border-[#d4d7da] px-3 text-[12.5px] text-[#4a4f55] hover:border-[#b3b7bb]">+ {t}</button>)}
                      </div>
                      <div className="mt-3 flex justify-end gap-2">
                        <button onClick={() => setDraft(null)} className="h-9 rounded-full px-4 text-[13.5px] font-medium text-[#6b6b6b]">Cancel</button>
                        <button disabled={draft === prompt} onClick={() => { setPrompt(draft); setDraft(null); setSaved(true); }} className="h-9 rounded-full bg-[#000a14] px-4 text-[13.5px] font-medium text-white disabled:opacity-30">Save</button>
                      </div>
                    </div>
                  )}
                  {saved && draft === null && <p className="mt-2 px-1 text-[12.5px] text-good">Saved. Your next picks and alerts follow this.</p>}
                </section>

                <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
                  <section className="rounded-[20px] p-4 ring-1 ring-[#e6e8ea]">
                    <h3 className="text-[14px] font-semibold">More of</h3>
                    <div className="mt-3"><ChipSet items={more} suggested={["Tufting", "Supper clubs"]} onRemove={(x) => setMore((m) => m.filter((y) => y !== x))} onAdd={(x) => setMore((m) => (m.includes(x) ? m : [...m, x]))} placeholder="e.g. Salsa" /></div>
                  </section>
                  <section className="rounded-[20px] p-4 ring-1 ring-[#e6e8ea]">
                    <h3 className="text-[14px] font-semibold">Less of</h3>
                    <div className="mt-3"><ChipSet items={less} suggested={["Morning classes", "Manhattan"]} onRemove={(x) => setLess((m) => m.filter((y) => y !== x))} onAdd={(x) => setLess((m) => (m.includes(x) ? m : [...m, x]))} placeholder="e.g. Loud venues" /></div>
                  </section>
                </div>

                <p className="border-t border-[#eef0f1] px-1 pt-4 text-[12.5px] leading-[19px] text-[#8f9294]">Studios never see this, only totals. <button className="font-medium text-[#3d4247] underline underline-offset-2">Download it</button> · <button className="font-medium text-[#9b2c1f] underline underline-offset-2">Delete it</button></p>
              </div>}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
