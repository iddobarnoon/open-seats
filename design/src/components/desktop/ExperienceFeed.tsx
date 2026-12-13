"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { RoundBtn } from "@/components/desktop/Shell";
import { L } from "@/components/directions/Kit";
import { Art } from "@/components/SeatCard";
import { PledgeCard } from "@/components/PledgeCard";
import { LISTINGS, pointsFor, type Listing } from "@/lib/listings";

/* The experiences feed, now part of the Neighborhood page (Kaya, Dec 12: "combine this page and the standard
   neighborhood page ... benefits at the top, and then underneath the different categories"). Big visual categories,
   then rows you scroll sideways. Distances and counts are sample data. */

const CATS: { key: string; label: string; bg: string; match: (l: Listing) => boolean }[] = [
  { key: "tonight", label: "Tonight", bg: "linear-gradient(135deg,#3a4a6b,#0d1526)", match: (l) => l.startsIn < 12 },
  { key: "make", label: "Make", bg: "linear-gradient(135deg,#d9c3a5,#8a6a48)", match: (l) => ["Pottery", "Tufting", "Cooking"].includes(l.category) },
  { key: "move", label: "Move", bg: "url(/img/pilates.webp) center/cover", match: (l) => ["Fitness", "Dance"].includes(l.category) },
  { key: "unwind", label: "Wind down", bg: "url(/img/sauna.webp) center/cover", match: (l) => l.category === "Wellness" },
  { key: "shows", label: "Shows", bg: "url(/img/gig.webp) center/cover", match: (l) => ["Music", "Comedy", "Talks"].includes(l.category) },
  { key: "eat", label: "Eat together", bg: "url(/img/supper.webp) center/cover", match: (l) => ["Social", "Cooking"].includes(l.category) },
  { key: "free", label: "Free", bg: "url(/img/bookstore.webp) center/cover", match: (l) => l.price === 0 },
];
const MILES: Record<string, string> = { Greenpoint: "0.3 mi", "Fort Greene": "0.6 mi", Williamsburg: "0.8 mi", "Clinton Hill": "0.5 mi", Bushwick: "1.1 mi", "East Village": "1.4 mi", "Lower East Side": "1.2 mi", Chinatown: "1.6 mi", Harlem: "6.2 mi" };
const when = (l: Listing) => (l.startsIn < 12 ? "Tonight" : l.startsIn < 36 ? "Tomorrow" : "This week");
const TIME: Record<string, string> = { "reformer-9": "7:00 PM", "wheel-101": "7:30 PM", "late-set": "9:30 PM", "sauna-social": "9:00 PM", "open-mic": "8:00 PM", "book-talk": "7:00 PM", "supper-club": "7:00 PM", "tuft-rug": "6:00 PM", "ramen-class": "2:00 PM", salsa: "7:00 PM" };

function Card({ l, tag, tone = "white" }: { l: Listing; tag?: string; tone?: "white" | "gold" | "sky" }) {
  const [fav, setFav] = useState(false);
  const tagCls = tone === "gold" ? "bg-[#f6efe2] text-[#5e4100]" : tone === "sky" ? "bg-[#99d5ff] text-[#000a14]" : "bg-white text-[#000a14]";
  return (
    <article className="flex w-[330px] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06),0_0_0_1px_#eceff1]">
      <div className="relative m-1.5 h-[176px] overflow-hidden rounded-[16px]">
        <Art l={l} small />
        {tag && <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[13px] font-medium ${tagCls}`}>{tag}</span>}
        {l.id === "wheel-101" && <span className="absolute right-3 top-3 rounded-full bg-[#99d5ff] px-3 py-1 text-[12px] font-medium">Neighbors first</span>}
        <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-full bg-white text-[13px] font-semibold shadow-[0_2px_6px_rgba(0,0,0,0.15)]">{l.merchant.split(" ").filter((w) => /^[A-Za-z0-9]/.test(w)).map((w) => w[0]).join("").slice(0, 2)}</span>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-2 pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><p className="truncate text-[16px] font-medium">{l.merchant} · {l.neighborhood}</p><p className="truncate text-[14px] text-[#000a14]">{l.title}</p></div>
          <button onClick={() => setFav(!fav)} aria-label={fav ? "Unsave" : "Save"} className={`mt-0.5 shrink-0 ${fav ? "text-[#c0392b]" : "text-[#6b6b6b]"}`}><svg viewBox="0 0 24 24" width="22" height="22" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg></button>
        </div>
        <p className="mt-1 text-[13.5px] text-[#6b6b6b]">{when(l)} {TIME[l.id] ?? ""} <span className="mx-1.5 text-[#d0d3d6]">|</span> {MILES[l.neighborhood] ?? "1 mi"}</p>
      </div>
      <div className="mx-4 border-t border-dashed border-[#e1e4e6]" />
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-[12.5px] text-[#6b6b6b]">{l.price ? `or ${pointsFor(l.price).toLocaleString()} pts` : "Free entry"}</span>
        <span className="flex items-baseline gap-2">{l.regular && l.price > 0 && <span className="text-[14px] text-[#8f9294] line-through">${l.regular}</span>}<span className="text-[18px] font-semibold">{l.price ? `$${l.price}` : "Free"}</span></span>
      </div>
      <Link href={`/desktop/chat?q=${encodeURIComponent(`Tell me about ${l.title}`)}`} className="mx-4 mb-4 grid h-10 place-items-center rounded-full bg-[#000a14] text-[14px] font-medium text-white">Hold a seat</Link>
    </article>
  );
}

function Row({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="mt-9">
      <div className="flex items-end justify-between">
        <div><h2 className="text-[21px] font-medium leading-[28px]">{title}</h2>{sub && <p className="mt-0.5 text-[14px] text-[#6b6b6b]">{sub}</p>}</div>
        <div className="flex gap-2"><RoundBtn icon="left" label="Scroll left" size={40} onClick={() => ref.current?.scrollBy({ left: -360, behavior: "smooth" })} /><RoundBtn icon="right" label="Scroll right" size={40} onClick={() => ref.current?.scrollBy({ left: 360, behavior: "smooth" })} /></div>
      </div>
      <div ref={ref} className="no-scrollbar -mx-1 mt-4 flex snap-x gap-4 overflow-x-auto px-1 pb-2">{children}</div>
    </section>
  );
}

export function ExperienceFeed({ cat, setCat, where }: { cat: string | null; setCat: (c: string | null) => void; where: "home" | "now" }) {
  const all = LISTINGS.map((l) => L(l.id));
  const active = CATS.find((c) => c.key === cat);
  const pool = active ? all.filter(active.match) : all;
  const top = [...pool].sort((a, b) => (a.source === "partner" ? -1 : 1) - (b.source === "partner" ? -1 : 1));
  const soon = pool.filter((l) => l.startsIn < 12).sort((a, b) => a.startsIn - b.startsIn);
  const covered = pool.filter((l) => l.price > 0 && l.price <= 40);
  const later = pool.filter((l) => l.startsIn >= 12);
  return (
    <div id="explore">
      <h2 className="text-[21px] font-medium leading-[28px]">Explore near {where === "home" ? "home" : "you"}</h2>
      <p className="mt-[7px] text-[15px] text-[#6b6b6b]">Classes, workshops and nights out with open seats</p>
      <div className="no-scrollbar -mx-1.5 mt-4 flex gap-5 overflow-x-auto px-1.5 pb-1 pt-2">
        {CATS.map((c) => {
          const on = cat === c.key;
          return (
            <button key={c.key} onClick={() => setCat(on ? null : c.key)} className="group flex w-[92px] shrink-0 flex-col items-center gap-2.5 outline-none focus:outline-none">
              <span className={`relative size-[84px] overflow-hidden rounded-full transition-all ${on ? "ring-[3px] ring-[#99d5ff] ring-offset-[3px]" : cat ? "opacity-50 group-hover:opacity-100" : "group-hover:scale-[1.04]"}`} style={{ background: c.bg }}>
                {c.key === "tonight" && <span className="absolute inset-0 grid place-items-center text-white"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg></span>}
                {c.key === "make" && <span className="absolute inset-0 grid place-items-center text-white/90"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M7 9h10l-1.5 10h-7ZM6 9c0-2 2-3 6-3s6 1 6 3" /></svg></span>}
              </span>
              <span className={`text-[14px] ${on ? "font-semibold" : "font-medium"}`}>{c.label}</span>
            </button>
          );
        })}
      </div>
      {active && <p className="mt-4 text-[14px] text-[#6b6b6b]">Showing {active.label.toLowerCase()} near {where === "home" ? "home" : "you"}. <button onClick={() => setCat(null)} className="font-medium text-[#000a14] underline underline-offset-4">Show everything</button></p>}

      {top.length > 0 && <Row title="Top picks near you" sub="Bilt partners first">{top.map((l, i) => <Card key={l.id} l={l} tag={i === 0 ? "Popular" : l.source === "partner" ? "Bilt partner" : undefined} />)}</Row>}
      {soon.length > 0 && <Row title="Save before it's too late" sub="Starting in the next few hours">{soon.map((l) => <Card key={l.id} l={l} tone="gold" tag={l.seats ? `${l.seats} left` : "Tonight"} />)}</Row>}
      {covered.length > 0 && <Row title="Covered by your Bilt Cash" sub="$40 expires Jan 2. These cost you nothing out of pocket">{covered.map((l) => <Card key={l.id} l={l} tone="sky" tag="Fully covered" />)}</Row>}
      {!cat && (
        <Row title="Opens if neighbors want it" sub="Partners add these once enough people commit">
          <div className="w-[300px] shrink-0"><PledgeCard studio="Kiln & Co." cls="Thursday 7 PM wheel throwing" when="Greenpoint · weekly" have={5} need={8} tone="linear-gradient(135deg,#d9c3a5,#8a6a48)" /></div>
          <div className="w-[300px] shrink-0"><PledgeCard studio="Loop Studio" cls="Sunday morning tufting" when="Bushwick · twice a month" have={3} need={6} tone="linear-gradient(135deg,#e7c6d7,#a46a8a)" /></div>
          <div className="w-[300px] shrink-0"><PledgeCard studio="Casa Ritmo" cls="Bachata for two, Fridays" when="Harlem · weekly" have={9} need={10} tone="linear-gradient(135deg,#f0a58e,#b5482c)" /></div>
        </Row>
      )}
      {later.length > 0 && <Row title="Coming up this week">{later.map((l) => <Card key={l.id} l={l} />)}</Row>}
      {pool.length === 0 && <p className="mt-10 text-[15px] text-[#6b6b6b]">Nothing here yet. Ask your concierge to watch for it.</p>}
    </div>
  );
}
