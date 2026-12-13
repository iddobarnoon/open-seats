"use client";

import { useState } from "react";
import { Icon } from "@/components/desktop/Shell";
import { Art } from "@/components/SeatCard";
import { pointsFor, type Listing } from "@/lib/listings";

/* Six experience-card variants for comparison. Sample data only: times, distances and "why this" reasons are made
   up for the mockup, like the rest of the prototype. Nothing here implies a hold charges anything: the price shown
   is what the seat costs at checkout. */

/* Same stand-in lookups the feed uses (ExperienceFeed.tsx), copied so this page doesn't depend on its internals. */
const MILES: Record<string, string> = { Greenpoint: "0.3 mi", "Fort Greene": "0.6 mi", Williamsburg: "0.8 mi", "Clinton Hill": "0.5 mi", Bushwick: "1.1 mi", "East Village": "1.4 mi", "Lower East Side": "1.2 mi", Chinatown: "1.6 mi", Harlem: "6.2 mi" };
const TIME: Record<string, string> = { "reformer-9": "7:00 PM", "wheel-101": "7:30 PM", "late-set": "9:30 PM", "sauna-social": "9:00 PM", "open-mic": "8:00 PM", "book-talk": "7:00 PM", "supper-club": "7:00 PM", "tuft-rug": "6:00 PM", "ramen-class": "2:00 PM", salsa: "7:00 PM" };
/* Sample concierge reasons; in the product these come from the concierge, grounded in the member's own activity. */
export const WHY: Record<string, string> = {
  "wheel-101": "Because you saved two pottery classes",
  "late-set": "You asked for live music on weeknights",
  "open-mic": "Free, and you asked for something cheap tonight",
  "reformer-9": "You booked reformer twice last month",
};

const when = (l: Listing) => (l.startsIn < 12 ? "Tonight" : l.startsIn < 36 ? "Tomorrow" : "This week");
const time = (l: Listing) => TIME[l.id] ?? "";
const miles = (l: Listing) => MILES[l.neighborhood] ?? "1 mi";
const cash = (l: Listing) => (l.price ? `$${l.price}` : "Free");
const pts = (l: Listing) => (l.price ? `or ${pointsFor(l.price).toLocaleString()} pts` : "Free entry");
/* static, so server and client render the same text */
const countdown = (l: Listing) => {
  const h = Math.floor(l.startsIn);
  const m = Math.round((l.startsIn - h) * 60);
  return h ? `in ${h}h${m ? ` ${m}m` : ""}` : `in ${m} min`;
};
/* seats left only when the source gives a count, and only when it's low enough to matter */
const seatsLeft = (l: Listing) => (l.seats !== undefined && l.seats <= 5 ? `${l.seats} left` : null);

const shadow = "shadow-[0_1px_2px_rgba(0,0,0,0.06),0_0_0_1px_#eceff1]";

/* Every card can be sent to the concierge chat as context: the same small round bell everywhere. Not wired up. */
export function ConciergeBell({ size = 36, onPhoto }: { size?: number; onPhoto?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Send to concierge"
      title="Send to concierge"
      className={`grid shrink-0 place-items-center rounded-full text-[#000a14] transition-colors ${onPhoto ? "bg-[#f0f0f0]/95 hover:bg-white" : "bg-[#f0f0f0] hover:bg-[#e6e6e6]"}`}
      style={{ width: size, height: size }}
    >
      <Icon name="bell" size={size * 0.5} />
    </button>
  );
}

function Heart() {
  const [fav, setFav] = useState(false);
  return (
    <button onClick={() => setFav(!fav)} aria-label={fav ? "Unsave" : "Save"} className={`mt-0.5 shrink-0 ${fav ? "text-[#c0392b]" : "text-[#6b6b6b]"}`}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>
    </button>
  );
}

const HoldBtn = ({ className = "" }: { className?: string }) => (
  <button type="button" className={`grid h-10 place-items-center rounded-full bg-[#000a14] px-5 text-[14px] font-medium text-white ${className}`}>Hold a seat</button>
);

/* A: the current feed card, recreated (ExperienceFeed's Card isn't exported). Bell added next to the CTA. */
export function CardA({ l, tag }: { l: Listing; tag?: string }) {
  return (
    <article className={`flex w-[330px] shrink-0 flex-col overflow-hidden rounded-[20px] bg-white ${shadow}`}>
      <div className="relative m-1.5 h-[176px] overflow-hidden rounded-[16px]">
        <Art l={l} small />
        {tag && <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1 text-[13px] font-medium text-[#000a14]">{tag}</span>}
        {l.id === "wheel-101" && <span className="absolute right-3 top-3 rounded-full bg-[#99d5ff] px-3 py-1 text-[12px] font-medium">Neighbors first</span>}
        <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-full bg-white text-[13px] font-semibold shadow-[0_2px_6px_rgba(0,0,0,0.15)]">{l.merchant.split(" ").filter((w) => /^[A-Za-z0-9]/.test(w)).map((w) => w[0]).join("").slice(0, 2)}</span>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-2 pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><p className="truncate text-[16px] font-medium">{l.merchant} · {l.neighborhood}</p><p className="truncate text-[14px] text-[#000a14]">{l.title}</p></div>
          <Heart />
        </div>
        <p className="mt-1 text-[13.5px] text-[#6b6b6b]">{when(l)} {time(l)} <span className="mx-1.5 text-[#d0d3d6]">|</span> {miles(l)}</p>
      </div>
      <div className="mx-4 border-t border-dashed border-[#e1e4e6]" />
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-[12.5px] text-[#6b6b6b]">{pts(l)}</span>
        <span className="flex items-baseline gap-2">{l.regular && l.price > 0 && <span className="text-[14px] text-[#8f9294] line-through">${l.regular}</span>}<span className="text-[18px] font-semibold">{cash(l)}</span></span>
      </div>
      <div className="mx-4 mb-4 flex gap-2"><HoldBtn className="flex-1" /><ConciergeBell size={40} /></div>
    </article>
  );
}

/* B: compact ticket row for scanning a long list. */
export function CardB({ l }: { l: Listing }) {
  const left = seatsLeft(l);
  return (
    <article className={`flex w-full items-center gap-3 rounded-[16px] bg-white p-2 pr-3 ${shadow}`}>
      <div className="size-16 shrink-0 overflow-hidden rounded-[12px]"><Art l={l} small /></div>
      <div className="w-[64px] shrink-0 border-r border-dashed border-[#e1e4e6] pr-2 text-center">
        <p className="text-[11px] uppercase tracking-wide text-[#6b6b6b]">{when(l)}</p>
        <p className="text-[15px] font-semibold leading-tight">{time(l).replace(" PM", "")}<span className="text-[11px] font-medium"> PM</span></p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{l.title}</p>
        <p className="truncate text-[13px] text-[#6b6b6b]">{l.merchant} · {l.neighborhood} · {miles(l)}{left && <span className="text-[#000a14]"> · {left}</span>}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[16px] font-semibold">{cash(l)}</p>
        {l.price > 0 && <p className="text-[11.5px] text-[#6b6b6b]">{pointsFor(l.price).toLocaleString()} pts</p>}
      </div>
      <ConciergeBell size={32} />
    </article>
  );
}

/* C: image-led, info on the photo. */
export function CardC({ l }: { l: Listing }) {
  const left = seatsLeft(l);
  return (
    <article className="relative h-[360px] w-[270px] shrink-0 overflow-hidden rounded-[20px] bg-[#000a14] text-white">
      <div className="absolute inset-0"><Art l={l} /></div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
      <div className="absolute left-3 right-3 top-3 flex items-start justify-between">
        <span className="rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-[#000a14]">{when(l)} {time(l)}</span>
        <ConciergeBell size={34} onPhoto />
      </div>
      <div className="absolute inset-x-0 bottom-0 p-4">
        <p className="text-[12.5px] text-white/75">{l.merchant} · {l.neighborhood} · {miles(l)}</p>
        <p className="mt-0.5 text-[20px] font-medium leading-[1.2]">{l.title}</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <div>
            <p className="flex items-baseline gap-2"><span className="text-[18px] font-semibold">{cash(l)}</span>{l.regular && l.price > 0 && <span className="text-[13px] text-white/60 line-through">${l.regular}</span>}</p>
            <p className="text-[12px] text-white/70">{l.price ? pts(l) : "Free entry"}{left && ` · ${left}`}</p>
          </div>
          <button type="button" className="h-10 shrink-0 rounded-full bg-white px-4 text-[14px] font-medium text-[#000a14]">Hold a seat</button>
        </div>
      </div>
    </article>
  );
}

/* D: concierge pick, led by the one-line reason. */
export function CardD({ l }: { l: Listing }) {
  const left = seatsLeft(l);
  return (
    <article className={`flex w-[330px] shrink-0 flex-col rounded-[20px] bg-white p-1.5 ${shadow}`}>
      <div className="flex items-center gap-2 rounded-[14px] bg-[#f0f7fe] px-3 py-2.5">
        <span className="size-2 shrink-0 rounded-full bg-[#99d5ff]" />
        <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-[#000a14]">{WHY[l.id] ?? "Matches what you asked for"}</p>
        <ConciergeBell size={30} />
      </div>
      <div className="flex gap-3 p-2.5">
        <div className="size-[84px] shrink-0 overflow-hidden rounded-[12px]"><Art l={l} small /></div>
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-medium leading-snug">{l.title}</p>
          <p className="mt-0.5 truncate text-[13px] text-[#6b6b6b]">{l.merchant} · {l.neighborhood}</p>
          <p className="mt-0.5 text-[13px] text-[#6b6b6b]">{when(l)} {time(l)} · {miles(l)}{left && <span className="text-[#000a14]"> · {left}</span>}</p>
        </div>
      </div>
      <div className="flex items-center justify-between px-2.5 pb-2.5">
        <div><p className="text-[17px] font-semibold">{cash(l)}</p>{l.price > 0 && <p className="text-[12px] text-[#6b6b6b]">{pts(l)}</p>}</div>
        <HoldBtn />
      </div>
    </article>
  );
}

/* E: time-first, for "tonight" rows. */
export function CardE({ l }: { l: Listing }) {
  const left = seatsLeft(l);
  const [hm, ampm] = time(l).split(" ");
  return (
    <article className={`flex w-[330px] shrink-0 overflow-hidden rounded-[20px] bg-white ${shadow}`}>
      <div className="flex w-[104px] shrink-0 flex-col justify-between bg-[#000a14] p-3.5 text-white">
        <p className="text-[11.5px] uppercase tracking-[0.12em] text-white/60">{when(l)}</p>
        <p><span className="text-[30px] font-semibold leading-none tracking-[-0.02em]">{hm}</span><span className="ml-1 text-[12px] text-white/70">{ampm}</span></p>
        <p className="whitespace-nowrap text-[12px] font-medium text-[#99d5ff]">{countdown(l)}</p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><p className="text-[15px] font-medium leading-snug">{l.title}</p><p className="mt-0.5 truncate text-[12.5px] text-[#6b6b6b]">{l.merchant} · {l.neighborhood} · {miles(l)}</p></div>
          <ConciergeBell size={30} />
        </div>
        <div className="mt-auto flex items-end justify-between pt-3">
          <div><p className="text-[16px] font-semibold">{cash(l)}</p><p className="text-[11.5px] text-[#6b6b6b]">{l.price ? `${pointsFor(l.price).toLocaleString()} pts` : "Free entry"}{left && ` · ${left}`}</p></div>
          <button type="button" className="h-9 rounded-full bg-[#000a14] px-4 text-[13px] font-medium text-white">Hold a seat</button>
        </div>
      </div>
    </article>
  );
}

/* F: minimal. Title, time, price, nothing else (plus the bell). */
export function CardF({ l }: { l: Listing }) {
  return (
    <article className="flex w-[260px] shrink-0 items-center gap-3 rounded-[16px] bg-[#f8f8f8] px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{l.title}</p>
        <p className="mt-0.5 text-[13px] text-[#6b6b6b]">{when(l)} {time(l)} · <span className="font-medium text-[#000a14]">{cash(l)}</span></p>
      </div>
      <ConciergeBell size={32} />
    </article>
  );
}
