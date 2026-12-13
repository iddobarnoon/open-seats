"use client";

import Link from "next/link";
import { useState } from "react";
import { Composer, Icon, Wordmark, type Ctx } from "@/components/desktop/Shell";
import { milesOf } from "@/components/desktop/ExperienceFeed";
import { LISTINGS, pointsFor, type Listing } from "@/lib/listings";

/* Concierge answers, Editorial style, round 3 (Kaya, Dec 13).
   - Price is a Points / Cash toggle on each card, so every experience can be paid its own way.
   - No swap button.
   - The bell (make this a context node) sits in the photo's bottom-right corner instead of the top.
   - Every card has a photo: the prototype's own six, plus two free Unsplash placeholders for pottery and tufting.
   - Merchants get a profile picture. These are placeholder logo marks, not real brands.
   Each card holds on its own; its bell attaches it to the composer to start a narrower request.
   Sample data only; Hold changes its label and books nothing. */

const UNSPLASH = (id: string) => `https://images.unsplash.com/${id}?w=900&q=80&fm=jpg&fit=crop`;
const PHOTO: Record<string, string> = {
  "wheel-101": UNSPLASH("photo-1794208936282-b62c8e6082ba"), // Unsplash RSyOqlAeR48, hands on a pottery wheel
  "tuft-rug": UNSPLASH("photo-1603321582010-d342bd5a2e07"), // Unsplash 4SMba1o8DKY, pink and purple knit textiles
};
const photoOf = (l: Listing) => PHOTO[l.id] ?? l.image;
const POOL = LISTINGS.filter((l) => photoOf(l));
const by = (id: string) => LISTINGS.find((l) => l.id === id) as Listing;
const TIME: Record<string, string> = { "reformer-9": "7:00 PM", "wheel-101": "7:30 PM", "late-set": "9:30 PM", "sauna-social": "9:00 PM", "book-talk": "7:00 PM", "supper-club": "7:00 PM", "tuft-rug": "6:00 PM", "ramen-class": "2:00 PM" };

/* Placeholder merchant profile pictures: a simple mark on a tone that fits the place. */
const MARK: Record<string, [string, string, string]> = {
  "Kiln & Co.": ["#c9a27e", "#fff", "K&"], "Third Rail": ["#000a14", "#99d5ff", "3R"], "Still Point Pilates": ["#b73a32", "#fff", "SP"],
  "Bathhouse Row": ["#8a4b1f", "#f3d9b8", "BR"], "Table Nine": ["#f1ece3", "#000a14", "T9"], "Loop Studio": ["#d98cc0", "#fff", "LS"],
  "Kitchen 47": ["#1f3d2b", "#f5e6c8", "47"], "Word on Bedford": ["#e9e2d0", "#3b2f22", "W"],
};
function Avatar({ merchant, size = 28 }: { merchant: string; size?: number }) {
  const [bg, fg, m] = MARK[merchant] ?? ["#e1e4e6", "#000a14", merchant[0] ?? "?"];
  return <span className="grid shrink-0 place-items-center rounded-full text-[11px] font-semibold tracking-[-0.02em] ring-1 ring-black/5" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.38 }}>{m}</span>;
}
function Photo({ l }: { l: Listing }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={photoOf(l)} alt="" className="h-full w-full object-cover" />;
}

function PayToggle({ l }: { l: Listing }) {
  const [cash, setCash] = useState(false);
  if (l.price === 0) return <span className="rounded-full bg-[#99d5ff] px-3 py-1 text-[13px] font-semibold">Free</span>;
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="inline-flex h-8 rounded-full bg-[#f0f1f2] p-0.5 text-[12.5px] font-medium">
        <button onClick={() => setCash(false)} className={`rounded-full px-2.5 transition-colors ${!cash ? "bg-[#99d5ff]" : "text-[#6b6b6b]"}`}>Points</button>
        <button onClick={() => setCash(true)} className={`rounded-full px-2.5 transition-colors ${cash ? "bg-white shadow-sm" : "text-[#6b6b6b]"}`}>Cash</button>
      </span>
      <span className="text-[15px] font-medium tabular-nums">{cash ? `$${l.price}` : `${pointsFor(l.price).toLocaleString()} pts`}</span>
      {cash && l.regular && <span className="text-[12.5px] text-[#989898] line-through">${l.regular}</span>}
    </span>
  );
}

function Card({ id, onAsk, asking }: { id: string; onAsk: () => void; asking: boolean }) {
  const l = by(id);
  const [held, setHeld] = useState(false);
  return (
    <div className="os-rise">
      <div className={`relative h-[240px] overflow-hidden rounded-[6px] ring-2 ring-offset-2 transition ${asking ? "ring-[#99d5ff]" : "ring-transparent"}`}>
        <Photo l={l} />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-medium tabular-nums">{TIME[id]}</span>
        <button onClick={onAsk} aria-label="Ask the concierge about this" title="Ask the concierge about this" className={`absolute bottom-3 right-3 grid size-9 place-items-center rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.18)] backdrop-blur transition-transform hover:scale-105 active:scale-95 ${asking ? "bg-[#99d5ff]" : "bg-white/90"}`}><Icon name="bell" size={16} /></button>
      </div>
      <p className="mt-3 text-[17px] font-medium">{l.title}</p>
      <p className="mt-1.5 flex items-center gap-2 text-[13.5px] text-[#6b6b6b]"><Avatar merchant={l.merchant} size={22} /><span className="font-medium text-[#000a14]">{l.merchant}</span> · {milesOf(l)} mi</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <PayToggle l={l} />
        <button onClick={() => setHeld(!held)} className={`h-9 shrink-0 rounded-full px-4 text-[13px] font-medium transition-colors ${held ? "bg-[#e6f4ff] text-[#000a14]" : "bg-[#000a14] text-white"}`}>{held ? "Held · not paid" : "Hold"}</button>
      </div>
    </div>
  );
}

const REFINE: [string, (ctx: Listing) => Listing[]][] = [
  ["Like this, but cheaper", (c) => POOL.filter((l) => l.id !== c.id && l.price < c.price).sort((a, b) => b.price - a.price)],
  ["Same night, different vibe", (c) => POOL.filter((l) => l.id !== c.id && l.category !== c.category && Math.abs(l.startsIn - c.startsIn) < 12)],
  ["Closer to home", (c) => POOL.filter((l) => l.id !== c.id && milesOf(l) < milesOf(c)).sort((a, b) => milesOf(a) - milesOf(b))],
];
type Turn = { ask: string; ctx?: string; ids: string[] };

export default function ConciergeEditorial() {
  const [ctx, setCtx] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const ctxL = ctx ? by(ctx) : null;
  const ctxPhoto = ctxL ? photoOf(ctxL) : undefined;
  const ctxNode: Ctx | null = ctxL ? { title: ctxL.title, place: ctxL.merchant, ...(ctxPhoto ? { img: ctxPhoto } : { glyph: "🎟️" }) } : null;
  const refine = (label: string, fn?: (c: Listing) => Listing[]) => {
    if (!ctxL) return;
    const ids = (fn ? fn(ctxL) : POOL.filter((l) => l.id !== ctxL.id)).slice(0, 2).map((l) => l.id);
    setTurns((t) => [...t, { ask: label, ctx: ctxL.id, ids }]);
    setCtx(null); setText("");
  };
  const askBtn = (id: string) => () => setCtx(ctx === id ? null : id);

  return (
    <div className="min-h-screen bg-white pb-48 text-[#000a14]">
      <header className="flex items-center justify-between px-8 py-6"><Link href="/desktop"><Wordmark /></Link><span className="text-[13px] text-[#6b6b6b]">Exploration · Concierge answers, Editorial</span></header>
      <main className="mx-auto max-w-[760px] px-8">
        <div className="flex justify-end"><p className="rounded-[18px] rounded-br-[6px] bg-[#000a14] px-4 py-2.5 text-[14.5px] text-white">Date night Friday, under $80 each</p></div>
        <div className="mt-6">
          <p className="text-[34px] font-normal leading-[1.12] tracking-[-0.02em]">Two picks for Friday.</p>
          <p className="mt-2 text-[15px] text-[#6b6b6b]">Make something, then music. Hold either one, or tap the bell to look for something close to it.</p>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-5">
          {["wheel-101", "late-set"].map((id) => <Card key={id} id={id} asking={ctx === id} onAsk={askBtn(id)} />)}
        </div>

        {turns.map((t, ti) => (
          <div key={ti} className="mt-12">
            <div className="flex flex-col items-end gap-1.5">
              {t.ctx && <span className="flex items-center gap-2 rounded-[12px] border border-[#e1e3e4] p-1.5 pr-3 text-[12.5px]"><span className="size-7 overflow-hidden rounded-[6px]"><Photo l={by(t.ctx)} /></span>{by(t.ctx).merchant}</span>}
              <p className="rounded-[18px] rounded-br-[6px] bg-[#000a14] px-4 py-2.5 text-[14.5px] text-white">{t.ask}</p>
            </div>
            <p className="mt-6 text-[26px] font-normal leading-[1.15] tracking-[-0.02em]">{t.ids.length ? `${t.ids.length === 1 ? "One" : "Two"} close to ${t.ctx ? by(t.ctx).merchant : "that"}.` : "Nothing closer right now."}</p>
            <div className="mt-5 grid grid-cols-2 gap-5">{t.ids.map((id) => <Card key={id} id={id} asking={ctx === id} onAsk={askBtn(id)} />)}</div>
          </div>
        ))}
      </main>

      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-white via-white to-transparent pb-6 pt-10">
        <div className="mx-auto max-w-[760px] px-8">
          {ctxL && (
            <div className="os-rise mb-3 flex flex-wrap gap-2">
              {REFINE.map(([label, fn]) => <button key={label} onClick={() => refine(label, fn)} className="h-9 rounded-full border border-[#e1e4e6] bg-white px-3.5 text-[13.5px] font-medium hover:border-[#8f9294]">{label}</button>)}
            </div>
          )}
          <Composer value={text} onChange={setText} onSend={() => text.trim() && refine(text.trim())} context={ctxNode} onClearContext={() => setCtx(null)} placeholder="Ask anything, or tap a bell above" />
        </div>
      </div>
    </div>
  );
}
