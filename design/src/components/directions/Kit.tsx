"use client";

import { useState } from "react";
import { Art } from "@/components/SeatCard";
import { Starts, useCountdown } from "@/components/concierge/Replies";
import { listingBy, pointsFor, type Listing } from "@/lib/listings";

/* Shared pieces for the three concierge directions (Kaya, Dec 12: "can we start coming up with a few directions on a
   local host thing please and log it on a desk like system"). Grounded in what Kaya flagged in Bilt's concierge
   today (walls of text, every action leaves the chat, no way to refine) and what she liked in ChatGPT (rich cards,
   inline time slots, one question as a form, a map that opens up) and Jade ("Why I created this post"). */

/* Same sample seats as the rest of the app, with start times pulled into tonight so every direction tells the same
   "tonight near home" story. */
const TONIGHT: Record<string, number> = { "reformer-9": 3, "wheel-101": 3.5, "sauna-social": 5 };
export const L = (id: string) => {
  const l = listingBy(id) as Listing;
  return id in TONIGHT ? { ...l, startsIn: TONIGHT[id] } : l;
};

/* The screen: a fixed column inside the phone frame. The thread scrolls; the composer and anything pinned sit at
   the bottom; sheets cover the screen without leaving it. */
export function Shell({ title, children, pinned, sheet }: { title: string; children: React.ReactNode; pinned?: React.ReactNode; sheet?: React.ReactNode }) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex flex-none items-center justify-between px-4 pb-2 pt-1">
        <span className="flex gap-2">
          <IconBtn label="Expand"><path d="M4 9V4h5M16 11v5h-5" /></IconBtn>
          <IconBtn label="History"><path d="M5 6h10M5 10h10M5 14h10" /></IconBtn>
        </span>
        <span className="rounded-full bg-soft px-3 py-1.5 text-[12px] font-medium text-ink-2">{title}</span>
      </header>
      <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 [&>*]:shrink-0">{children}</div>
      <div className="flex flex-none flex-col gap-2 bg-bg px-3 pb-6 pt-2">
        {pinned}
        <div className="flex h-14 items-center gap-3 rounded-full bg-white pl-2 pr-4 text-[16px] text-ink-3 shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_6px_20px_rgba(0,0,0,0.06)]">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-soft text-[22px] leading-none text-ink">+</span>
          <span className="flex-1">Ask anything…</span>
          <svg viewBox="0 0 20 20" className="h-5 w-5 text-ink" fill="currentColor"><rect x="7" y="2" width="6" height="11" rx="3" /><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v3" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
        </div>
      </div>
      {sheet}
    </div>
  );
}

function IconBtn({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span aria-label={label} className="grid h-9 w-9 place-items-center rounded-full bg-soft">
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{children}</svg>
    </span>
  );
}

/* Bilt's chat: your message is a black pill, the concierge answers in plain text, 16px. */
export const You = ({ children }: { children: React.ReactNode }) => (
  <div className="max-w-[82%] self-end rounded-[24px] bg-ink px-5 py-3 text-[16px] leading-[1.35] text-white">{children}</div>
);
export const Say = ({ children }: { children: React.ReactNode }) => <div className="text-[16px] leading-[1.5]">{children}</div>;

/* Bilt's listing anatomy (bilt.com/rewards/experiences): meta row with icons at 12px gray, a one-line description in
   serif italic, "5,000 pts or $75.00" at 18px, a gray bell button that asks the concierge, and a filled pill for the
   time (gold on Bilt exclusive, black elsewhere). */
export function Meta({ items }: { items: { icon: "pin" | "tag" | "cal" | "clock"; text: string }[] }) {
  const d = { pin: "M10 18s5-5.2 5-9a5 5 0 0 0-10 0c0 3.8 5 9 5 9Zm0-7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z", tag: "M3 4h6l8 8-6 6-8-8V4Zm4 3.2a1 1 0 1 0 0-.1", cal: "M4 6h12v10H4zM4 9h12M7 4v3M13 4v3", clock: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 6v4l3 2" };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2">
      {items.map((i) => (
        <span key={i.text} className="flex items-center gap-1">
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d={d[i.icon]} /></svg>
          {i.text}
        </span>
      ))}
    </div>
  );
}
export const Serif = ({ children }: { children: React.ReactNode }) => <p className="font-serif text-[15px] italic leading-snug text-ink">{children}</p>;
export const Bell = () => (
  <span aria-label="Ask concierge" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-soft">
    <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="currentColor"><path d="M10 4.5a6 6 0 0 0-6 6V13h12v-2.5a6 6 0 0 0-6-6ZM3 14h14v1.5H3zM9 3h2v1.5H9z" /></svg>
  </span>
);
export function TimeBtn({ children, gold, onClick, ghost }: { children: React.ReactNode; gold?: boolean; ghost?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`h-10 flex-1 whitespace-nowrap rounded-full px-4 text-[14px] font-medium ${ghost ? "bg-soft text-ink" : gold ? "bg-gold text-white" : "bg-ink text-white"}`}>
      {children}
    </button>
  );
}
/* Wallet-style reassurance line under a primary action. */
export const Reassure = ({ children }: { children: React.ReactNode }) => <p className="text-center text-[13px] font-medium text-good">{children}</p>;
export const LastMinute = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 self-start rounded-full border-[1.5px] border-gold-line px-2.5 py-0.5 text-[12px] font-medium text-gold">{children}</span>
);
export const Status = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center gap-2 text-[12.5px] text-ink-3"><i className="h-1.5 w-1.5 rounded-full bg-good" />{children}</div>
);

export function Chips({ options, picked, onPick, multi }: { options: string[]; picked?: string[]; onPick?: (o: string) => void; multi?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = picked?.includes(o);
        return (
          <button key={o} onClick={() => onPick?.(o)} className={`h-9 rounded-full border px-3.5 text-[14px] font-medium transition-colors ${on ? "border-transparent bg-[#e6e8eb] text-[#000a14]" : "border-[#e1e4e6] bg-white text-[#000a14] hover:border-[#b3b7bb]"}`}>
            {multi && on ? "✓ " : ""}{o}
          </button>
        );
      })}
    </div>
  );
}

/* "Why you're seeing this" (from Jade's "Why I created this post"): hidden behind an (i), one sentence that quotes
   the member's own words, and the controls to correct it. */
export function Why({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="text-[12.5px]">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 text-ink-3">
        <span className="grid h-4 w-4 place-items-center rounded-full border border-current text-[10px] font-semibold">i</span>
        Why you&rsquo;re seeing this
      </button>
      {open && (
        <div className="mt-2 rounded-[16px] bg-info p-3">
          <p className="flex gap-2 text-[13.5px] text-ink"><span aria-hidden>✦</span><span>{text}</span></p>
          <div className="mt-2 flex gap-3 text-ink"><span>Edit watch</span><span>Fewer like this</span><span>Pause</span></div>
        </div>
      )}
    </div>
  );
}

export function Countdown({ minutes }: { minutes: number }) {
  const left = useCountdown(minutes / 60);
  return <span className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

/* The slim bar above the composer while a seat is held: the urgent part never scrolls away. */
export function HoldBar({ id, qty, onCancel }: { id: string; qty: number; onCancel: () => void }) {
  const l = L(id);
  return (
    <div className="flex items-center gap-3 rounded-[12px] bg-ink px-3 py-2.5 text-white">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold">{l.merchant} · {qty} held</div>
        <div className="text-[12px] text-white/60">Held · not paid yet · <Countdown minutes={10} /> left</div>
      </div>
      <button className="h-8 rounded-full bg-white px-3 text-[12.5px] font-medium text-ink">Review held order</button>
      <button onClick={onCancel} aria-label="Cancel hold" className="text-[18px] text-white/60">×</button>
    </div>
  );
}

export const Thumb = ({ l, className = "" }: { l: Listing; className?: string }) => (
  <span className={`block shrink-0 overflow-hidden rounded-[12px] ${className}`}><Art l={l} small /></span>
);

export const price = (l: Listing) => (l.price === 0 ? "Free" : `${pointsFor(l.price).toLocaleString()} pts or $${l.price.toFixed(2)}`);
export { Starts };
