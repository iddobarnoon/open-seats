"use client";

import Link from "next/link";
import { useState } from "react";
import { Title, d } from "@/components/LaunchIntro";
import { L } from "@/components/directions/Kit";
import { Art } from "@/components/SeatCard";

/* Exploration for the intro's value scene (Kaya, Dec 13: the chat + example-month tally was "way too much" for a
   launch video; "it doesn't have to be literally showing how much you save ... visual in a different way"). Four
   lighter takes, one idea each, a few words each. Pick one and it replaces scene 6 in LaunchIntro. Sample data. */

/* A. One seat, one price that drops. The saving is felt, not tallied. */
function PriceDrop() {
  const l = L("reformer-9");
  return (
    <div className="flex flex-col items-center gap-10">
      <div className="os-rise relative h-[300px] w-[420px] overflow-hidden rounded-[24px] shadow-[0_24px_50px_rgba(0,10,20,0.18)]" style={d(100)}>
        <Art l={l} />
        <span className="absolute inset-0 bg-gradient-to-t from-black/55 to-black/0" />
        <span className="absolute bottom-5 left-6 text-[17px] font-medium text-white">{l.title}</span>
        <div className="absolute right-5 top-5 flex flex-col items-end">
          <span className="vx-strike relative text-[22px] font-medium text-white/80" style={d(900)}>${l.regular}</span>
          <span className="os-drop mt-1 rounded-full bg-[#99d5ff] px-5 py-1.5 text-[40px] font-semibold leading-none tracking-[-0.02em] text-[#000a14]" style={d(1500)}>${l.price}</span>
        </div>
      </div>
      <Title delay={1900}>Same seat. Neighbor price.</Title>
    </div>
  );
}

/* B. Ask once, it handles it. One plain request, the answers fan out, one gets held. */
function AskOnce() {
  const picks = ["late-set", "reformer-9", "sauna-social"].map(L);
  return (
    <div className="flex flex-col items-center gap-10">
      <div className="os-rise flex h-14 items-center gap-3 rounded-full border border-[#e6e8ea] bg-white pl-6 pr-2 shadow-[0_10px_30px_rgba(0,10,20,0.10)]" style={d(100)}>
        <span className="vx-type overflow-hidden whitespace-nowrap text-[18px]" style={d(400)}>Something fun Thursday after 7</span>
        <span className="grid size-10 place-items-center rounded-full bg-[#000a14] text-white"><svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M7 11.5v-9M3 6.5l4-4 4 4" /></svg></span>
      </div>
      <div className="relative h-[230px] w-[600px]">
        {picks.map((l, i) => (
          <div key={l.id} className="vx-fan absolute left-1/2 top-0 h-[220px] w-[170px] overflow-hidden rounded-[18px] shadow-[0_16px_36px_rgba(0,10,20,0.18)] ring-4 ring-white" style={{ ["--x" as string]: `${(i - 1) * 190}px`, ["--r" as string]: `${(i - 1) * 4}deg`, ...d(1900 + i * 160) }}>
            <Art l={l} small />
            {i === 1 && <span className="os-pop absolute inset-x-3 bottom-3 flex items-center justify-center gap-1.5 rounded-full bg-white py-1.5 text-[13px] font-medium" style={d(3000)}><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-6" /></svg>Held for you</span>}
          </div>
        ))}
      </div>
      <Title delay={3300}>Ask once. It handles the rest.</Title>
    </div>
  );
}

/* C. Your week, filled in. Empty evenings light up with things to do: the return is a fuller life, not a number. */
function WeekFills() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const fill: Record<number, string> = { 1: "late-set", 3: "reformer-9", 4: "supper-club", 6: "sauna-social" };
  return (
    <div className="flex flex-col items-center gap-10">
      <div className="flex gap-3">
        {days.map((day, i) => {
          const id = fill[i];
          return (
            <div key={day} className="os-rise flex flex-col items-center gap-2" style={d(100 + i * 60)}>
              <span className="text-[13px] font-medium text-[#989898]">{day}</span>
              <div className="relative h-[150px] w-[100px] overflow-hidden rounded-[16px] bg-[#f3f4f5]">
                {id && <span className="vx-reveal absolute inset-0" style={d(1100 + Object.keys(fill).indexOf(String(i)) * 420)}><Art l={L(id)} small /></span>}
              </div>
            </div>
          );
        })}
      </div>
      <Title delay={3000}>Your week, filled in.</Title>
    </div>
  );
}

const NightsRow = ({ ids, label, n, at, tone }: { ids: string[]; label: string; n: number; at: number; tone: string }) => (
  <div className="flex items-center gap-5">
    <span className={`w-[150px] text-right text-[15px] ${tone}`}>{label}</span>
    <div className="flex gap-2.5">
      {ids.map((id, i) => (
        <span key={id} className="size-[84px] overflow-hidden rounded-full">
          {i < n ? <span className="os-drop block h-full w-full" style={d(at + i * 220)}><Art l={L(id)} small /></span> : <span className="block h-full w-full rounded-full border-2 border-dashed border-[#e1e4e6]" />}
        </span>
      ))}
    </div>
  </div>
);

/* D. More nights out for the same money. Seats drop into a row; the regular-price row stops at two, yours keeps going. */
function MoreNights() {
  const ids = ["reformer-9", "late-set", "supper-club", "sauna-social"];
  return (
    <div className="flex flex-col items-center gap-10">
      <div className="flex flex-col gap-4">
        <NightsRow ids={ids} label="Same budget, before" n={2} at={300} tone="text-[#989898]" />
        <NightsRow ids={ids} label="With Open Seats" n={4} at={1100} tone="font-medium text-[#000a14]" />
      </div>
      <Title delay={2400}>More nights out. Same budget.</Title>
    </div>
  );
}

const OPTIONS = [
  { key: "A", name: "Price drop", note: "One seat, one price falling to the neighbor price. The saving lands in a second, no math.", El: PriceDrop },
  { key: "B", name: "Ask once", note: "One plain request, three picks fan out, one is held. Shows the concierge's work without a chat log.", El: AskOnce },
  { key: "C", name: "Week fills in", note: "Empty evenings light up. The return is a fuller week, not a dollar figure. Softest and most emotional.", El: WeekFills },
  { key: "D", name: "More nights", note: "Same money buys four nights instead of two. Value as a picture: dashed circles become photos.", El: MoreNights },
];

export default function ValueVariants() {
  const [pick, setPick] = useState(0);
  const [run, setRun] = useState(0);
  const opt = OPTIONS[pick] ?? OPTIONS[0];
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#000a14]">
      <header className="flex items-center justify-between px-8 py-6">
        <Link href="/desktop/onboarding" className="text-[13px] text-[#6b6b6b] underline underline-offset-4">← Back to onboarding</Link>
        <div className="flex gap-1 rounded-full bg-[#f0f0f0] p-1">
          {OPTIONS.map((o, i) => (
            <button key={o.key} onClick={() => { setPick(i); setRun((r) => r + 1); }} className={`h-9 rounded-full px-4 text-[13px] font-medium transition-colors ${i === pick ? "bg-[#000a14] text-white" : "text-[#000a14] hover:bg-[#e6e6e6]"}`}>{o.key} · {o.name}</button>
          ))}
        </div>
        <button onClick={() => setRun((r) => r + 1)} className="h-9 rounded-full bg-[#f0f0f0] px-4 text-[13px] font-medium hover:bg-[#e6e6e6]">Replay</button>
      </header>
      <div key={`${pick}-${run}`} className="flex flex-1 items-center justify-center px-8"><opt.El /></div>
      <p className="mx-auto max-w-[620px] px-8 pb-10 text-center text-[14px] text-[#6b6b6b]"><b className="font-medium text-[#000a14]">{opt.key}. {opt.name}:</b> {opt.note}</p>
    </div>
  );
}
