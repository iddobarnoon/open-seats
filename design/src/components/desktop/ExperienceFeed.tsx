"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { RoundBtn } from "@/components/desktop/Shell";
import { AskBell, FadeRail } from "@/components/desktop/Ask";
import { L } from "@/components/directions/Kit";
import { Art, photoOf } from "@/components/SeatCard";
import { PledgeCard } from "@/components/PledgeCard";
import { LISTINGS, pointsFor, type Listing } from "@/lib/listings";

/* The experiences feed, now part of the Neighborhood page (Kaya, Dec 12: "combine this page and the standard
   neighborhood page ... benefits at the top, and then underneath the different categories"). Big visual categories,
   then rows you scroll sideways. Distances and counts are sample data. */

/* Category icons are rendered objects on a soft tint, like Uber Eats' categories (Kaya, Dec 13: "generated icons that
   look realistic ish"). They use the system's color emoji as stand-ins until generated renders are exported. */
const CATS: { key: string; label: string; glyph: string; tint: string; match: (l: Listing) => boolean }[] = [
  { key: "tonight", label: "Tonight", glyph: "🌙", tint: "radial-gradient(circle at 50% 35%,#eef0fa,#dfe3f3)", match: (l) => l.startsIn < 12 },
  { key: "make", label: "Make", glyph: "🏺", tint: "radial-gradient(circle at 50% 35%,#faf3ea,#efe2d0)", match: (l) => ["Pottery", "Tufting", "Cooking"].includes(l.category) },
  { key: "move", label: "Move", glyph: "🧘", tint: "radial-gradient(circle at 50% 35%,#f1f6ee,#e0eadb)", match: (l) => ["Fitness", "Dance"].includes(l.category) },
  { key: "unwind", label: "Wind down", glyph: "🧖", tint: "radial-gradient(circle at 50% 35%,#fbf1ec,#f1dfd5)", match: (l) => l.category === "Wellness" },
  { key: "shows", label: "Shows", glyph: "🎸", tint: "radial-gradient(circle at 50% 35%,#f8eef6,#ecdbe8)", match: (l) => ["Music", "Comedy", "Talks"].includes(l.category) },
  { key: "eat", label: "Eat together", glyph: "🍝", tint: "radial-gradient(circle at 50% 35%,#fdf4e6,#f4e3c8)", match: (l) => ["Social", "Cooking"].includes(l.category) },
  { key: "free", label: "Free", glyph: "🎟️", tint: "radial-gradient(circle at 50% 35%,#eef7fc,#d9ecf7)", match: (l) => l.price === 0 },
];
const MILES: Record<string, string> = { Greenpoint: "0.3 mi", "Fort Greene": "0.6 mi", Williamsburg: "0.8 mi", "Clinton Hill": "0.5 mi", Bushwick: "1.1 mi", "East Village": "1.4 mi", "Lower East Side": "1.2 mi", Chinatown: "1.6 mi", Harlem: "6.2 mi" };
export const milesOf = (l: Listing) => parseFloat(MILES[l.neighborhood] ?? "1");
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
          <div className="-mr-1 flex shrink-0 items-center gap-1">
            <button onClick={() => setFav(!fav)} aria-label={fav ? "Unsave" : "Save"} aria-pressed={fav} className={`grid size-8 place-items-center rounded-full transition-[color,transform] hover:bg-[#f5f5f5] active:scale-90 ${fav ? "text-[#f04e6a]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={fav ? "animate-[pop_.3s_ease-out]" : ""}><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
            </button>
            <AskBell ctx={{ kind: "listing", id: l.id, title: l.title, place: `${l.merchant} · ${l.neighborhood}`, img: photoOf(l), bg: l.image ? undefined : "#efe6da", glyph: l.image ? undefined : "🎟️", prompts: ["Hold 2 seats for me", "Is it good for a first-timer?", "Find something similar but cheaper", "What else is near there after?"] }} />
          </div>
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
        <div className="flex gap-2">
          <AskBell size={40} ctx={{ kind: "row", title, place: sub ?? "From your feed", glyph: "✨", bg: "#f0f7fe", prompts: ["Only show me what starts after 7 PM", "Narrow this to under $40", "Which of these would you pick for me?"] }} />
          <RoundBtn icon="left" label="Scroll left" size={40} onClick={() => ref.current?.scrollBy({ left: -360, behavior: "smooth" })} /><RoundBtn icon="right" label="Scroll right" size={40} onClick={() => ref.current?.scrollBy({ left: 360, behavior: "smooth" })} />
        </div>
      </div>
      <FadeRail railRef={ref} className="-mx-1 mt-4 flex snap-x gap-4 px-1 pb-2">{children}</FadeRail>
    </section>
  );
}

export function ExperienceFeed({ cat, setCat, near, radius = Infinity }: { cat: string | null; setCat: (c: string | null) => void; near: string; radius?: number }) {
  const all = LISTINGS.map((l) => L(l.id)).filter((l) => milesOf(l) <= radius);
  const active = CATS.find((c) => c.key === cat);
  const pool = active ? all.filter(active.match) : all;
  const top = [...pool].sort((a, b) => (a.source === "partner" ? -1 : 1) - (b.source === "partner" ? -1 : 1));
  const soon = pool.filter((l) => l.startsIn < 12).sort((a, b) => a.startsIn - b.startsIn);
  const covered = pool.filter((l) => l.price > 0 && l.price <= 40);
  const later = pool.filter((l) => l.startsIn >= 12);
  return (
    <div id="explore">
      <h2 className="text-[21px] font-medium leading-[28px]">Explore near {near}</h2>
      <p className="mt-[7px] text-[15px] text-[#6b6b6b]">Classes, workshops and nights out with open seats</p>
      <FadeRail className="-mx-1.5 mt-4 flex gap-5 px-1.5 pb-1 pt-2">
        {CATS.map((c) => {
          const on = cat === c.key;
          return (
            <div key={c.key} className="group relative flex w-[92px] shrink-0 flex-col items-center">
              <button onClick={() => setCat(on ? null : c.key)} className="flex flex-col items-center gap-2.5 outline-none focus:outline-none">
                <span className={`relative grid size-[84px] place-items-center rounded-full transition-all duration-200 ${on ? "ring-[3px] ring-[#99d5ff] ring-offset-[3px]" : cat ? "opacity-50 group-hover:opacity-100" : ""}`} style={{ background: c.tint }}>
                  <span className="select-none text-[46px] leading-none drop-shadow-[0_6px_6px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:scale-110">{c.glyph}</span>
                </span>
                <span className={`text-[14px] ${on ? "font-semibold" : "font-medium"}`}>{c.label}</span>
              </button>
              <AskBell size={28} tone="white" className="absolute right-0 top-0 scale-75 opacity-0 transition-[opacity,transform] duration-200 group-hover:scale-100 group-hover:opacity-100 focus-visible:opacity-100" ctx={{ kind: "category", id: c.key, title: c.label, place: `Near ${near}`, glyph: c.glyph, bg: c.tint, prompts: [`What's the best ${c.label.toLowerCase()} pick tonight?`, "Something I can do solo", "Under $40, within a mile"] }} />
            </div>
          );
        })}
      </FadeRail>
      {active && <p className="mt-4 text-[14px] text-[#6b6b6b]">Showing {active.label.toLowerCase()} near {near}. <button onClick={() => setCat(null)} className="font-medium text-[#000a14] underline underline-offset-4">Show everything</button></p>}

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
