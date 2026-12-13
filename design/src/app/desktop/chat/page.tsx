"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { caseOf, ctxKind, route, STARTER, whenOf, type Kind } from "@/lib/concierge";
import { listingsFor, nounOf, topicOf } from "@/lib/mock";
import { AiMark } from "@/components/watch/WatchViews";
import { Chips, Countdown, L, Serif, TimeBtn, Why } from "@/components/directions/Kit";
import { LISTINGS, discountOf, pointsFor } from "@/lib/listings";
import { Composer, ConciergeBtn, Icon, RoundBtn, Wordmark, type Ctx } from "@/components/desktop/Shell";
import { Art, photoOf } from "@/components/SeatCard";
import { useCountdown } from "@/components/concierge/Replies";
import type { Listing } from "@/lib/listings";

/* Desktop · Concierge chat, from Kaya's Figma frame "Current Chat" (9:2): history sidebar, 760px thread, the black
   user bubble with its 6px corner, feedback row, and the floating composer. "Current" replays today's Bilt answer
   (the Figma's text reply); "Proposed" is Open Seats: a prefilled ask you can edit (direction B), then cards that
   carry their own actions (direction A). Tap a time and the card becomes the hold; a bar keeps it above the composer. */

type Turn = { you: string; kind: Kind; ctx?: string; ref?: string; v?: string; form?: [string, string][] };
type Pay = "points" | "cash" | "card";
type Held = { turn: number; id: string; slot: string; pay?: Pay; full?: boolean; seats?: number } | null;


type SetKind = "date" | "fitness" | "tonight" | "cash" | "rentday" | "newhere" | "points";
const SETS: Record<SetKind, { intro: React.ReactNode; ask: string[]; picks: { id: string; tag: string; slots: string[]; line: string; why: string }[]; refine: string[] }> = {
  date: {
    intro: <><b className="font-medium">Three date-night picks near home, all with seats open this week.</b> My pick is the late set at Third Rail: live music, standing room, easy to talk after.</>,
    ask: ["Near home", "Date night", "2 seats", "This week"],
    picks: [
      { id: "late-set", tag: "My pick", slots: ["9:30 PM"], line: "A guitar-led trio playing two sets of new material", why: "You said date night with your boyfriend, and you've booked live music twice." },
      { id: "wheel-101", tag: "Do something together", slots: ["7:30 PM"], line: "Two hours at the wheel, clay and firing included", why: "Hands-on classes are popular for date nights. 40% off tonight." },
      { id: "supper-club", tag: "Best deal", slots: ["Tomorrow 7 PM"], line: "Seven courses at one long table with twenty strangers", why: "You asked for this week. This one is $32 off per seat." },
    ],
    refine: ["Cheaper", "Tonight only", "Closer to home", "Something active"],
  },
  fitness: {
    intro: <><b className="font-medium">SoulCycle is full tonight, but 3 classes near home just opened.</b> Still Point is the closest.</>,
    ask: ["Near home", "Fitness", "1 seat", "Tonight"],
    picks: [
      { id: "reformer-9", tag: "Closest to home", slots: ["7:00 PM", "7:45 PM"], line: "A 50-minute reformer class, grip socks on the house", why: "You asked for a class tonight. Still Point is 9 minutes from home." },
      { id: "wheel-101", tag: "Best deal", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "You held two pottery classes this month. 40% off." },
      { id: "sauna-social", tag: "Later tonight", slots: ["9:00 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
    ],
    refine: ["Earlier", "Cycling only", "Under $30", "+1 friend"],
  },
  tonight: {
    intro: <><b className="font-medium">3 seats opened near home in the last hour.</b> All start tonight. Tap Book and I&rsquo;ll save the seats while you pay.</>,
    ask: ["Near home", "Anything", "1 seat", "Tonight"],
    picks: [
      { id: "reformer-9", tag: "Starts soonest", slots: ["7:00 PM"], line: "A 50-minute reformer class, grip socks on the house", why: "It's the soonest open seat near home." },
      { id: "wheel-101", tag: "Best deal", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "40% off, released 14 minutes ago." },
      { id: "sauna-social", tag: "Later tonight", slots: ["9:00 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
    ],
    refine: ["Cheaper", "Later", "Closer", "+1 friend"],
  },
  /* Triggers Bilt already owns (Dec 12 loop): expiring Bilt Cash, Rent Day, moving in. */
  cash: {
    intro: <><b className="font-medium">$40 of your Bilt Cash expires Jan 2.</b> These three seats near home are fully covered by it, so they cost you nothing out of pocket.</>,
    ask: ["Near home", "Covered by Bilt Cash", "1 seat", "This week"],
    picks: [
      { id: "reformer-9", tag: "Fully covered", slots: ["7:00 PM"], line: "A 50-minute reformer class, grip socks on the house", why: "$22, covered by the Bilt Cash that expires Jan 2." },
      { id: "late-set", tag: "Fully covered", slots: ["9:30 PM"], line: "A guitar-led trio playing two sets of new material", why: "$18. You’ve booked live music twice." },
      { id: "salsa", tag: "Covered for 2", slots: ["Sat 7 PM"], line: "Salsa basics, partner optional", why: "$15 a seat, so 2 seats still fit in $40." },
    ],
    refine: ["Use it all", "Tonight only", "Something active"],
  },
  rentday: {
    intro: <><b className="font-medium">Happy Rent Day. Your rent is paid.</b> Here are this month’s picks near home, plus seats that opened this morning.</>,
    ask: ["Near home", "Rent Day picks", "1 seat", "This month"],
    picks: [
      { id: "wheel-101", tag: "Rent Day pick", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "Opened this morning. You held pottery twice this month." },
      { id: "supper-club", tag: "Member favorite", slots: ["Tomorrow 7 PM"], line: "Seven courses at one long table with twenty strangers", why: "Popular with members in your building." },
      { id: "sauna-social", tag: "Wind down", slots: ["9:00 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
    ],
    refine: ["Tonight only", "Free with points", "Something active"],
  },
  points: {
    intro: <><b className="font-medium">Your points cover two of these this weekend, with some left over.</b> Tap + Add to fit more in, or take one off.</>,
    ask: ["Near home", "Pay with points", "1 seat", "This weekend"],
    picks: [
      { id: "sauna-social", tag: "In budget", slots: ["9:00 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
      { id: "ramen-class", tag: "In budget", slots: ["Sat 2 PM"], line: "Hand-pulled noodles, then you eat what you made", why: "One of the most-booked classes by members nearby." },
      { id: "tuft-rug", tag: "Add", slots: ["6:00 PM"], line: "Tuft a small rug to take home", why: "Hands-on, like the pottery you held." },
      { id: "salsa", tag: "Add", slots: ["Sat 7 PM"], line: "Salsa basics, partner optional", why: "The cheapest seat this weekend." },
    ],
    refine: ["One big night", "Save half", "Sunday only"],
  },
  newhere: {
    intro: <><b className="font-medium">Welcome to Chowning Place.</b> A starter set: three places your new neighbors go most, each with a seat open this week.</>,
    ask: ["Near your new home", "Starter set", "1 seat", "This week"],
    picks: [
      { id: "ramen-class", tag: "Neighbors love it", slots: ["Sat 2 PM"], line: "Hand-pulled noodles, then you eat what you made", why: "One of the most-booked classes by members nearby." },
      { id: "book-talk", tag: "Free", slots: ["Tonight 7 PM"], line: "An hour of stories about the city at night, Q&A after", why: "An easy first night out, two blocks away." },
      { id: "wheel-101", tag: "Bilt partner", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "A studio a lot of your building already follows." },
    ],
    refine: ["Something social", "Something active", "Tonight only"],
  },
};

const when = (l: Listing) => (l.startsIn < 12 ? "Tonight" : l.startsIn < 36 ? "Tomorrow" : "This week");

function Urgency({ l }: { l: Listing }) {
  const left = useCountdown(l.startsIn);
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60);
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium text-gold">
      <span className="size-1.5 rounded-full bg-gold" />Starts in {h}h {String(m).padStart(2, "0")}m{l.seats ? ` · ${l.seats} left` : ""}
    </span>
  );
}

function BellBtn({ onClick, on }: { onClick: () => void; on?: boolean }) {
  return (
    <button onClick={onClick} aria-label="Ask the concierge about this" title="Ask the concierge about this" className={`grid size-10 shrink-0 place-items-center rounded-full transition-colors ${on ? "bg-[#99d5ff]" : "bg-[#f0f0f0] hover:bg-[#e6e6e6]"}`}>
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="currentColor"><path d="M10 4.5a6 6 0 0 0-6 6V13h12v-2.5a6 6 0 0 0-6-6ZM3 14h14v1.5H3zM9 3h2v1.5H9z" /></svg>
    </button>
  );
}

/* Seat card, one hierarchy for every card (Kaya, Dec 12: "fix the ui and the heiarchy and the layout"): photo with at
   most two small tags, then title, where and when, one line of flavor, and a footer pinned to the bottom so price,
   time and actions line up across the row. The urgency line only shows when the seat really is tonight. */
function Card({ p, held, onHold, onCancel, onAsk, asking, onReview, onOpen, open }: CardProps) {
  const l = L(p.id);
  const [pass, setPass] = useState<string | null>(null);
  const [watching, setWatching] = useState(false);
  const tonight = l.startsIn < 12;
  if (pass && pass !== "asking")
    return (
      <article className="flex h-full flex-col justify-center gap-2 rounded-[16px] border border-dashed border-[#e1e3e4] p-5 text-[13.5px] text-[#6b6b6b]">
        <span>Got it: {pass.toLowerCase()}. I&rsquo;ll show fewer like {l.merchant}.</span>
        <button onClick={() => setPass(null)} className="self-start text-[13px] font-medium text-[#000a14] underline underline-offset-4">Undo</button>
      </article>
    );
  return (
    <article className={`flex h-full flex-col overflow-hidden rounded-[16px] border bg-white transition-shadow ${open ? "border-[#99d5ff] ring-1 ring-[#99d5ff]" : held ? "border-[#99d5ff] ring-1 ring-[#99d5ff]" : "border-[#e1e3e4]"}`}>
      <div className="relative h-[128px] shrink-0">
        <button onClick={onOpen} aria-label={`Open ${l.title}`} className="absolute inset-0 cursor-pointer transition-opacity hover:opacity-90"><Art l={l} /></button>
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white px-2.5 py-1 text-[11.5px] font-medium text-gold">{p.tag}</span>
          {p.id === "wheel-101" && <span title="Members nearby saw this 20 minutes before everyone else" className="rounded-full bg-[#99d5ff] px-2.5 py-1 text-[11.5px] font-medium text-[#000a14]">Neighbors first</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-[16px] font-medium leading-[1.25]"><button onClick={onOpen} className="text-left hover:underline hover:underline-offset-4">{l.title}</button></h3>
        <p className="mt-1 truncate text-[12.5px] text-[#6b6b6b]">{l.merchant} · {l.neighborhood} · {when(l)}</p>
        {!held && p.line !== l.title && <p className="mt-2.5 line-clamp-2 font-serif text-[14px] italic leading-snug text-[#000a14]">{p.line}</p>}
        <div className="mt-auto flex flex-col gap-3 pt-4">
          {held ? (
            <>
              <div className="rounded-[12px] bg-[#f8f8f8] p-3 text-[13px]">
                <div className="font-medium text-good">Held · not paid yet</div>
                <div className="text-[#6b6b6b]">{held} · 2 seats · <Countdown minutes={10} /> left</div>
              </div>
              <TimeBtn onClick={onReview}>Review held order</TimeBtn>
              <button onClick={onCancel} className="self-center text-[12.5px] text-[#6b6b6b] underline underline-offset-4">Cancel hold</button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                {tonight ? <Urgency l={l} /> : l.seats ? <span className="text-[12.5px] text-[#6b6b6b]">{l.seats} seats left</span> : null}
                <p className="whitespace-nowrap text-[15px] font-medium">{l.price === 0 ? "Free" : <>{pointsFor(l.price).toLocaleString()} pts <span className="font-normal text-[#6b6b6b]">or ${l.price}</span></>}</p>
              </div>
              <div className="flex items-center gap-2"><BellBtn onClick={onAsk} on={asking} />{p.slots.map((s) => <TimeBtn key={s} onClick={() => onHold(s)}>{s}</TimeBtn>)}</div>
              {pass === "asking" ? (
                <div className="flex flex-col gap-1.5"><span className="text-[12.5px] text-[#6b6b6b]">What&rsquo;s off?</span><Chips options={["Too far", "Too pricey", "Wrong time", "Not my thing"]} onPick={setPass} /></div>
              ) : (
                <div className="flex items-start justify-between gap-2 border-t border-[#f0f0f0] pt-3 [&_button]:whitespace-nowrap">
                  <Why text={p.why} />
                  <span className="flex-1" />
                  <button onClick={() => setWatching(!watching)} aria-pressed={watching} title={watching ? `Watching ${l.merchant}. Tap to stop.` : `Tell me when ${l.merchant} opens seats`} className={`flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors ${watching ? "bg-[#e8f5ee] text-good" : "text-[#6b6b6b] hover:bg-[#f0f0f0] hover:text-[#000a14]"}`}>{watching ? "✓ Watching" : "+ Watch"}</button>
                  <button onClick={() => setPass("asking")} aria-label="Not for me" title="Not for me" className="grid size-7 shrink-0 place-items-center rounded-full text-[#6b6b6b] hover:bg-[#f0f0f0] hover:text-[#000a14]"><Icon name="thumbDown" size={15} /></button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

type Pick = (typeof SETS)["date"]["picks"][number];
type CardProps = { p: Pick; held: string | null; onHold: (s: string, pay?: Pay, full?: boolean) => void; onCancel: () => void; onAsk: () => void; asking: boolean; onReview: () => void; onOpen: () => void; open: boolean; pick?: { on: boolean; toggle: () => void; fits?: boolean }; onSlot?: (s: string) => void };

const initials = (name: string) => name.replace(/[^A-Za-z0-9& ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
function MerchantMark({ name, size = 20 }: { name: string; size?: number }) {
  return <span className="grid shrink-0 place-items-center rounded-full bg-[#000a14] font-semibold text-[#99d5ff]" style={{ width: size, height: size, fontSize: size * 0.4 }}>{initials(name)}</span>;
}
const pts = (l: Listing) => (l.price === 0 ? "Free" : `${pointsFor(l.price).toLocaleString()} pts`);

/* The card while its order is open (Kaya, Dec 13: "cancel and then finish booking, what does this mean?"). The
   order card in the thread is where you pay or cancel; the card only says the seats are saved and takes you there. */
function HeldLine({ onReview }: { held: string; onReview: () => void; onCancel?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 text-[14px] font-medium"><span className="size-2 rounded-full bg-[#99d5ff]" />Saved</span>
      <button onClick={onReview} className="h-10 whitespace-nowrap rounded-full bg-[#000a14] px-5 text-[14.5px] font-medium text-white hover:bg-[#1a2430]">Go to order <span aria-hidden>↓</span></button>
    </div>
  );
}

/* Compact card (Kaya, Dec 13, from the "Before → After" profile card reference): a small thumbnail beside the title,
   one line of flavor, three facts in a row, then two buttons. Half the height of the photo card, so a whole answer
   fits on screen. */

/* Compact card, round 4 (Kaya, Dec 13, from her photo of the "Top picks near you" cards): the photo leads. A tag and
   seats-left sit on the photo; under it the merchant, the class, one meta line, a dashed rule, then cash with points
   beneath and an outlined Book button. No rating or distance: the sample data has neither. */
function urgency(l: Listing) {
  if (l.seats && l.seats <= 3) return `Only ${l.seats} left`;
  if (l.startsIn < 1) return `Starts in ${Math.round(l.startsIn * 60)}m`;
  return null;
}
/* Times on a card (Kaya, Dec 13): one row that scrolls sideways, never wraps, with a fade on whichever side has more.
   The day sits above the row as a quiet label instead of inline. The picked time scrolls into view. */
function TimeRow({ day, times, sel, onSel }: { day: string; times: { t: string; slot: string; open: boolean }[]; sel: string | undefined; onSel: (s: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const measure = () => { const el = ref.current; if (el) setEdge({ l: el.scrollLeft > 2, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }); };
  useEffect(() => {
    const el = ref.current;
    const on = el?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (el && on) { const a = el.getBoundingClientRect(), b = on.getBoundingClientRect(); el.scrollLeft += b.left - a.left - (a.width - b.width) / 2; }
    measure();
  }, []);
  const mask = edge.l && edge.r ? "linear-gradient(to right,transparent,black 28px,black calc(100% - 28px),transparent)" : edge.l ? "linear-gradient(to right,transparent,black 28px)" : edge.r ? "linear-gradient(to right,black calc(100% - 28px),transparent)" : "none";
  return (
    <div className="mb-3.5">
      <p className="mb-1.5 text-[12.5px] text-[#6b6b6b]">{day}</p>
      <div ref={ref} onScroll={measure} role="radiogroup" aria-label={`Times ${day.toLowerCase()}`} className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" style={{ maskImage: mask, WebkitMaskImage: mask }}>
        {times.map((x) => {
          const on = sel === x.slot;
          return (
            <button key={x.slot} role="radio" aria-checked={on} onClick={() => onSel(x.slot)} title={x.open ? "Open seat, discounted" : "Regular price"}
              className={`h-9 shrink-0 whitespace-nowrap rounded-[10px] border px-3 text-[13.5px] font-medium tabular-nums transition-colors ${on ? (x.open ? "border-[#99d5ff] bg-[#99d5ff]" : "border-[#e6e8eb] bg-[#e6e8eb]") : x.open ? "border-[#99d5ff] bg-white hover:bg-[#f0f7fe]" : "border-[#e1e4e6] bg-white text-[#4a5056] hover:border-[#b3b7bb]"}`}>{x.t}</button>
          );
        })}
      </div>
    </div>
  );
}

function CompactCard({ p, held, onHold, onAsk, asking, onReview, onOpen, open, pick, onSlot }: CardProps & { book: BookStyle }) {
  const l = L(p.id);
  const hot = urgency(l);
  const first = p.slots[0] ?? "";
  const day = first.match(/^(Tonight|Tomorrow|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/)?.[1] ?? when(l);
  const allTimes = timesFor(p.slots).map((x) => ({ ...x, slot: x.open ? x.slot : day === "Tonight" ? x.t : `${day} ${x.t}` }));
  /* Only open-seat times on a card (Kaya, Dec 13: like OpenTable, lead with what's discounted). Regular-price times
     stay on the listing panel, where the member has chosen to look closer. */
  const times = allTimes.filter((x) => x.open);
  const [slot, setSlot] = useState(first);
  const pickT = times.find((x) => x.slot === slot) ?? times.find((x) => x.open);
  const full = !!pickT && !pickT.open;
  const unit = full && l.regular ? l.regular : l.price;
  const seats = hot ?? (l.seats ? `${l.seats} seats left` : null);
  const [saved, setSaved] = useState(false);
  const photo = true;
  return (
    <article className={`flex flex-col rounded-[24px] border bg-white p-2.5 transition-shadow ${open || pick?.on ? "border-[#99d5ff] ring-1 ring-[#99d5ff]" : held ? "border-[#99d5ff] ring-1 ring-[#99d5ff]" : "border-[#e8eaeb] hover:shadow-[0_6px_24px_rgba(0,10,20,0.06)]"}`}>
      <div className="relative h-[200px] overflow-hidden rounded-[18px] bg-[#f0f0f0]">
        <button onClick={onOpen} aria-label={`Open ${l.title}`} className="absolute inset-0 transition-opacity hover:opacity-95"><Art l={l} /></button>
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          {pick ? (
            <button onClick={pick.toggle} className={`pointer-events-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${pick.on ? "bg-[#99d5ff] text-[#000a14]" : "bg-white hover:bg-[#f0f7fe]"}`}>{pick.on ? "✓ Added" : pick.fits === false ? "+ Add · over budget" : "+ Add"}</button>
          ) : <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium"><svg viewBox="0 0 20 20" className="size-[13px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M10 2.5l1.9 4.6 4.6 1.9-4.6 1.9L10 15.5l-1.9-4.6L3.5 9l4.6-1.9z" /></svg>{p.tag}</span>}
          {seats && <span className={`pr-1 text-[13px] ${photo ? "font-medium text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.45)]" : hot ? "text-gold" : "text-[#6b6b6b]"}`}>{seats}</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col px-2 pb-1.5 pt-3.5">
        <div className="flex items-start gap-2">
          <button onClick={onOpen} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-[17px] font-semibold leading-tight">{l.merchant}</span>
            <span className="mt-1 block truncate text-[14.5px] leading-snug">{l.title}</span>
          </button>
          <button onClick={() => setSaved(!saved)} aria-pressed={saved} aria-label={saved ? "Saved" : "Save"} title={saved ? "Saved" : "Save"} className={`grid size-9 shrink-0 place-items-center rounded-full transition-colors ${saved ? "text-[#f04e6a]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
            <svg viewBox="0 0 20 20" className={`size-[19px] ${saved ? "animate-[pop_.3s_ease-out]" : ""}`} fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"><path d="M10 16.5s-6.5-3.9-6.5-8.4A3.6 3.6 0 0 1 10 6a3.6 3.6 0 0 1 6.5 2.1c0 4.5-6.5 8.4-6.5 8.4Z" /></svg>
          </button>
          <button onClick={onAsk} aria-label="Ask the concierge about this" title="Ask the concierge about this" className={`grid size-9 shrink-0 place-items-center rounded-full transition-colors ${asking ? "bg-[#99d5ff] text-[#000a14]" : "bg-[#f0f0f0] text-[#000a14] hover:bg-[#e6f4ff]"}`}>
            <svg viewBox="0 0 20 20" className="size-[16px]" fill="currentColor"><path d="M10 4.5a6 6 0 0 0-6 6V13h12v-2.5a6 6 0 0 0-6-6ZM3 14h14v1.5H3zM9 3h2v1.5H9z" /></svg>
          </button>
        </div>
        <p className="mt-2 truncate text-[13.5px] text-[#6b6b6b]">{l.label ?? l.category}<span className="mx-2 text-[#d0d3d5]">|</span>{l.neighborhood}</p>
        <div className="my-3.5 border-t border-dashed border-[#dfe2e4]" />
        {/* After Book, round 2 (Kaya, Dec 13: "cramped ... you see 9:30 twice ... pay within is unnecessary"). The card
            barely changes: the booked time stays picked, the price stays, and Book becomes Go to order. The countdown,
            total and Pay live once, on the order card below. */}
        <TimeRow day={day} times={held ? allTimes.filter((x) => x.slot === held || held.endsWith(x.t)).slice(0, 1) : times} sel={held ? allTimes.find((x) => x.slot === held || held.endsWith(x.t))?.slot : pickT?.slot} onSel={held ? () => {} : (x) => { setSlot(x); onSlot?.(x); }} />
        <div className="mt-auto flex items-center justify-between gap-2">
          {l.price === 0 ? <p className="text-[17px] font-semibold">Free</p> : (
            <div className="min-w-0">
              <p className="whitespace-nowrap text-[17px] font-semibold leading-tight tabular-nums">{pointsFor(unit).toLocaleString()} pts</p>
              <p className="mt-0.5 whitespace-nowrap text-[13px] text-[#6b6b6b] tabular-nums">or ${unit}{full ? <span className="ml-1.5">regular price</span> : l.regular ? <span className="ml-1.5 text-[#989898] line-through">${l.regular}</span> : null}</p>
            </div>
          )}
          {held
            ? <button onClick={onReview} className="h-10 shrink-0 rounded-full bg-[#000a14] px-5 text-[14.5px] font-medium text-white hover:bg-[#1a2430]">Go to order <span aria-hidden>↓</span></button>
            : <button onClick={() => onHold(pickT?.slot ?? first, l.price === 0 ? undefined : "points", full)} className="h-10 shrink-0 rounded-full border border-[#4b78b8] px-6 text-[14.5px] font-medium text-[#3d64a0] transition-colors hover:bg-[#f0f5fc]">Book</button>}
        </div>
      </div>
    </article>
  );
}

/* List card (Kaya, Dec 13, from ChatGPT's restaurant answers): thumbnail beside the text, a tag, the title, where, one
   line, the price, then a "when · seats ›" line and the times as pills. Tapping a time holds it. */
function ListCard({ p, held, onHold, onCancel, onAsk, asking, onReview, onOpen, open, book }: CardProps & { book: BookStyle }) {
  const l = L(p.id);
  return (
    <article className={`flex flex-col gap-3 border-b border-[#eceef0] pb-5 ${open ? "rounded-[16px] bg-[#f0f7fe] p-3 ring-1 ring-[#99d5ff]" : ""}`}>
      <div className="flex gap-4">
        <button onClick={onOpen} aria-label={`Open ${l.title}`} className="size-[104px] shrink-0 overflow-hidden rounded-[14px] sm:size-[120px]"><Art l={l} /></button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center justify-between gap-2"><span className="w-fit rounded-full bg-[#e6f4ff] px-2.5 py-0.5 text-[12px] font-medium text-[#1f5a85]">{p.tag}</span><BellBtn onClick={onAsk} on={asking} /></span>
          <button onClick={onOpen} className="w-fit text-left text-[18px] font-medium leading-tight underline decoration-[#c4c7ca] decoration-dotted underline-offset-4 hover:decoration-[#000a14]">{l.title}</button>
          <span className="flex items-center gap-1.5 text-[13px] text-[#6b6b6b]"><MerchantMark name={l.merchant} size={16} />{l.merchant} · {l.address ?? l.neighborhood}</span>
          <span className="text-[14.5px] leading-snug">{p.line}</span>
          <span className="text-[13px] text-[#6b6b6b]">{l.price === 0 ? "Free" : `${pointsFor(l.price).toLocaleString()} pts or $${l.price}`}{l.regular && l.price ? ` · ${discountOf(l)}% off` : ""}{l.seats ? ` · ${l.seats} seats left` : ""}</span>
        </div>
      </div>
      {held ? <HeldLine held={held} onReview={onReview} onCancel={onCancel} /> : (
        <>
          <div className="flex items-center justify-between gap-2">
            <button onClick={onOpen} className="flex items-center gap-1.5 text-[14px]"><span className="font-medium">{when(l)}</span><span className="text-[#6b6b6b]">· 2 seats ›</span></button>
          </div>
          <BookAction l={l} look={book} onBook={(pay) => onHold(p.slots[0] ?? "", pay)} />
          {p.slots.length > 1 && <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
            {p.slots.map((s) => <button key={s} onClick={() => onHold(s)} className="h-10 shrink-0 rounded-full border border-[#e1e3e4] px-5 text-[14px] font-medium hover:border-[#000a14] hover:bg-[#000a14] hover:text-white">{s.replace(/^(Tonight|Tomorrow) /, "")}</button>)}
          </div>}
        </>
      )}
    </article>
  );
}

/* "Where they are" on a real map (Kaya, Dec 13: "make it simple like this, but use an actual map; don't make up
   streets"). Esri's light gray basemap (OpenStreetMap data), the home pin from the dashboard, and a pin per pick labeled with its start time (Kaya, Dec 13: no points-first chip; price stays in the list). Pins sit at the
   neighborhood's center, not the venue: the sample merchants are made up. Home is a sample point in Williamsburg. */
const HOOD: Record<string, [number, number]> = {
  Greenpoint: [40.7300, -73.9540], "Fort Greene": [40.6890, -73.9760], "East Village": [40.7265, -73.9815],
  "Clinton Hill": [40.6870, -73.9640], Williamsburg: [40.7140, -73.9560], Bushwick: [40.6944, -73.9213],
  Chinatown: [40.7158, -73.9970], "Lower East Side": [40.7150, -73.9870], Harlem: [40.8116, -73.9465],
  Midtown: [40.7549, -73.9840], "Hudson Yards": [40.7536, -74.0007], Flatiron: [40.7411, -73.9897], "Financial District": [40.7075, -74.0113], "Union Square": [40.7359, -73.9911],
};
type Origin = { at: [number, number]; label: string; icon: string };
const miles = (a: [number, number], b: [number, number]) => { const dx = (a[1] - b[1]) * 52.5, dy = (a[0] - b[0]) * 69; return Math.sqrt(dx * dx + dy * dy); };
const HOME: [number, number] = [40.7081, -73.9571];
const world = ([lat, lon]: [number, number], z: number): [number, number] => {
  const n = 256 * 2 ** z, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
};
function RealMap({ picks, sel, onSel, className = "", origin }: { picks: Pick[]; sel: number; onSel: (i: number) => void; className?: string; origin?: Origin }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>([640, 300]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { if (e) setSize([e.contentRect.width, e.contentRect.height]); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [w, h] = size;
  const pts = [origin?.at ?? HOME, ...picks.map((p) => HOOD[L(p.id).neighborhood] ?? HOME)];
  let z = 15;
  for (; z > 10; z--) {
    const xy = pts.map((q) => world(q, z));
    const xs = xy.map((q) => q[0]), ys = xy.map((q) => q[1]);
    if (Math.max(...xs) - Math.min(...xs) < w - 120 && Math.max(...ys) - Math.min(...ys) < h - 64) break;
  }
  const xy = pts.map((q) => world(q, z));
  const cx = (Math.max(...xy.map((q) => q[0])) + Math.min(...xy.map((q) => q[0]))) / 2;
  const cy = (Math.max(...xy.map((q) => q[1])) + Math.min(...xy.map((q) => q[1]))) / 2 - 18;
  const ox = cx - w / 2, oy = cy - h / 2;
  const tiles: [number, number][] = [];
  for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + w) / 256); tx++) for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + h) / 256); ty++) tiles.push([tx, ty]);
  const home = xy[0] ?? [0, 0];
  const placed: [number, number][] = [];
  const spot = xy.slice(1).map(([x, y]) => {
    let ny = y;
    while (placed.some(([px, py]) => Math.abs(px - x) < 84 && Math.abs(py - ny) < 30)) ny += 32;
    placed.push([x, ny]);
    return [x, ny] as [number, number];
  });
  return (
    <div ref={box} className={`relative overflow-hidden bg-[#f5f5f3] ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {tiles.map(([tx, ty]) => <img key={`${z}-${tx}-${ty}`} alt="" draggable={false} src={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${z}/${ty}/${tx}`} className="absolute size-[256px] max-w-none select-none" style={{ left: tx * 256 - ox, top: ty * 256 - oy }} />)}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {tiles.map(([tx, ty]) => <img key={`l${z}-${tx}-${ty}`} alt="" draggable={false} src={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/${z}/${ty}/${tx}`} className="absolute size-[256px] max-w-none select-none" style={{ left: tx * 256 - ox, top: ty * 256 - oy }} />)}
      <span className="absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#4b78b8] text-white shadow-[0_2px_8px_rgba(0,10,20,0.25)] ring-2 ring-white" style={{ left: home[0] - ox, top: home[1] - oy }} title={origin?.label ?? "Home"}><Icon name={origin?.icon ?? "home"} size={15} /></span>
      {picks.map((p, i) => {
        const q = spot[i] ?? home;
        const pl = L(p.id);
        return (
          <button key={p.id} onClick={() => onSel(i)} style={{ left: q[0] - ox, top: q[1] - oy }} title={`${pl.title} · ${pl.merchant}`} className={`absolute -translate-x-1/2 -translate-y-1/2 ${i === sel ? "z-10" : ""}`}>
            <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold shadow-[0_2px_8px_rgba(0,10,20,0.18)] transition-colors ${i === sel ? "bg-[#000a14] text-white" : "bg-white hover:bg-[#f0f7fe]"}`}>{(p.slots[0] ?? when(pl)).replace(/^(Tonight|Tomorrow) /, "")}</span>
          </button>
        );
      })}
      <span className="absolute bottom-1 right-2 text-[9.5px] text-[#8a8f94]">Esri, HERE, Garmin, © OpenStreetMap</span>
    </div>
  );
}

function PicksMap({ picks, onOpen, onExpand, origin }: { picks: Pick[]; onOpen: (p: Pick) => void; onExpand: () => void; origin?: Origin }) {
  const [sel, setSel] = useState(0);
  const cur = picks[sel] ?? picks[0];
  if (!cur) return null;
  const l = L(cur.id);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[17px] font-medium">Where they are</h3>
      <div className="relative overflow-hidden rounded-[24px] border border-[#e1e3e4]">
        <RealMap picks={picks} sel={sel} onSel={setSel} className="h-[260px]" {...(origin ? { origin } : {})} />
        <button onClick={onExpand} aria-label="Expand map" title="Expand map" className="absolute right-3 top-3 z-20 grid size-9 place-items-center rounded-full bg-white shadow-[0_2px_8px_rgba(0,10,20,0.15)] hover:bg-[#f0f7fe]">
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 3h5v5M8 17H3v-5M17 3l-5.5 5.5M3 17l5.5-5.5" /></svg>
        </button>
        <button onClick={() => onOpen(cur)} className="absolute bottom-3 left-3 z-20 flex w-[320px] max-w-[calc(100%-24px)] items-center gap-3 rounded-[20px] border border-[#e1e3e4] bg-white p-2 pr-3 text-left shadow-[0_4px_16px_rgba(0,10,20,0.12)] hover:bg-[#fafafa]">
          <span className="size-12 shrink-0 overflow-hidden rounded-[12px]"><Art l={l} small /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-medium">{l.title}</span>
            <span className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-[#6b6b6b]"><Icon name="pin" size={13} /><span className="truncate">{l.merchant} · {l.neighborhood}</span></span>
          </span>
          <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-[#8f9294]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
        </button>
      </div>
    </section>
  );
}

/* Expanded map (Kaya, Dec 13: "an expand button on the corner ... the side panel with the map and details"). A big map
   on top, every pick listed underneath; a pin and its row light up together. Tapping a row opens the full listing;
   closing the listing comes back here. */
function MapPanel({ picks, onClose, onOpen, onHold, heldId }: { picks: Pick[]; onClose: () => void; onOpen: (p: Pick) => void; onHold: (p: Pick, slot: string) => void; heldId: string | null }) {
  const [sel, setSel] = useState(0);
  return (
    <aside className="os-slide flex h-[calc(100vh-16px)] w-[min(520px,44vw)] shrink-0 flex-col overflow-hidden rounded-[16px] border border-[#e1e3e4] bg-white max-lg:h-[90vh] max-lg:w-full max-lg:rounded-b-none max-lg:border-0">
      <div className="relative h-[52%] shrink-0">
        <RealMap picks={picks} sel={sel} onSel={setSel} className="size-full" />
        <div className="absolute inset-x-4 top-4 z-20 flex items-center justify-between">
          <span className="rounded-full bg-white px-3 py-1.5 text-[13px] font-medium shadow-[0_2px_8px_rgba(0,10,20,0.12)]">Where they are · {picks.length}</span>
          <button onClick={onClose} aria-label="Close map" className="grid size-9 place-items-center rounded-full bg-white text-[18px] shadow-[0_2px_8px_rgba(0,10,20,0.12)] hover:bg-[#f0f0f0]">×</button>
        </div>
      </div>
      <div className="no-scrollbar flex-1 overflow-y-auto p-3">
        {picks.map((p, i) => {
          const l = L(p.id);
          return (
            <div key={p.id} onMouseEnter={() => setSel(i)} className={`flex items-center gap-3 rounded-[16px] p-2.5 transition-colors ${i === sel ? "bg-[#f0f7fe]" : ""}`}>
              <button onClick={() => onOpen(p)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="size-14 shrink-0 overflow-hidden rounded-[10px]"><Art l={l} small /></span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium">{l.title}</span>
                  <span className="block truncate text-[12.5px] text-[#6b6b6b]">{l.merchant} · {l.neighborhood} · {when(l)}</span>
                  <span className="block text-[12.5px] font-medium">{l.price === 0 ? "Free" : `${pointsFor(l.price).toLocaleString()} pts`}<span className="font-normal text-[#6b6b6b]">{l.price ? ` or $${l.price}` : ""}</span></span>
                </span>
              </button>
              {heldId === p.id ? <span className="text-[12.5px] font-medium text-good">Held</span> : <button onClick={() => onHold(p, p.slots[0] ?? "")} className="h-9 shrink-0 whitespace-nowrap rounded-full border border-[#e1e3e4] px-3.5 text-[13px] font-medium hover:border-[#000a14] hover:bg-[#000a14] hover:text-white">{(p.slots[0] ?? "").replace(/^(Tonight|Tomorrow) /, "")}</button>}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

/* Book (Kaya, Dec 13: "why do we even have the hold feature? Maybe it should just be book"). The member taps Book; the
   seat is saved quietly in the background while they pay in the order card. Two ways to show the price, switchable:
   split = the price is the button (points, or a lighter cash button beside it); single = one Book button with a small
   link to pay the other way. */
type BookStyle = "split" | "single";
function BookAction({ l, onBook, look }: { l: Listing; onBook: (pay?: Pay) => void; look: BookStyle }) {
  const [pay, setPay] = useState<"points" | "cash">("points");
  const pts = `${pointsFor(l.price).toLocaleString()} pts`;
  if (l.price === 0) return <button onClick={() => onBook()} className="h-10 w-full rounded-full bg-[#000a14] text-[14px] font-medium text-white hover:bg-[#1a2430]">Book · Free</button>;
  if (look === "split")
    return (
      <div className="flex gap-2">
        <button onClick={() => onBook("points")} className="h-10 flex-1 whitespace-nowrap rounded-full bg-[#000a14] px-4 text-[14px] font-medium text-white hover:bg-[#1a2430]">Book · {pts}</button>
        <button onClick={() => onBook("cash")} className="h-10 whitespace-nowrap rounded-full border border-[#e1e3e4] px-4 text-[14px] font-medium hover:border-[#000a14]">${l.price}{l.regular ? <span className="ml-1 text-[12px] font-normal text-[#989898] line-through">${l.regular}</span> : null}</button>
      </div>
    );
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button onClick={() => onBook(pay)} className="h-10 w-full whitespace-nowrap rounded-full bg-[#000a14] text-[14px] font-medium text-white hover:bg-[#1a2430]">Book · {pay === "points" ? pts : `$${l.price}`}</button>
      <button onClick={() => setPay(pay === "points" ? "cash" : "points")} className="text-[12.5px] text-[#6b6b6b] underline underline-offset-4 hover:text-[#000a14]">{pay === "points" ? `or pay $${l.price} instead` : `or use ${pts}`}</button>
    </div>
  );
}

/* Ticket card (Kaya, Dec 13, from the "Upcoming events" reference): photo on the left with the time on it, a notch
   top and bottom like a tear line, merchant mark and title on the right. Reads like the seat it holds. */
function TicketCard({ p, held, onHold, onCancel, onAsk, asking, onReview, onOpen, open }: CardProps) {
  const l = L(p.id);
  return (
    <article className={`relative flex gap-0 overflow-hidden rounded-[20px] border bg-white transition-shadow ${open ? "border-[#99d5ff] ring-1 ring-[#99d5ff]" : held ? "border-[#99d5ff] ring-1 ring-[#99d5ff]" : "border-[#e1e3e4] hover:shadow-[0_6px_24px_rgba(0,10,20,0.06)]"}`}>
      <button onClick={onOpen} aria-label={`Open ${l.title}`} className="relative m-2.5 w-[100px] shrink-0 sm:w-[128px] overflow-hidden rounded-[13px]">
        <Art l={l} />
        <span className="absolute inset-x-2 bottom-2 whitespace-nowrap rounded-full bg-[#000a14]/70 px-2 py-1 text-center text-[11px] font-medium text-white backdrop-blur">{when(l)} {(p.slots[0] ?? "").replace(/^(Tonight|Tomorrow) /, "")}</span>
      </button>
      <span aria-hidden className="absolute -top-2 left-[118px] size-4 sm:left-[146px] rounded-full border border-[#e1e3e4] bg-white" />
      <span aria-hidden className="absolute -bottom-2 left-[118px] size-4 sm:left-[146px] rounded-full border border-[#e1e3e4] bg-white" />
      <div className="flex min-w-0 flex-1 flex-col py-3.5 pl-3 pr-4">
        <span className="flex items-center gap-1.5 text-[12.5px] text-[#6b6b6b]"><MerchantMark name={l.merchant} />{l.merchant}</span>
        <button onClick={onOpen} className="mt-1.5 line-clamp-2 text-left text-[17px] font-medium leading-[1.2] hover:underline hover:underline-offset-4">{l.title}</button>
        <span className="mt-1 text-[12.5px] text-[#6b6b6b]">{l.neighborhood}{l.seats ? ` · ${l.seats} seats left` : ""}</span>
        <div className="mt-auto pt-3">
          {held ? <HeldLine held={held} onReview={onReview} onCancel={onCancel} /> : (
            <div className="flex items-center gap-2">
              <span className="mr-auto flex flex-col whitespace-nowrap text-[14.5px] font-medium leading-tight tabular-nums">{pts(l)}{l.price > 0 && <span className="text-[12px] font-normal text-[#6b6b6b]">or ${l.price}</span>}</span>
              <BellBtn onClick={onAsk} on={asking} />
              <button onClick={() => onHold(p.slots[0] ?? "")} className="h-10 shrink-0 whitespace-nowrap rounded-full bg-[#000a14] px-4 text-[13.5px] font-medium text-white">Book</button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/* Listing detail (Kaya, Dec 13: "condenses the chat, and then shows the full listing on the side"). Opening a card
   slides the full listing in on the right; the chat narrows but stays live, so the member can keep steering with the
   listing attached. Only fields the listing data has are shown; the map is a placeholder. */
/* Event panel, round 2 (Kaya, Dec 13, after the product page in her recording): one column beside the chat. Photo,
   title and one summary line, a strip of facts, highlight rows, then a booking box that only does one thing: price
   for 2 seats, time, seats, how to pay, one reassurance line and Book. When the box scrolls away a thin bar keeps
   price and Book at the top. Then the description, the map and the merchant. No ratings or reviews: the sample
   data has none. */
const MINI: Record<string, string> = {
  spark: "M10 2l1.8 5.2L17 9l-5.2 1.8L10 16l-1.8-5.2L3 9l5.2-1.8z",
  pin: "M10 2a6 6 0 0 0-6 6c0 4.5 6 10 6 10s6-5.5 6-10a6 6 0 0 0-6-6Zm0 8.2A2.2 2.2 0 1 1 10 5.8a2.2 2.2 0 0 1 0 4.4Z",
  ticket: "M3 5h14v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z",
};
/* Bilt's own page lists every time the place takes (Kaya, Dec 13, from the Bilt dining page). Sample data: the
   regular-price times are made up around the open seats, half an hour apart. Open seats are the discounted ones. */
const toMin = (t: string) => { const m = t.match(/(\d+)(?::(\d+))?\s*(AM|PM)/); if (!m) return 0; return ((+(m[1] ?? 0) % 12) + (m[3] === "PM" ? 12 : 0)) * 60 + +(m[2] ?? 0); };
const toTime = (n: number) => { const h = Math.floor(n / 60), mm = n % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`; };
function timesFor(slots: string[]) {
  const open = slots.map((x) => x.replace(/^(Tonight|Tomorrow|Sat|Sun|Mon|Tue|Wed|Thu|Fri) /, ""));
  const base = toMin(open[0] ?? "7:00 PM");
  /* Prototype: every pick gets a few open-seat times (Kaya, Dec 13: "hopefully there's multiple open sessions, so just
     show multiple options"). Made up around the real one, an hour apart. */
  const pre = (slots[0] ?? "").match(/^(Tonight|Tomorrow|Sat|Sun|Mon|Tue|Wed|Thu|Fri) /)?.[0] ?? "";
  const openMin = new Set<number>(open.map(toMin));
  for (const k of [-60, 60, 120]) { const n = base + k; if (openMin.size < 4 && n >= 9 * 60 && n <= 22 * 60 + 30) openMin.add(n); }
  const all = new Set<number>(openMin);
  for (let k = -3; k <= 3; k++) { const n = base + k * 30; if (n >= 9 * 60 && n <= 23 * 60) all.add(n); }
  return [...all].sort((x, y) => x - y).map((n) => ({ t: toTime(n), open: openMin.has(n), slot: slots[open.findIndex((o) => toMin(o) === n)] ?? (openMin.has(n) ? `${pre}${toTime(n)}` : toTime(n)) }));
}
/* Answer layouts: each kind of question opens with its own small module above the picks (Kaya, Dec 13: "a way to
   generate the UI automatically"). Points and Bilt Cash get a budget meter you fill by adding picks; tonight and
   classes get a timeline of when each one starts; date night and new-here get the map. */
function BudgetMeter({ used, total, unit, label }: { used: number; total: number; unit: "pts" | "$"; label: string }) {
  const over = used > total;
  const fmt = (n: number) => (unit === "pts" ? `${n.toLocaleString()} pts` : `$${n}`);
  return (
    <div className="max-w-[560px]">
      <div className="flex items-baseline justify-between text-[13.5px]"><span className="text-[#6b6b6b]">{fmt(used)} of {fmt(total)}{label ? ` ${label}` : ""}</span><span className={`font-medium ${over ? "text-[#b4432f]" : ""}`}>{over ? `${fmt(used - total)} over · take one off` : `${fmt(total - used)} left`}</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#eef0f2]"><div className={`h-full rounded-full transition-all duration-300 ${over ? "bg-[#f3b3aa]" : "bg-[#99d5ff]"}`} style={{ width: `${Math.min(100, (used / total) * 100)}%` }} /></div>
    </div>
  );
}
/* Tonight's timeline (Kaya, Dec 13): back to the time chips she liked, no names (those were cramped). Each chip
   follows the time picked on its card and slides there; the name shows on hover. */
function TimeStrip({ picks, chosen, onOpen }: { picks: Pick[]; chosen: (id: string) => string | undefined; onOpen: (p: Pick) => void }) {
  const strip = (t: string) => t.replace(/^(Tonight|Tomorrow|Sat|Sun) /, "");
  const at = picks.map((p) => ({ p, m: toMin(strip(chosen(p.id) ?? p.slots[0] ?? "7:00 PM")) }));
  const sorted = [...at].sort((a, b) => a.m - b.m);
  const lane: Record<string, boolean> = {};
  sorted.forEach((x, i) => { const prev = sorted[i - 1]; lane[x.p.id] = !!prev && x.m - prev.m < 75 && !lane[prev.p.id]; });
  const upOf = (id: string) => !!lane[id];
  const lo = 17 * 60, hi = 24 * 60;
  const x = (m: number) => `${Math.max(0, Math.min(100, ((m - lo) / (hi - lo)) * 100))}%`;
  return (
    <div className="max-w-[560px] pb-1 pt-1">
      <div className="relative h-[78px]">
        <div className="absolute inset-x-0 top-[54px] h-[3px] rounded-full bg-[#eef0f2]" />
        <span className="absolute left-0 top-[48px] size-[15px] rounded-full border-[3px] border-white bg-[#000a14] shadow" />
        <span className="absolute left-0 top-[64px] text-[11.5px] text-[#6b6b6b]">Now</span>
        <span className="absolute right-0 top-[64px] text-[11.5px] text-[#6b6b6b]">Midnight</span>
        {at.map(({ p, m }) => {
          const up = upOf(p.id);
          return (
            <button key={p.id} onClick={() => onOpen(p)} title={`${L(p.id).merchant} · ${toTime(m)}`} className="group absolute flex -translate-x-1/2 flex-col items-center transition-[left,top] duration-300 ease-out active:scale-100" style={{ left: x(m), top: up ? 0 : 24 }}>
              <span className="whitespace-nowrap rounded-full border border-[#e1e4e6] bg-white px-2 py-0.5 text-[11.5px] font-medium tabular-nums transition-colors group-hover:border-[#99d5ff] group-hover:bg-[#f0f7fe]">{toTime(m)}</span>
              <span className="w-px bg-[#c9d6e2] transition-[height] duration-300" style={{ height: up ? 31 : 7 }} />
              <span className="-mt-px size-[9px] rounded-full bg-[#99d5ff] ring-2 ring-white" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* Suggestion chips stay filled once tapped, so the thread shows which one you sent (Kaya, Dec 13). */
function SentChips({ options, onPick }: { options: string[]; onPick: (o: string) => void }) {
  const [sent, setSent] = useState<string[]>([]);
  return <Chips options={options} picked={sent} onPick={(o) => { setSent((x) => (x.includes(o) ? x : [...x, o])); onPick(o); }} />;
}
function Highlight({ icon, title, children }: { icon: keyof typeof MINI; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-[#f0f7fe] text-[#1f5a85]"><svg viewBox="0 0 20 20" className="size-[18px]" fill="currentColor"><path d={MINI[icon]} /></svg></span>
      <div className="min-w-0"><p className="text-[15px] font-medium">{title}</p><p className="mt-0.5 text-[14px] leading-snug text-[#6b6b6b]">{children}</p></div>
    </div>
  );
}
function Detail({ p, held, asking, onClose, onHold, onReview, onAsk }: { p: Pick; held: string | null; asking: boolean; onClose: () => void; onHold: (s: string, pay?: Pay, full?: boolean) => void; onCancel: () => void; onReview: () => void; onAsk: () => void }) {
  const l = L(p.id);
  const [pay, setPay] = useState<"points" | "cash">("points");
  const [slot, setSlot] = useState(p.slots[0] ?? "");
  const [bar, setBar] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = scroller.current, el = box.current;
    if (!root || !el) return;
    const io = new IntersectionObserver(([e]) => setBar(!!e && !e.isIntersecting && e.boundingClientRect.top < (e.rootBounds?.top ?? 0)), { root, rootMargin: "-72px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const off = discountOf(l);
  const times = l.regular ? timesFor(p.slots) : p.slots.map((x) => ({ t: x.replace(/^(Tonight|Tomorrow) /, ""), open: true, slot: x }));
  const full = !p.slots.includes(slot);
  const unit = full && l.regular ? l.regular : l.price;
  const free = unit === 0;
  const total = free ? "Free" : pay === "points" ? `${(pointsFor(unit) * 2).toLocaleString()} pts` : `$${unit * 2}`;
  const day = when(l);
  const book = () => onHold(slot, free ? undefined : pay, full);
  return (
    <aside ref={scroller} key={p.id} className="os-slide no-scrollbar relative [mask-image:linear-gradient(to_bottom,black_calc(100%-40px),transparent)] flex h-[calc(100vh-16px)] w-[min(520px,44vw)] shrink-0 flex-col overflow-y-auto rounded-[16px] max-lg:h-[90vh] max-lg:w-full max-lg:rounded-b-none max-lg:border-0 border border-[#e1e3e4] bg-white">
      <div className={`sticky top-0 z-20 -mb-[60px] flex h-[60px] shrink-0 items-center gap-3 border-b border-[#f0f0f0] bg-white px-5 transition-opacity ${bar ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-medium">{l.title}</p><p className="text-[12.5px] text-[#6b6b6b]"><span className="font-medium text-[#000a14]">{total}</span>{free ? "" : " for 2 seats"} · {slot}</p></div>
        {held ? <button onClick={onReview} className="h-10 whitespace-nowrap rounded-full bg-[#000a14] px-4 text-[14px] font-medium text-white">Review and pay</button> : <button onClick={book} className="h-10 rounded-full bg-[#000a14] px-6 text-[14px] font-medium text-white hover:bg-[#1a2430]">Book</button>}
        <button onClick={onClose} aria-label="Close listing" className="grid size-9 place-items-center rounded-full text-[18px] hover:bg-[#f0f0f0]">×</button>
      </div>

      <div className="relative mx-2.5 mt-2.5 h-[260px] shrink-0 overflow-hidden rounded-[14px]">
        <Art l={l} />
        <div className="absolute inset-x-4 top-4 flex items-center justify-between">
          <span className="rounded-full bg-white px-2.5 py-1 text-[12px] font-medium">{p.tag}</span>
          <span className="flex gap-2">
            <button onClick={onAsk} aria-label="Ask the concierge about this" title="Ask the concierge about this" className={`grid size-9 place-items-center rounded-full shadow-sm ${asking ? "bg-[#99d5ff]" : "bg-white hover:bg-[#f0f0f0]"}`}><svg viewBox="0 0 20 20" className="size-[15px]" fill="currentColor"><path d="M10 4.5a6 6 0 0 0-6 6V13h12v-2.5a6 6 0 0 0-6-6ZM3 14h14v1.5H3zM9 3h2v1.5H9z" /></svg></button>
            <button onClick={onClose} aria-label="Close listing" className="grid size-9 place-items-center rounded-full bg-white text-[18px] shadow-sm hover:bg-[#f0f0f0]">×</button>
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-7 p-6">
        <div>
          <h2 className="text-[26px] font-medium leading-[1.15] tracking-[-0.01em]">{l.title}</h2>
          <p className="mt-1.5 text-[15px] text-[#3d4247]">{l.category} in {l.neighborhood} · {day} {(p.slots[0] ?? "").replace(/^(Tonight|Tomorrow) /, "")}{l.seats ? ` · ${l.seats}${l.capacity ? ` of ${l.capacity}` : ""} seats left` : ""}</p>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#e1e3e4] rounded-[14px] border border-[#e1e3e4] py-3.5 text-center">
          <div className="px-2"><p className="text-[15px] font-medium">{l.source === "partner" ? "Bilt partner" : "Open seat"}</p><p className="text-[12px] text-[#6b6b6b]">{l.source === "partner" ? "Released to members" : "Found on their site"}</p></div>
          <div className="px-2"><p className="text-[15px] font-medium">{off > 0 ? `${off}% off` : free ? "Free" : `$${l.price}`}</p><p className="text-[12px] text-[#6b6b6b]">{off > 0 ? `was $${l.regular}` : "per seat"}</p></div>
          <div className="px-2"><p className={`text-[15px] font-medium ${l.seats && l.seats <= 3 ? "text-gold" : ""}`}>{l.seats ? `${l.seats} left` : day}</p><p className="text-[12px] text-[#6b6b6b]">{l.seats ? "seats" : "starts"}</p></div>
        </div>

        <div className="flex flex-col gap-5">
          <Highlight icon="spark" title="Why I surfaced this">{p.why}</Highlight>
          <Highlight icon="ticket" title={l.source === "partner" ? "Seats from the studio" : "Booked on their site"}>{l.source === "partner" ? `${l.merchant} released these seats to Bilt members.` : `Your concierge books it on ${l.merchant}’s own site.`}</Highlight>
        </div>

        <section ref={box} className="border-t border-[#f0f0f0] pt-7">
          <div className="flex items-center justify-between">
            <h3 className="text-[20px] font-medium">Book a seat</h3>
            <span className="text-[13.5px] text-[#6b6b6b]">{l.source === "partner" ? "Bilt partner" : `Books on ${l.merchant.replace(/\.$/, "")}’s site`}</span>
          </div>
          {held ? (
            <div className="mt-4 flex flex-col gap-3 rounded-[18px] bg-[#f4f5f6] p-4">
              <p className="text-[15px]"><span className="flex items-center gap-1.5 font-semibold"><span className="size-2 rounded-full bg-[#99d5ff]" />Saved for you</span><span className="mt-0.5 block text-[13.5px] text-[#6b6b6b]">{held} · 2 seats · pay within <Countdown minutes={10} />. Your order is in the chat.</span></p>
              <button onClick={onReview} className="h-11 rounded-full bg-[#000a14] text-[15px] font-medium text-white hover:bg-[#1a2430]">Review and pay</button>
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-3 rounded-[18px] bg-[#f4f5f6] py-3">
                {[["Date", day], ["Time", slot.replace(/^(Tonight|Tomorrow) /, "")], ["Seats", "2 seats"]].map(([k, v], i) => (
                  <div key={k} className={`px-4 ${i ? "border-l border-[#dfe2e4]" : ""}`}><p className="text-[12.5px] text-[#6b6b6b]">{k}</p><p className="mt-0.5 text-[16px]">{v}</p></div>
                ))}
              </div>
              <p className="mt-5 text-[14px] text-[#6b6b6b]">Select a time</p>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {times.map((x) => (
                  <button key={x.t} onClick={() => setSlot(x.slot)} aria-pressed={slot === x.slot} title={x.open ? "Open seat, below the regular price" : "Regular price"} className={`relative h-11 rounded-full border text-[15px] font-medium tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#99d5ff] ${slot === x.slot ? (x.open ? "border-transparent bg-[#99d5ff]" : "border-transparent bg-[#e6e8eb]") : x.open ? "border-[#99d5ff] bg-white hover:bg-[#f0f7fe]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>
                    {x.t}
                    {x.open && <span className="absolute -top-1.5 right-2 rounded-full bg-[#000a14] px-1.5 text-[10px] font-semibold leading-[16px] text-[#99d5ff]">{discountOf(l) > 0 ? `${discountOf(l)}% off` : "Open"}</span>}
                  </button>
                ))}
              </div>
              {l.regular && <p className="mt-2.5 flex items-center gap-1.5 text-[12.5px] text-[#6b6b6b]"><span className="size-2.5 rounded-full border border-[#99d5ff]" />Open seats, {discountOf(l)}% off<span className="ml-2 size-2.5 rounded-full border border-[#c4c7ca]" />Regular price</p>}
              <div className="mt-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[17px] font-semibold tabular-nums">{total}{free ? "" : <span className="text-[14px] font-normal text-[#6b6b6b]"> for 2 seats</span>}</p>
                  {!free && <p className="text-[13px] text-[#6b6b6b] tabular-nums">or {pay === "points" ? `$${unit * 2}` : `${(pointsFor(unit) * 2).toLocaleString()} pts`}{full ? " · regular price" : ""}</p>}
                </div>
                {!free && (
                  <span className="flex rounded-full bg-[#f0f0f0] p-0.5 text-[13px] font-medium">
                    {(["points", "cash"] as const).map((k) => <button key={k} onClick={() => setPay(k)} className={`h-8 rounded-full px-3.5 transition-colors ${pay === k ? "bg-white shadow-sm" : "text-[#6b6b6b]"}`}>{k === "points" ? "Points" : "Cash"}</button>)}
                  </span>
                )}
              </div>
              <button onClick={book} className="mt-4 h-12 w-full rounded-full bg-[#000a14] text-[15px] font-medium text-white hover:bg-[#1a2430]">Book {slot.replace(/^(Tonight|Tomorrow) /, "")}</button>
              <p className="mt-2.5 text-center text-[13px] text-[#6b6b6b]">Nothing is charged until you pay. Seats are saved for 10 minutes while you do.</p>
            </>
          )}
        </section>

        <div className="border-t border-[#f0f0f0] pt-7"><p className="font-serif text-[17px] leading-relaxed">{l.description}</p></div>

        <section className="border-t border-[#f0f0f0] pt-7">
          <h3 className="text-[18px] font-medium">Where it is</h3>
          <RealMap picks={[p]} sel={0} onSel={() => {}} className="mt-3 h-[200px] overflow-hidden rounded-[14px]" />
          <p className="mt-3 text-[14px]">{l.address ?? l.neighborhood}</p>
          <p className="text-[13px] text-[#6b6b6b]">{l.neighborhood} · your home is the blue pin</p>
        </section>

        <section className="border-t border-[#f0f0f0] pt-7">
          <h3 className="text-[18px] font-medium">About {l.merchant.replace(/\.$/, "")}</h3>
          <div className="mt-3 flex items-center gap-4 rounded-[18px] border border-[#e1e3e4] p-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#000a14] text-[16px] font-semibold text-[#99d5ff]">{initials(l.merchant)}</span>
            <div className="min-w-0"><p className="text-[16px] font-medium">{l.merchant}</p><p className="text-[13.5px] text-[#6b6b6b]">{l.category} · {l.neighborhood}</p><p className="mt-1 text-[13px] text-[#6b6b6b]">{l.source === "partner" ? "Bilt partner. Releases unsold seats to members." : "Not a partner yet. Your concierge books on their site."}</p></div>
          </div>
        </section>
      </div>
    </aside>
  );
}

/* Step-by-step questions (Kaya, Dec 13: "some kind of few-step form ... how ChatGPT does it"). Before it searches, the
   concierge asks one thing at a time. Its own guess is preselected and marked Suggested, so Skip just keeps it; a tap
   moves to the next step; number keys work too. When the last step is answered it starts looking. */
const QUESTIONS: [string, string[]][] = [
  ["Where should I look?", ["Near home", "Near me now", "Near work"]],
  ["What are you in the mood for?", ["Date night", "Fitness", "Make something", "Anything"]],
  ["How many seats?", ["1 seat", "2 seats", "4 seats"]],
  ["When?", ["Tonight", "Tomorrow", "This week"]],
];

/* ChatGPT turns the answered question into the member's own message. Same here: the answers become one sentence. */

/* Thumbs on each reply are live (Kaya, Dec 12: "this should be clickable"). Up = more like this. Down asks one quick
   why, same reasons as "Not for me" on a card, then folds to a thank-you. Tap again to undo. */
const FEEDBACK_WHY = ["Not my thing", "Too pricey", "Wrong time", "Too far"];
function Feedback() {
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const btn = (v: "up" | "down", label: string) => (
    <button onClick={() => { setVote(vote === v ? null : v); setWhy(null); }} aria-label={label} aria-pressed={vote === v}
      className={`grid size-7 place-items-center rounded-full transition-colors ${vote === v ? (v === "up" ? "bg-[#e8f5ee] text-[#1f8a4c]" : "bg-[#fdecec] text-[#c2413a]") : "hover:bg-[#f0f0f0] hover:text-[#000a14]"}`}>
      <Icon name={v === "up" ? "thumbUp" : "thumbDown"} size={16} />
    </button>
  );
  return (
    <div className="flex flex-col gap-2 text-[#696b6d]">
      <div className="flex items-center gap-1">
        {btn("up", "Good suggestions")}{btn("down", "Not helpful")}
        <span className="ml-1.5 text-[11px]">{vote === "up" ? "Thanks. I’ll find more like this." : vote === "down" && why ? `Got it. Fewer “${why.toLowerCase()}” picks.` : "Now"}</span>
      </div>
      {vote === "down" && !why && (
        <div className="os-rise flex flex-wrap items-center gap-2">
          <span className="text-[12.5px]">What was off?</span>
          {FEEDBACK_WHY.map((r) => (
            <button key={r} onClick={() => setWhy(r)} className="h-8 rounded-full border border-[#e1e4e6] bg-white px-3 text-[13px] font-medium text-[#000a14] hover:border-[#b3b7bb]">{r}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Refine({ onDone }: { onDone: (q: string) => void }) {
  const [what, setWhat] = useState<string[]>(["Anything"]);
  const [time, setTime] = useState("Tonight");
  return (
    <div className="flex max-w-[520px] flex-col gap-4 rounded-[16px] border border-[#e1e3e4] p-4">
      <div><p className="pb-2 text-[13px] font-medium">What are you in the mood for?</p>
        <Chips multi options={["Fitness", "Make something", "Live music", "Comedy", "Wellness", "Anything"]} picked={what} onPick={(o) => setWhat((w) => (o === "Anything" ? ["Anything"] : w.includes(o) ? w.filter((x) => x !== o) : [...w.filter((x) => x !== "Anything"), o]))} /></div>
      <div><p className="pb-2 text-[13px] font-medium">When?</p><Chips options={["Tonight", "Tomorrow", "This weekend"]} picked={[time]} onPick={setTime} /></div>
      <button onClick={() => onDone(what.includes("Fitness") ? "fitness" : what.some((w) => ["Live music", "Comedy"].includes(w)) ? "date" : "tonight")} className="h-11 rounded-full bg-[#000a14] text-[14px] font-medium text-white">Show {what.includes("Anything") ? 9 : what.length * 2 + 1} options</button>
    </div>
  );
}

const SLOT_OF = (id: string) => Object.values(SETS).flatMap((x) => x.picks).find((p) => p.id === id)?.slots[0] ?? LISTINGS.find((l) => l.id === id)?.slot ?? "7:00 PM";
const CTX_SUGGEST = ["Book 2 seats", "Anything similar but cheaper?", "Watch for this next week", "What's it like?"];

/* Every context answer ends with a next step (Kaya, Dec 13: "make sure there's no dead ends"). */
function CtxNext({ l, skip, onSend }: { l: Listing; skip: string; onSend: (q: string) => void }) {
  const all: [string, string][] = [["hold", "Book 2 seats"], ["similar", "Find something cheaper like this"], ["watch", `Tell me when ${l.merchant} opens seats again`], ["about", "Tell me more about it"]];
  return <SentChips options={all.filter(([k]) => k !== skip).map(([, q]) => q)} onPick={onSend} />;
}
function CtxAnswer({ t, onSend, card }: { t: Turn; onSend: (q: string) => void; card: (p: Pick) => React.ReactNode }) {
  const l = L(t.ctx as string);
  if (t.kind === "hold") return <p className="text-[15px] leading-[22px]">Done. Your order is just below.</p>;
  if (t.kind === "watch")
    return (
      <div className="flex max-w-[560px] flex-col gap-2 rounded-[16px] border border-[#e1e3e4] p-4">
        <span className="text-[12px] font-medium text-good">Watching</span>
        <p className="text-[16px] leading-[1.6]">Tell me when <u className="underline-offset-4">{l.category.toLowerCase()} at {l.merchant}</u> opens <u className="underline-offset-4">next week</u> for <u className="underline-offset-4">2 seats</u> under <u className="underline-offset-4">${l.regular ?? l.price}</u>.</p>
        <Why text={`You asked me to watch ${l.merchant} from this card. Tap any underlined word to change it.`} />
        <CtxNext l={l} skip="watch" onSend={onSend} />
      </div>
    );
  if (t.kind === "similar") {
    const alts = ["open-mic", "book-talk", "salsa"].filter((id) => id !== l.id).slice(0, 2).map(L);
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] leading-[22px]">Two cheaper picks like <b className="font-medium">{l.title}</b>, both near home:</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-3">
          {alts.map((a) => card({ id: a.id, tag: a.price === 0 ? "Free" : `$${l.price - a.price} less`, slots: [SLOT_OF(a.id)], line: a.description, why: `Cheaper than ${l.title}, and near home.` }))}
        </div>
        <CtxNext l={l} skip="similar" onSend={onSend} />
      </div>
    );
  }
  const q = t.you.toLowerCase();
  if (/^(thanks|thank you|ty|ok|okay|cool|great|nice|perfect)\b/.test(q))
    return (
      <div className="flex max-w-[560px] flex-col gap-2">
        <p className="text-[15px] leading-[22px]">Anytime. {l.seats ? `${l.seats} seats are still open at ${l.merchant.replace(/\.$/, "")}. ` : ""}Want to book before they go?</p>
        <CtxNext l={l} skip="about" onSend={onSend} />
      </div>
    );
  const both = (m: React.ReactNode, chips: string[] = []) => (
    <div className="flex max-w-[560px] flex-col gap-2">
      <p className="text-[15px] leading-[22px]">{m}</p>
      <SentChips options={chips.length ? chips : ["Book 2 seats", "Anything similar but cheaper?"]} onPick={onSend} />
    </div>
  );
  const pts = (d: number) => `${pointsFor(d).toLocaleString()} pts`;
  if (/better|or the|compare|versus|\bvs\b/.test(q)) {
    const words = q.split(/\W+/).filter((w) => w.length > 3);
    const o = LISTINGS.find((x) => x.id !== l.id && words.some((w) => `${x.title} ${x.merchant} ${x.category}`.toLowerCase().includes(w)));
    if (o) {
      const rows: [string, string, string][] = [["When", SLOT_OF(l.id), SLOT_OF(o.id)], ["Price, 2 seats", `${pts(l.price * 2)} · $${l.price * 2}`, `${pts(o.price * 2)} · $${o.price * 2}`], ["Where", l.neighborhood, o.neighborhood], ["Seats left", String(l.seats ?? "[?]"), String(o.seats ?? "[?]")]];
      const cheaper = l.price <= o.price ? l : o;
      return (
        <div className="flex max-w-[560px] flex-col gap-3">
          <div className="overflow-hidden rounded-[16px] border border-[#e1e3e4] text-[14px]">
            <div className="grid grid-cols-[110px_1fr_1fr] bg-[#f8f8f8] px-3.5 py-2.5 font-medium"><span /><span>{l.title}</span><span>{o.title}</span></div>
            {rows.map(([k, a, b]) => <div key={k} className="grid grid-cols-[110px_1fr_1fr] border-t border-[#eef0f1] px-3.5 py-2.5"><span className="text-[#6b6b6b]">{k}</span><span className="tabular-nums">{a}</span><span className="tabular-nums">{b}</span></div>)}
          </div>
          <p className="text-[15px] leading-[22px]"><b className="font-medium">If price matters most, {cheaper.title}.</b> Otherwise it comes down to which time suits you.</p>
          <SentChips options={[`Book ${l.merchant.replace(/\.$/, "")}`, `Book ${o.merchant.replace(/\.$/, "")}`]} onPick={onSend} />
        </div>
      );
    }
  }
  if (/cancel|refund|something comes up/.test(q)) return both(<>{l.merchant}&rsquo;s cancellation rule isn&rsquo;t in the listing [?], so I can&rsquo;t promise a refund if you cancel. What is promised: if the booking fails on their side, you&rsquo;re refunded in full.</>, ["Book anyway", "Watch for this next week"]);
  if (/included|include|extra|hidden/.test(q)) return both(<>From the listing: &ldquo;{l.description}&rdquo; Anything not written there isn&rsquo;t promised [?]. The price you see, {pts(l.price)} or ${l.price} a seat, is all you pay us.</>);
  if (/bring|wear|need anything/.test(q)) return both(<>From the listing: &ldquo;{l.description}&rdquo; It doesn&rsquo;t mention anything else to bring [?].</>);
  if (/get there|directions|how far|address|where is/.test(q)) return both(<><b className="font-medium">{l.address ?? `${l.merchant}, ${l.neighborhood}`}</b>. Directions open in Google Maps.</>, ["Book 2 seats"]);
  if (/good deal|worth|saving|discount/.test(q)) return both(l.regular ? <><b className="font-medium">Yes: {discountOf(l)}% off.</b> It&rsquo;s usually ${l.regular} a seat; here it&rsquo;s ${l.price} or {pts(l.price)}. For 2 seats you save ${(l.regular - l.price) * 2}.</> : <>There&rsquo;s no regular price listed to compare with [?]. It&rsquo;s ${l.price} or {pts(l.price)} a seat.</>);
  if (/how much|points|price|cost/.test(q)) return both(<>For 2 seats: <b className="font-medium">{pts(l.price * 2)}</b> or ${l.price * 2}. You have 31,200 points, so you&rsquo;d have {(31200 - pointsFor(l.price * 2)).toLocaleString()} left.</>);
  if (/what time|when|start|end|how long|duration/.test(q))
    return (
      <div className="flex max-w-[560px] flex-col gap-2">
        <p className="text-[15px] leading-[22px]"><b className="font-medium">{l.title}</b> starts {when(l).toLowerCase()} at {SLOT_OF(l.id).replace(/^(Tonight|Tomorrow) /, "")}. The listing doesn&rsquo;t say when it ends, so I&rsquo;d check with {l.merchant} if that matters.</p>
        <CtxNext l={l} skip="about" onSend={onSend} />
      </div>
    );
  return (
    <div className="flex max-w-[560px] flex-col gap-2">
      <Serif>{l.description}</Serif>
      <p className="text-[15px] leading-[22px]">It&rsquo;s at {l.merchant} in {l.neighborhood}. {l.seats ? `${l.seats} seats left. ` : ""}Want to book it, or find something similar?</p>
      <CtxNext l={l} skip="about" onSend={onSend} />
    </div>
  );
}

/* Hold rules (Kaya's brainstorm doc: "I am free Thursday night this week and want to do something artsy. If a pottery
   or tufting event on Open Seats is available, book it for me as long as it's between 5-9"). Kaya, Dec 12: "not fully
   automonous boking should be allowed". So the agent only watches and holds; the member always taps to pay and book.
   "Simulate a match" stands in for a real release. */
/* Watch, created the ChatGPT way (Kaya, Dec 12): the ask creates the watch right away and the chat confirms it with a
   small pill, like a ChatGPT task pill. Only what the member said is used; the rest are safe defaults (near home, 1 seat,
   no price limit). One question follows, the consent one: hold a seat, or just tell me (default until answered).
   Edit on the pill opens the full sentence. The match comes back later in the same thread and quotes the watch. */
/* Form in the chat (Kaya, Dec 13, from a ChatGPT recording): a titled card of numbered questions, one list of choices
   each, and the answers the concierge can already guess are picked before the member sees it (that's the agent
   part). Submitting turns the answers into the member's message, line by line, so the thread reads like they typed
   it. Picks the concierge made say "Suggested" until the member touches them. */
type FormQ = { key: string; q: string; options: string[]; pick?: string; why?: string; text?: string };
function FormCard({ title, intro, questions, submit, lead, onSubmit }: { title: string; intro?: string; questions: FormQ[]; submit: string; lead: string; onSubmit: (text: string, answers: [string, string][]) => void }) {
  /* One question per card (Kaya, Dec 13: "I don't want one long thing I have to scroll ... small little cards, press
     next, see how many more"). Segments on top show where you are; Back and Next move; the last card sends. */
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(questions.map((x) => [x.key, x.pick ?? ""])));
  const [step, setStep] = useState(0);
  const [sent, setSent] = useState(false);
  const set = (k: string, v: string) => setVals((o) => ({ ...o, [k]: v }));
  const x = questions[step];
  const last = step === questions.length - 1;
  const go = () => {
    const answers = questions.map((y) => [y.key, vals[y.key] ?? ""] as [string, string]);
    setSent(true);
    onSubmit(`${lead}\n${questions.filter((y) => vals[y.key]).map((y) => `${y.key}: ${vals[y.key]}`).join("\n")}`, answers);
  };
  if (sent) return (
    <div className="flex w-full max-w-[460px] items-center gap-3 rounded-[20px] border border-[#e1e3e4] bg-white px-4 py-3">
      <span className="grid size-8 place-items-center rounded-full bg-[#f0f7fe] text-[14px] text-[#1f5a85]">✓</span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{title}</span><span className="text-[12.5px] text-[#6b6b6b]">Sent · {questions.length} answers</span></span>
    </div>
  );
  if (!x) return null;
  const canNext = x.text !== undefined || !!vals[x.key];
  return (
    <div className="w-full max-w-[460px] rounded-[22px] border border-[#e1e3e4] bg-white px-5 pb-4 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        <span className="text-[12.5px] tabular-nums text-[#6b6b6b]">{step + 1} of {questions.length}</span>
      </div>
      <div className="mt-2.5 flex gap-1" aria-hidden>{questions.map((y, k) => <button key={y.key} tabIndex={-1} onClick={() => setStep(k)} className={`h-1 flex-1 rounded-full transition-colors ${k < step ? "bg-[#000a14]" : k === step ? "bg-[#99d5ff]" : "bg-[#e6e8eb]"}`} />)}</div>
      {step === 0 && intro && <p className="mt-3 text-[12.5px] leading-[17px] text-[#6b6b6b]">{intro}</p>}
      <div key={x.key} className="os-reveal mt-4 min-h-[188px]">
        <p className="text-[17px] font-medium leading-snug">{x.q}</p>
        {x.text !== undefined ? (
          <textarea value={vals[x.key]} onChange={(e) => set(x.key, e.target.value)} placeholder={x.text} rows={3} autoFocus className="mt-3 w-full resize-none rounded-[14px] border border-[#e1e3e4] px-3.5 py-2.5 text-[14.5px] outline-none placeholder:text-[#9a9da0] focus:border-[#99d5ff]" />
        ) : (
          <div role="radiogroup" aria-label={x.q} className="mt-2">
            {x.options.map((o) => {
              const on = vals[x.key] === o;
              return (
                <button key={o} role="radio" aria-checked={on} onClick={() => set(x.key, o)} className="flex w-full items-center gap-3 py-[7px] text-left text-[15px]">
                  <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] transition-colors ${on ? "border-[#000a14] bg-[#000a14]" : "border-[#c4c7ca]"}`}>{on && <span className="size-[7px] rounded-full bg-white" />}</span>
                  <span className={on ? "font-medium" : "text-[#3d4247]"}>{o}</span>
                  {/* Why it's pre-picked sits on the suggested option itself, quiet and to the right (Kaya, Dec 13). */}
                  {x.why && o === x.pick && <span className="ml-auto pl-3 text-right text-[12px] text-[#6b8aa6]">{x.why}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2">
        {step > 0 && <button onClick={() => setStep(step - 1)} className="h-11 rounded-full border border-[#e1e4e6] px-5 text-[14.5px] font-medium hover:border-[#b3b7bb]">Back</button>}
        <span className="flex-1" />
        <button onClick={() => (last ? go() : setStep(step + 1))} disabled={!canNext} className="h-11 rounded-full bg-[#000a14] px-6 text-[14.5px] font-medium text-white hover:bg-[#1a2430] disabled:opacity-40">{last ? submit : "Next"}</button>
      </div>
    </div>
  );
}

/* "Give me a form": the find-something form. Likely answers come from what the prototype knows about the member:
   home is saved, most bookings are for two, they have 12,000 points, and it's evening. */
function FindForm({ onSubmit }: { onSubmit: (text: string, answers: [string, string][]) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] leading-[22px]">Sure. I filled in what I could guess; change anything that&rsquo;s off and I&rsquo;ll find seats that fit.</p>
      <FormCard title="Find open seats" lead="Find open seats with these preferences:" submit="Find my seats" onSubmit={onSubmit} questions={[
        { key: "Where", q: "Where?", options: ["Near home", "Near work", "Near me now", "Anywhere in NYC"], pick: "Near home", why: "Suggested · your saved home" },
        { key: "When", q: "When?", options: ["Tonight", "Tomorrow", "This weekend", "Any day this week"], pick: "Tonight", why: "Suggested · it's evening" },
        { key: "What", q: "What kind of thing?", options: ["Anything", "Make something (pottery, cooking)", "Move (fitness, dance)", "Watch or listen (music, comedy)", "Relax (sauna, spa)"], pick: "Anything" },
        { key: "Seats", q: "How many seats?", options: ["1", "2", "3", "4+"], pick: "2", why: "Suggested · you usually book 2" },
        { key: "Budget", q: "Budget per seat?", options: ["Free only", "Under $25", "Under $50", "Any price"], pick: "Under $50" },
        { key: "Pay with", q: "Pay with?", options: ["Points", "Bilt Cash", "Card"], pick: "Points", why: "Suggested · 12,000 pts available" },
        { key: "Anything else", q: "Anything else?", options: [], text: "A vibe, an accessibility need, someone's birthday…" },
      ]} />
    </div>
  );
}

/* Watches, round 3 (Kaya, Dec 13: "based on a chat request sent in natural language, we should be able to parse things
   out about requirements, then confirm whether the request is correct, and then users can edit it"). Three steps:
   1) read the message into fields, each marked "From you" or "Default"; 2) the member checks and edits them, nothing
   runs yet; 3) Start watching turns it into a compact watch card with Edit, Pause and Delete. A watch never pays: at
   most it saves seats for 10 minutes and waits for the member's tap. */
type WField = { key: string; label: string; value: string; from: "you" | "default"; options: string[] };
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
function parseWatch(q: string): WField[] {
  const s = q.toLowerCase();
  const f = (key: string, label: string, found: string | null, fallback: string, options: string[]): WField => ({ key, label, value: found ?? fallback, from: found ? "you" : "default", options: [...new Set([found ?? fallback, ...options])] });
  const topic = topicOf(q)?.label.toLowerCase() ?? nounOf(q) ?? (/artsy|creative/.test(s) ? "anything artsy" : null);
  const both = /pottery|ceramic/.test(s) && /tufting|rug/.test(s) ? "pottery or tufting" : null;
  const day = DAYS.find((d) => s.includes(d));
  const dayV = day ? day.replace(/^./, (c) => c.toUpperCase()) : /weekend/.test(s) ? "this weekend" : /tonight/.test(s) ? "tonight" : /weeknight/.test(s) ? "any weeknight" : null;
  const range = s.match(/between (\d{1,2})\s*(?:-|to|and)\s*(\d{1,2})/) ?? s.match(/(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\s*(?:pm)?/);
  const timeV = range ? `${range[1]}–${range[2]} PM` : /after (\d{1,2})/.test(s) ? `after ${s.match(/after (\d{1,2})/)?.[1]} PM` : /night|evening/.test(s) ? "after 5 PM" : /morning/.test(s) ? "before noon" : /afternoon/.test(s) ? "12–5 PM" : null;
  const whereV = /near (my )?(work|office)/.test(s) ? "near work" : /near me/.test(s) ? "near me now" : /near home/.test(s) ? "near home" : null;
  const n = s.match(/\b(\d)\s*(?:seats?|people|tickets?)\b|for (\d)\b/);
  const seatsV = n ? `${n[1] ?? n[2]} seats` : /two of us|me and my|partner|boyfriend|girlfriend|date/.test(s) ? "2 seats" : null;
  const price = s.match(/(?:under|below|up to|max|less than) \$?(\d+)/);
  const priceV = price ? `up to $${price[1]} a seat` : null;
  const actV = /hold|book it|save (it|a seat)|grab/.test(s) ? "save seats for 10 min, then I pay" : /tell me|let me know|notify/.test(s) ? "just tell me" : null;
  const untilV = /this (week|thursday|friday|weekend)/.test(s) ? "after this week" : null;
  return [
    f("what", "Looking for", both ?? topic, "anything", ["pottery or tufting", "anything artsy", "anything"]),
    f("day", "Day", dayV, "any day", ["Thursday", "any weeknight", "this weekend", "any day"]),
    f("time", "Time", timeV, "any time", ["after 5 PM", "5–9 PM", "any time"]),
    f("where", "Where", whereV, "near home", ["near home", "near work", "near me now"]),
    f("seats", "Seats", seatsV, "1 seat", ["1 seat", "2 seats", "3 seats", "4 seats"]),
    f("price", "Price", priceV, "no limit", ["no limit", "up to $30 a seat", "up to $50 a seat", "up to $70 a seat"]),
    f("act", "When one opens", actV, "just tell me", ["just tell me", "save seats for 10 min, then I pay"]),
    f("until", "Ends", untilV, "once I book one", ["once I book one", "after this week", "until I stop it"]),
  ];
}
const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const eye = <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" /><circle cx="8" cy="8" r="2" /></svg>;


const WATCH_Q: Record<string, string> = { what: "What should I watch for?", day: "Which day?", time: "What time?", where: "Where?", seats: "How many seats?", price: "Price limit per seat?", act: "When a seat opens?", until: "When should I stop?" };
const norm = (v: string) => (/day$/.test(v) && !/^any/i.test(v) ? v : v.charAt(0).toLowerCase() + v.slice(1));
const watchQs = (fields: WField[]): FormQ[] => fields.map((x) => ({ key: x.label, q: WATCH_Q[x.key] ?? x.label, options: x.options.map(cap1), pick: cap1(x.value), why: x.from === "you" ? "From your message" : "Suggested" }));
/* Proactive watch (Kaya, Dec 13: "you don't want to have to go to the watch page ... it should automatically suggest,
   hey, you want me to watch out for this?"). When a search comes up short, the reply ends with an offer already filled
   in from the ask. One tap starts it; Edit opens the same step form as a typed watch, right here. Nothing is paid by
   a watch. Prototype only: starting it doesn't add it to the Watches page yet [?]. */
function WatchOffer({ q, why }: { q: string; why: string }) {
  const [fields, setFields] = useState(() => parseWatch(q));
  const [stage, setStage] = useState<"offer" | "editing" | "on" | "off">("offer");
  const v = (k: string) => fields.find((x) => x.key === k)?.value ?? "";
  const facts = [v("what"), v("day"), v("time"), v("where"), v("price")].filter((x) => x && !/^any|no limit/.test(x));
  const summary = facts.map(cap1).join(" · ");
  if (stage === "off") return <p className="os-reveal text-[13px] text-[#8f9294]">OK, no watch. Ask me anytime.</p>;
  if (stage === "editing")
    return (
      <div className="os-reveal">
        <FormCard title="New watch" lead="Watch for open seats like this:" submit="Start watching" questions={watchQs(fields)} onSubmit={(_, ans) => { setFields((fs) => fs.map((x) => { const a = ans.find(([k]) => k === x.label)?.[1]; return a ? { ...x, value: norm(a), from: "you" } : x; })); setStage("on"); }} />
      </div>
    );
  if (stage === "on")
    return (
      <div className="os-reveal flex w-full max-w-[560px] items-center gap-3 rounded-[18px] bg-[#f0f7fe] px-4 py-3">
        <span className="text-[#1f5a85]"><AiMark size={17} /></span>
        <p className="min-w-0 flex-1 text-[14px] leading-[19px]"><b className="font-semibold">Watching.</b> <span className="text-[#3d4247]">{summary}. I&rsquo;ll {v("act").startsWith("save") ? "save a seat and ping you" : "ping you"} when one opens.</span></p>
        <button onClick={() => setStage("editing")} className="shrink-0 text-[13px] font-medium text-[#3d64a0] hover:underline">Edit</button>
        <button onClick={() => setStage("offer")} className="shrink-0 text-[13px] font-medium text-[#6b6b6b] hover:text-[#000a14]">Undo</button>
      </div>
    );
  return (
    <div className="os-reveal w-full max-w-[560px] rounded-[18px] border border-[#e1e4e6] p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-[#f0f7fe] text-[#1f5a85]"><AiMark size={16} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-semibold">Want me to watch for more?</p>
          <p className="mt-0.5 text-[13.5px] leading-[19px] text-[#6b6b6b]">{why} I&rsquo;ll tell you the moment a seat opens.</p>
          <p className="mt-2 text-[13px] font-medium text-[#3d4247]">{summary}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 pl-11">
        <button onClick={() => setStage("on")} className="h-8 rounded-[10px] bg-[#000a14] px-3.5 text-[13px] font-semibold text-white hover:bg-[#1a2430]">Watch for this</button>
        <button onClick={() => setStage("editing")} className="h-8 rounded-[10px] bg-[#eef0f2] px-3.5 text-[13px] font-semibold hover:bg-[#e3e6e9]">Edit</button>
        <button onClick={() => setStage("off")} className="h-8 px-2.5 text-[13px] text-[#8f9294] hover:text-[#000a14]">No thanks</button>
      </div>
    </div>
  );
}
function RuleAnswer({ q, preset, onPost }: { q: string; preset?: [string, string][] | undefined; onPost: (text: string, form: [string, string][]) => void }) {
  const [fields, setFields] = useState(() => { const f = parseWatch(q); return preset ? f.map((x) => { const v = preset.find(([k]) => k === x.label)?.[1]; return v ? { ...x, value: norm(v) } : x; }) : f; });
  const [stage, setStage] = useState<"confirm" | "sent" | "active" | "paused" | "editing" | "cancelled" | "deleted">(preset ? "active" : "confirm");
  const [match, setMatch] = useState<"none" | "found" | "held" | "booked" | "skipped">("none");
  const v = (k: string) => fields.find((x) => x.key === k)?.value ?? "";
  const hold = v("act").startsWith("save");
  const seats = Number(v("seats").match(/\d/)?.[0] ?? 1);
  const l = L(listingsFor(q)?.ids[0] ?? "wheel-101");
  const title = `${cap1(v("what"))} · ${cap1(v("day"))}${v("time") !== "any time" ? `, ${v("time")}` : ""}`;
  const sentence = `${cap1(v("what"))}, ${v("day")}, ${v("time")}, ${v("where")}, ${v("seats")}, ${v("price")}.`;
  const unsure = fields.filter((x) => x.from === "default").length;

  if (stage === "cancelled") return <p className="text-[15px] leading-[22px] text-[#6b6b6b]">OK, no watch. Ask me anytime to set one up.</p>;
  if (stage === "deleted") return <p className="text-[15px] leading-[22px] text-[#6b6b6b]">Watch deleted. Nothing else changed.</p>;
  if (stage === "confirm" || stage === "sent") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] leading-[22px]"><b className="font-medium">Here&rsquo;s the watch I&rsquo;d set up.</b> I picked what you said and filled in the rest{unsure > 0 ? ` (${unsure} of them)` : ""}. Change anything, then start it.</p>
        <FormCard title="New watch" intro="I never pay for you. At most I save seats for 10 minutes and wait for your tap." lead="Watch for open seats like this:" submit="Start watching" questions={watchQs(fields)} onSubmit={(text, form) => { setStage("sent"); onPost(text, form); }} />
        {stage === "confirm" && <button onClick={() => setStage("cancelled")} className="self-start text-[13px] text-[#6b6b6b] underline underline-offset-4">Not now</button>}
      </div>
    );
  }
  if (stage === "editing") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] leading-[22px]"><b className="font-medium">Edit your watch.</b></p>
        <FormCard title={title} lead="" submit="Save changes" questions={watchQs(fields)} onSubmit={(_, form) => { setFields(fields.map((x) => { const v = form.find(([k]) => k === x.label)?.[1]; return v ? { ...x, value: norm(v) } : x; })); setStage("active"); }} />
        <button onClick={() => setStage("active")} className="self-start text-[13px] text-[#6b6b6b] underline underline-offset-4">Cancel</button>
      </div>
    );
  }
  return (
    <div className="flex max-w-[560px] flex-col gap-3">
      <p className="text-[15px] leading-[22px]">{stage === "paused" ? "Paused. I won’t look until you resume." : <>Watching. {hold ? "When a seat opens I’ll save it for 10 minutes and message you to pay." : "When a seat opens I’ll message you right away."}</>}</p>
      <div className="flex items-center gap-3 rounded-[20px] border border-[#e1e3e4] bg-white p-2.5 pr-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f0f7fe] text-[#1f5a85]">{eye}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{title}</span><span className="block truncate text-[12.5px] text-[#6b6b6b]">{cap1(v("where"))} · {v("seats")} · {v("price")} · {hold ? "saves seats" : "tells you"}</span></span>
        <span className={`flex shrink-0 items-center gap-1.5 text-[12.5px] font-medium ${stage === "active" ? "text-[#1f5a85]" : "text-[#8f9294]"}`}><span className={`size-1.5 rounded-full ${stage === "active" ? "bg-[#99d5ff]" : "bg-[#b3b7bb]"}`} />{stage === "active" ? "Watching" : "Paused"}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button onClick={() => setStage("editing")} className="h-9 rounded-full border border-[#e1e4e6] px-3.5 text-[13.5px] font-medium hover:border-[#b3b7bb]">Edit</button>
        <button onClick={() => setStage(stage === "active" ? "paused" : "active")} className="h-9 rounded-full border border-[#e1e4e6] px-3.5 text-[13.5px] font-medium hover:border-[#b3b7bb]">{stage === "active" ? "Pause" : "Resume"}</button>
        <button onClick={() => setStage("deleted")} className="h-9 rounded-full border border-[#e1e4e6] px-3.5 text-[13.5px] font-medium text-[#6b6b6b] hover:border-[#b3b7bb]">Delete</button>
        <a href="/desktop/concierge?tab=watches" className="grid h-9 place-items-center rounded-full border border-[#e1e4e6] px-3.5 text-[13.5px] font-medium hover:border-[#b3b7bb]">All watches</a>
        {stage === "active" && match === "none" && <button onClick={() => setMatch(hold ? "held" : "found")} className="ml-1 text-[13px] text-[#6b6b6b] underline underline-offset-4">Prototype: simulate a match</button>}
      </div>

      {match !== "none" && (
        <>
          <div className="os-reveal mt-2 flex items-center gap-3 text-[12px] text-[#8f9294]"><span className="h-px flex-1 bg-[#ebedef]" />Later · {cap1(v("day") === "any day" ? "today" : v("day"))}<span className="h-px flex-1 bg-[#ebedef]" /></div>
          <p className="os-reveal text-[15px] leading-[22px]">{match === "held" || match === "booked" ? "A seat opened that fits your watch, so I saved it like you asked." : "A seat just opened that fits your watch."}</p>
          <div className="os-reveal overflow-hidden rounded-[22px] border border-[#e1e3e4]">
            <div className="flex items-center gap-2 bg-[#f8f8f8] px-4 py-2.5 text-[12.5px] text-[#6b6b6b]">{eye}<span className="truncate">Your watch: {sentence}</span></div>
            <div className="flex gap-3 p-4">
              <span className="size-16 shrink-0 overflow-hidden rounded-[12px]"><Art l={l} small /></span>
              <div className="min-w-0 flex-1">
                {match === "held" && <span className="text-[12px] font-medium text-[#1f5a85]">Saved for you · not paid · <Countdown minutes={10} /> left</span>}
                {match === "found" && <span className="text-[12px] font-medium text-gold">Just opened · not saved</span>}
                {match === "booked" && <span className="text-[12px] font-medium text-[#1f5a85]">Booked · you paid</span>}
                {match === "skipped" && <span className="text-[12px] font-medium text-[#6b6b6b]">Passed · nothing charged</span>}
                <p className="mt-0.5 text-[16px] font-medium leading-snug">{l.title}</p>
                <p className="mt-0.5 text-[13px] text-[#6b6b6b]">{l.merchant} · {SLOT_OF(l.id)} · {seats} {seats === 1 ? "seat" : "seats"} · {pointsFor(l.price * seats).toLocaleString()} pts or ${l.price * seats}</p>
              </div>
            </div>
            {(match === "found" || match === "held") && (
              <div className="flex gap-2 border-t border-[#f0f0f0] p-4">
                {match === "found" ? <><TimeBtn onClick={() => setMatch("held")}>Save it</TimeBtn><TimeBtn ghost onClick={() => setMatch("skipped")}>Pass</TimeBtn></> : <><TimeBtn onClick={() => setMatch("booked")}>Pay {pointsFor(l.price * seats).toLocaleString()} pts</TimeBtn><TimeBtn ghost onClick={() => setMatch("skipped")}>Let it go</TimeBtn></>}
              </div>
            )}
            {match === "booked" && <p className="border-t border-[#f0f0f0] px-4 py-3 text-[13px] text-[#6b6b6b]">{v("until") === "once I book one" ? "Your watch is done." : "Your watch keeps going."}</p>}
            {match === "skipped" && <p className="border-t border-[#f0f0f0] px-4 py-3 text-[13px] text-[#6b6b6b]">The seat goes back on sale. Your watch keeps going.</p>}
          </div>
        </>
      )}
    </div>
  );
}

/* Review held order with rewards up front (brainstorm doc: "Pay with $30 Bilt Cash · you have $84 · $40 expires in 3
   weeks"). Payment and booking are shown as two separate steps. Balances are sample data. */
/* Checkout lives in the conversation (Kaya, Dec 13: "how could this very ephemeral-looking little piece that you can
   literally X out lead to one of the core parts of this whole platform"). Holding a seat makes the concierge reply
   with this order card right in the thread: the seat, the countdown, how to pay, the total and one Pay button. It can't
   be dismissed, only released. After paying it walks through paid → booked in place and stays as the receipt. */
type Order = { key: string; id: string; slot: string; after: number; pay?: Pay; full?: boolean; seats?: number; sim?: "failed" | "expired"; done?: boolean };
/* Order card, round 3 (Kaya, Dec 13): the same cash / points toggle as the cards, since Bilt Cash and the Bilt Card
   cost the same and are one choice. Under it a short confirm list (time, seats, where the money comes from, total),
   then Pay. Once booked it shows the steps and a real button into the receipt. */
/* Our own seat picker (Kaya, Dec 13: "can we have our own UI for this pop-up?"). Reads like the Time cell,
   "2 seats ⌄"; opens a small white menu under it. Closes on pick, outside click or Escape. */
function SeatMenu({ seats, max, onPick }: { seats: number; max: number; onPick: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const label = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;
  return (
    <div ref={ref} className="relative mt-0.5 w-fit">
      <button onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} className="flex items-center gap-1.5 text-[16px] font-medium tabular-nums active:scale-100 hover:text-[#1f5a85]">
        {label(seats)}
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className={`text-[#6b6b6b] transition-transform duration-200 ${open ? "rotate-180" : ""}`}><path d="M3 4.5l3 3 3-3" /></svg>
      </button>
      {open && (
        <div role="listbox" aria-label="Seats" className="os-menu absolute left-[-10px] top-[calc(100%+8px)] z-30 w-[148px] rounded-[16px] border border-[#eceef0] bg-white p-1.5 shadow-[0_12px_32px_rgba(0,10,20,0.14)]">
          {Array.from({ length: max }, (_, k) => k + 1).map((n) => (
            <button key={n} role="option" aria-selected={n === seats} onClick={() => { onPick(n); setOpen(false); }} className={`flex h-9 w-full items-center justify-between rounded-[10px] px-2.5 text-[14px] tabular-nums active:scale-100 ${n === seats ? "bg-[#f0f7fe] font-medium text-[#000a14]" : "text-[#3d4247] hover:bg-[#f5f6f7]"}`}>
              {label(n)}
              {n === seats && <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="#1f5a85" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.2l2.3 2.3 4.7-5" /></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
/* The receipt opens beside the chat, like a listing, so nothing leaves the conversation (Kaya, Dec 13: "there should
   not be redirection"). Sample data; the confirmation code is made up. */
type ReceiptView = { id: string; slot: string; seats: number; amount: string; from: string };
function ReceiptPanel({ r, onClose }: { r: ReceiptView; onClose: () => void }) {
  const l = L(r.id);
  const day = r.slot.match(/^(Tonight|Tomorrow|Sat|Sun|Mon|Tue|Wed|Thu|Fri)\b/)?.[1] ?? "Tonight";
  const time = r.slot.replace(/^(Tonight|Tomorrow|Sat|Sun|Mon|Tue|Wed|Thu|Fri) /, "");
  const pill = "flex h-11 flex-1 items-center justify-center rounded-full border border-[#e1e4e6] text-[14px] font-medium hover:border-[#000a14]";
  return (
    <aside className="os-slide no-scrollbar flex h-[calc(100vh-16px)] w-[min(520px,44vw)] shrink-0 flex-col overflow-y-auto rounded-[16px] border border-[#e1e3e4] bg-white max-lg:h-[90vh] max-lg:w-full max-lg:rounded-b-none max-lg:border-0">
      <div className="relative mx-2.5 mt-2.5 h-[200px] shrink-0 overflow-hidden rounded-[14px]">
        <Art l={l} />
        <div className="absolute inset-x-4 top-4 flex items-center justify-between">
          <span className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-medium"><span className="text-good">✓</span>Booked</span>
          <button onClick={onClose} aria-label="Close receipt" className="grid size-9 place-items-center rounded-full bg-white text-[18px] shadow-sm hover:bg-[#f0f0f0]">×</button>
        </div>
      </div>
      <div className="flex flex-col gap-6 px-6 pb-8 pt-5">
        <div>
          <p className="text-[12.5px] font-medium text-[#6b6b6b]">Receipt · OS-4822</p>
          <h2 className="mt-1 text-[24px] font-medium leading-tight">{l.title}</h2>
          <p className="mt-1 text-[14.5px] text-[#3d4247]">{l.merchant}</p>
        </div>
        <div className="grid grid-cols-3 rounded-[16px] bg-[#f3f4f5]">
          {([[day, time], ["Seats", `${r.seats} ${r.seats === 1 ? "seat" : "seats"}`], ["Paid", r.amount]] as const).map(([k, v], i) => (
            <div key={k} className={`px-4 py-3 ${i ? "border-l border-[#e3e5e7]" : ""}`}><span className="block text-[12.5px] text-[#6b6b6b]">{k}</span><span className="mt-0.5 block truncate text-[16px] font-medium tabular-nums">{v}</span></div>
          ))}
        </div>
        <div className="divide-y divide-[#eef0f1] text-[14px]">
          <div className="flex justify-between gap-4 pb-3"><span className="text-[#6b6b6b]">Paid with</span><span>{r.from}</span></div>
          <div className="flex justify-between gap-4 py-3"><span className="text-[#6b6b6b]">Where</span><span className="text-right">{l.address ?? l.neighborhood}</span></div>
          <div className="flex justify-between gap-4 pt-3"><span className="text-[#6b6b6b]">Confirmation</span><span className="font-medium tracking-[0.02em] tabular-nums">OS-4822</span></div>
        </div>
        <section>
          <h3 className="mb-3 text-[15px] font-medium">What happened</h3>
          <ol className="flex flex-col gap-3">
            {[`Saved ${r.seats} ${r.seats === 1 ? "seat" : "seats"}. Nothing charged.`, `Paid ${r.amount} with ${r.from}.`, `Booked with ${l.merchant.replace(/\.$/, "")}.`].map((x) => (
              <li key={x} className="flex gap-3 text-[14px]"><span className="mt-[5px] size-2.5 shrink-0 rounded-full bg-[#99d5ff]" /><span className="min-w-0 flex-1">{x}<span className="block text-[12.5px] text-[#989898]">Just now</span></span></li>
            ))}
          </ol>
        </section>
        <div className="flex gap-2">
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${l.address ?? l.neighborhood}, New York`)}`} target="_blank" rel="noreferrer" className={pill}>Directions</a>
          <button className={pill}>Add to calendar</button>
        </div>
        <p className="text-center text-[12.5px] text-[#8f9294]">Also saved in <Link href="/desktop/receipts" className="underline underline-offset-2 hover:text-[#000a14]">Receipts</Link>.</p>
      </div>
    </aside>
  );
}
function OrderCard({ o, live, onRelease, onDone, onNext, onSeats, onReceipt }: { o: Order; live: boolean; onRelease: () => void; onDone: () => void; onNext: (q: string) => void; onSeats: (n: number) => void; onReceipt: (r: ReceiptView) => void }) {
  const l = L(o.id);
  const seats = o.seats ?? 2;
  const total = (o.full && l.regular ? l.regular : l.price) * seats;
  const [pay, setPay] = useState<"cash" | "points">(o.pay === "cash" || o.pay === "card" ? "cash" : "points");
  const [stage, setStage] = useState<"saving" | "review" | "paying" | "booking" | "done" | "released" | "failed" | "expired">(o.sim === "expired" ? "expired" : o.done ? "done" : "saving");
  /* A beat to save the seats before the order shows, instead of the card snapping in. */
  useEffect(() => { if (stage !== "saving") return; const t = setTimeout(() => setStage("review"), 1100); return () => clearTimeout(t); }, [stage]);
  const pts = `${pointsFor(total).toLocaleString()} pts`;
  const usd = `$${total.toFixed(2)}`;
  const free = total === 0;
  const amount = free ? "Free" : pay === "points" ? pts : usd;
  const from = pay === "points" ? "Points" : total <= 84 ? "Bilt Cash" : "Bilt Cash + Bilt Card";
  /* Slower, so each step can be read (Kaya, Dec 13: "it's so fast ... give it a little more time"). */
  const go = () => { setStage("paying"); setTimeout(() => setStage("booking"), 1800); setTimeout(() => { if (o.sim === "failed") setStage("failed"); else { setStage("done"); onDone(); } }, 3800); };
  if (stage === "saving")
    return (
      <div id={`order-${o.key}`} className="os-reveal flex w-full max-w-[460px] items-center gap-3 rounded-[22px] border border-[#e1e3e4] bg-white p-3.5">
        <span className="size-11 shrink-0 overflow-hidden rounded-[12px]"><Art l={l} small /></span>
        <span className="os-shimmer text-[14.5px] font-medium">Saving {seats} {seats === 1 ? "seat" : "seats"} at {l.merchant.replace(/\.$/, "")}…</span>
      </div>
    );
  if (stage === "released" || (!live && stage === "review"))
    return <p className="text-[13px] text-[#6b6b6b]">↳ Cancelled the order for {l.merchant}, {o.slot}. Nothing was charged and the seats are back on sale.</p>;
  if (stage === "expired" || stage === "failed")
    return (
      <div id={`order-${o.key}`} className="w-full max-w-[460px] rounded-[22px] border border-[#e1e3e4] bg-white p-2">
        <div className="flex items-center gap-3 p-1.5">
          <span className="size-[60px] shrink-0 overflow-hidden rounded-[14px] opacity-60 grayscale"><Art l={l} small /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-medium leading-tight">{l.title}</span><span className="mt-0.5 block truncate text-[13px] text-[#6b6b6b]">{l.merchant} · {o.slot}</span></span>
          <span className="shrink-0 rounded-full bg-[#f0f1f2] px-2.5 py-1 text-[12px] font-medium text-[#6b6b6b]">Not booked</span>
        </div>
        <div className="flex flex-col gap-2 rounded-[14px] bg-[#f8f8f8] px-4 py-3.5 text-[14px] leading-[20px] m-1.5">
          {stage === "expired" ? (
            <><b className="font-medium">The 10 minutes ran out, so I let the seats go.</b><span className="text-[#4a5056]">Nothing was charged. {l.seats ? `${l.seats} seats are still open, so you can try again.` : "The seats are back on sale."}</span></>
          ) : (
            <><b className="font-medium">{l.merchant} couldn&rsquo;t confirm the booking.</b><span className="text-[#4a5056]">Your {amount} is refunded {pay === "points" ? "to your points" : "to where it came from"}. Nothing else was charged.</span></>
          )}
        </div>
        <div className="m-1.5 mt-3"><SentChips options={stage === "expired" ? ["Try again", "Something similar"] : ["Show me the next best seat", "Tell me when they open seats again"]} onPick={(q) => (q === "Try again" ? setStage("review") : onNext(q))} /></div>
      </div>
    );
  return (
    <div id={`order-${o.key}`} className="os-reveal flex flex-col gap-3">
      {stage === "review" && <p className="text-[15px] leading-[22px]"><b className="font-medium">Here&rsquo;s your order.</b> I&rsquo;m saving {seats} {seats === 1 ? "seat" : "seats"} while you pay. Nothing is charged until you do.</p>}
      <div className="w-full max-w-[460px] rounded-[22px] border border-[#e1e3e4] bg-white p-2 shadow-[0_8px_30px_rgba(0,10,20,0.05)]">
        <div className="flex items-center gap-3 p-1.5">
          <span className="size-[60px] shrink-0 overflow-hidden rounded-[14px]"><Art l={l} small /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-medium leading-tight">{l.title}</span>
            <span className="mt-0.5 block truncate text-[13px] text-[#6b6b6b]">{l.merchant}</span>
          </span>
          {/* Urgency (Kaya, Dec 13: "a stopwatch icon, in red"). Time left on the saved seats. */}
          {stage === "review" && <span title="Seats saved for you while you pay" className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#fdecea] py-1 pl-2 pr-2.5 text-[13px] font-semibold tabular-nums text-[#c8321f]">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="8" cy="9.2" r="5.2" /><path d="M8 9.2V6.6M6.4 1.8h3.2M12.4 4.4l1-1" /></svg>
            <Countdown minutes={10} /> left</span>}
        </div>

        <div className="px-1.5 pb-1.5 pt-3">
          {stage === "review" ? (
            <>
              {/* One grey summary box, like the listing panel's Date | Time | Seats (Kaya, Dec 13). */}
              <div className="grid grid-cols-2 rounded-[16px] bg-[#f3f4f5]">
                <div className="px-4 py-3">
                  <span className="block text-[12.5px] text-[#6b6b6b]">{(o.slot.match(/^(Tonight|Tomorrow|Sat|Sun|Mon|Tue|Wed|Thu|Fri)\b/)?.[1]) ?? "Tonight"}</span>
                  <span className="mt-0.5 block text-[16px] font-medium tabular-nums">{o.slot.replace(/^(Tonight|Tomorrow|Sat|Sun|Mon|Tue|Wed|Thu|Fri) /, "")}</span>
                </div>
                <div className="border-l border-[#e3e5e7] px-4 py-3">
                  <span className="block text-[12.5px] text-[#6b6b6b]">Seats{l.seats ? ` · ${l.seats} left` : ""}</span>
                  <SeatMenu seats={seats} max={Math.max(1, Math.min(l.seats ?? 8, 8))} onPick={onSeats} />
                </div>
              </div>
              {!free && (
                <div className="mt-4 flex items-center justify-between gap-3 px-1">
                  <span className="min-w-0"><span className="block text-[14px] font-medium">Pay with</span><span className="block truncate text-[12.5px] text-[#6b6b6b]">{pay === "points" ? "Points · 31,200 available" : total <= 84 ? <>Bilt Cash · <span className="text-gold">$40 expires Jan 2</span></> : `$84 Bilt Cash + $${total - 84} on card`}</span></span>
                  <span className="flex shrink-0 rounded-full bg-[#f0f0f0] p-1 text-[13.5px] font-medium tabular-nums">
                    {(["points", "cash"] as const).map((k) => (
                      <button key={k} onClick={() => setPay(k)} aria-pressed={pay === k} className={`h-8 whitespace-nowrap rounded-full px-3.5 transition-colors ${pay === k ? "bg-white text-[#000a14] shadow-[0_1px_3px_rgba(0,10,20,0.12)]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>{k === "cash" ? usd : pts}</button>
                    ))}
                  </span>
                </div>
              )}
              <div className="mt-3 flex items-baseline justify-between border-t border-[#eef0f1] px-1 pt-3">
                <span className="text-[14px] text-[#6b6b6b]">Total</span>
                <span className="text-right"><b className="text-[18px] font-semibold tabular-nums">{amount}</b>{pay === "cash" && l.regular && !o.full ? <span className="ml-1.5 text-[13px] text-[#8f9294] line-through">${l.regular * seats}</span> : null}</span>
              </div>
              <button onClick={go} className="mt-3 h-12 w-full rounded-full bg-[#000a14] text-[15px] font-medium text-white hover:bg-[#1a2430]">{free ? "Confirm" : `Pay ${amount}`}</button>
              <p className="mt-2.5 text-center text-[12.5px] text-[#6b6b6b]">Refunded if the booking fails · <button onClick={() => { setStage("released"); onRelease(); }} className="underline underline-offset-4 hover:text-[#000a14]">Cancel</button></p>
            </>
          ) : (
            <>
              <div className="os-fade flex flex-col gap-2.5 rounded-[14px] bg-[#f8f8f8] px-4 py-3.5 text-[14px]">
                <span className="flex items-center gap-2.5">{stage === "paying" ? <span className="os-shimmer font-medium">Paying {amount} with {from}</span> : <><span className="text-good">✓</span>Paid {amount} with {from}</>}</span>
                {stage !== "paying" && <span className="os-reveal flex items-center gap-2.5">{stage === "booking" ? <span className="os-shimmer font-medium">Booking with {l.merchant}</span> : <><span className="text-good">✓</span>Booked with {l.merchant} · {o.slot} · {seats} {seats === 1 ? "seat" : "seats"}</>}</span>}
                {stage === "done" && <span className="os-reveal border-t border-[#ebedee] pt-2.5 text-[13px] text-[#6b6b6b]">Confirmation <b className="font-medium text-[#000a14] tabular-nums">OS-4822</b></span>}
              </div>
              {stage === "done" && <button style={{ animationDelay: ".15s" }} onClick={() => onReceipt({ id: l.id, slot: o.slot, seats, amount, from })} className="os-reveal mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-full border border-[#e1e3e4] text-[14px] font-medium transition-colors hover:border-[#000a14]">View receipt <span aria-hidden>→</span></button>}
            </>
          )}
        </div>
      </div>
      {/* Follow-ups sit under the card, not inside it (Kaya, Dec 13). */}
      {stage === "done" && <div className="os-reveal max-w-[460px]"><SentChips options={["Find something before it", "Book another for this weekend", `Tell me when ${l.merchant.replace(/\.$/, "")} opens seats again`]} onPick={onNext} /></div>}
    </div>
  );
}

/* ---------- Answers for the rest of the cases (Kaya, Dec 13: "every case has to be covered") ----------
   find: picks filtered from the listings by what the member said. faq: straight replies, order changes and order events.
   Facts the listings don't have (access, ages, cancellation rules, late policy) are said plainly as unknown, never made up. */
const pickOf = (id: string, tag: string, why: string): Pick => ({ id, tag, slots: [SLOT_OF(id)], line: L(id).description, why });
const NUM: Record<string, number> = { three: 3, four: 4, five: 5, six: 6 };
const groupSize = (q: string) => Number(q.toLowerCase().match(/\b(\d)\b/)?.[1] ?? NUM[q.toLowerCase().match(/three|four|five|six/)?.[0] ?? ""] ?? 4);


/* Asking for a place the concierge doesn't know yet (Kaya, Dec 13: "you can provide that information and then next time
   you'll be able to have the map UI"). Saved as work, like the Near work place in the location picker. */
function SetPlace({ named, onSave, onSend }: { named: string; onSave: (a: string) => void; onSend: (q: string) => void }) {
  const opts = [named, ...["Midtown", "Hudson Yards", "Flatiron", "Financial District", "Union Square"].filter((x) => x !== named)];
  const [pick, setPick] = useState(named);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] leading-[22px]"><b className="font-medium">I don&rsquo;t have your office saved yet.</b> Where is it? I&rsquo;ll save it as work, so next time I can map what&rsquo;s near it.</p>
      <div className="w-full max-w-[460px] rounded-[22px] border border-[#e1e3e4] bg-white p-4">
        <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-[#f0f7fe] text-[#1f5a85]"><Icon name="bag" size={17} /></span><span><span className="block text-[15px] font-medium">Work</span><span className="text-[13px] text-[#6b6b6b]">Pick the neighborhood. You can change it later.</span></span></div>
        <div className="mt-3.5 flex flex-wrap gap-1.5">{opts.map((o) => <button key={o} onClick={() => setPick(o)} aria-pressed={pick === o} className={`h-9 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${pick === o ? "border-[#e6e8eb] bg-[#e6e8eb]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>{o}</button>)}</div>
        <button onClick={() => onSave(pick)} className="mt-4 h-11 w-full rounded-full bg-[#000a14] text-[14.5px] font-medium text-white hover:bg-[#1a2430]">Save {pick} as work</button>
      </div>
      <SentChips options={["Near home instead"]} onPick={onSend} />
    </div>
  );
}

function FindAnswer({ t, card, onSend, work, onWork, onOpen, onExpand }: { t: Turn; card: (p: Pick) => React.ReactNode; onSend: (q: string) => void; work: string | null; onWork: (a: string) => void; onOpen: (p: Pick) => void; onExpand: (picks: Pick[]) => void }) {
  const q = t.you.toLowerCase();
  const id = t.form ? "form" : caseOf(t.you)?.id ?? whenOf(t.you)?.id ?? "";
  const all = LISTINGS;
  let intro: React.ReactNode = null;
  let picks: Pick[] = [];
  let refine: string[] = [];
  let lead: React.ReactNode = null;
  let watchWhy: string | null = null;
  if (id === "form" && t.form) {
    const a = Object.fromEntries(t.form.map(([k, v]) => [k, v]));
    const when = a["When"] ?? "", what = a["What"] ?? "", budget = a["Budget"] ?? "";
    const KINDS: Record<string, string[]> = { "Make something": ["Pottery", "Cooking", "Tufting", "Craft", "Art"], Move: ["Fitness", "Dance"], "Watch or listen": ["Music", "Comedy", "Theater", "Talks"], Relax: ["Wellness"] };
    const cats = Object.entries(KINDS).find(([k]) => what.startsWith(k))?.[1];
    const cap = budget === "Free only" ? 0 : Number(budget.match(/\d+/)?.[0] ?? Infinity);
    const inWhen = (l: Listing) => (when === "Tonight" ? l.startsIn < 8 : when === "Tomorrow" ? l.startsIn >= 8 && l.startsIn < 36 : true);
    let ok = all.filter((l) => !l.id.startsWith("mock-") && (!cats || cats.includes(l.category)) && l.price <= cap);
    const strict = ok.filter(inWhen);
    const loosened = strict.length === 0 && ok.length > 0;
    ok = (loosened ? ok : strict).sort((x, y) => x.startsIn - y.startsIn).slice(0, 4);
    intro = ok.length ? <><b className="font-medium">{ok.length} {ok.length === 1 ? "pick fits" : "picks fit"} what you told me.</b> {loosened ? `Nothing fits ${when.toLowerCase()}, so these are the soonest after.` : `${a["Where"] ?? "Near home"}, ${when.toLowerCase()}, ${a["Seats"] ?? "2"} ${a["Seats"] === "1" ? "seat" : "seats"}${budget && budget !== "Any price" ? `, ${budget.toLowerCase()}` : ""}.`}{a["Anything else"] && a["Anything else"] !== "nothing" ? ` I noted “${a["Anything else"]}”, but the listings don’t say enough to check it [?].` : ""}</> : <><b className="font-medium">Nothing open fits all of that right now.</b> Want me to loosen the budget or watch for one?</>;
    picks = ok.map((l, i) => pickOf(l.id, i === 0 ? "Soonest" : l.category, "Fits your answers."));
    refine = ok.length ? ["Change my answers", "Watch for more like these"] : ["Any price", "Watch for one"];
  } else if (id === "where") {
    const named = Object.keys(HOOD).find((h) => q.includes(h.toLowerCase()));
    if (!work) return <SetPlace named={named ?? "Midtown"} onSave={onWork} onSend={onSend} />;
    const at = HOOD[work] ?? HOME;
    const near = [...all].filter((l) => l.startsIn < 36).sort((a, b) => miles(at, HOOD[a.neighborhood] ?? HOME) - miles(at, HOOD[b.neighborhood] ?? HOME)).slice(0, 4);
    picks = near.map((l) => pickOf(l.id, `${miles(at, HOOD[l.neighborhood] ?? HOME).toFixed(1)} mi from work`, "Closest to your office."));
    intro = <><b className="font-medium">Closest to your office in {work}.</b> Distances are from the middle of {work}, since the venues&rsquo; exact addresses aren&rsquo;t in the listings yet [?].</>;
    lead = <PicksMap picks={picks} onOpen={onOpen} onExpand={() => onExpand(picks)} origin={{ at, label: `Work · ${work}`, icon: "bag" }} />;
    refine = ["Near home instead", "Change my work address"];
  } else if (id === "group") {
    const n = groupSize(q);
    const ok = all.filter((l) => (l.seats ?? 0) >= n);
    intro = ok.length ? <><b className="font-medium">{ok.length} places have {n} seats left together.</b> Prices are per seat. When you book, I&rsquo;ll save all {n} and the order shows the total for {n}.</> : <><b className="font-medium">Nothing has {n} seats left together right now.</b> Want me to watch for it?</>;
    picks = ok.slice(0, 4).map((l) => pickOf(l.id, `Room for ${n}`, `Has room for ${n}.`));
    refine = ["Split into two groups", "Watch for 4 seats"];
  } else if (id === "budget") {
    const max = Number(q.match(/\$?(\d+)/)?.[1] ?? 30);
    const ok = all.filter((l) => l.price <= max).sort((a, b) => a.price - b.price);
    intro = <><b className="font-medium">{ok.length} open seats are under ${max}.</b> Cheapest first. Points and cash are shown on each card.</>;
    picks = ok.slice(0, 4).map((l) => pickOf(l.id, l.price === 0 ? "Free" : `$${l.price} a seat`, `Under $${max}.`));
    refine = ["Free only", "Tonight only"];
  } else if (id === "category" || !id) {
    const found = listingsFor(t.you);
    const name = (found?.label ?? "that").toLowerCase();
    const tn = /tonight|today|right now|last.?minute/.test(q);
    const any = (found?.ids ?? []).map(L).sort((a, b) => a.startsIn - b.startsIn);
    const ls = tn && any.some((l) => l.startsIn < 12) ? any.filter((l) => l.startsIn < 12) : any;
    const tonightN = any.filter((l) => l.startsIn < 12).length;
    if (tn && tonightN <= 2) watchWhy = tonightN ? `Only ${tonightN} ${name} ${tonightN === 1 ? "spot has" : "spots have"} seats tonight.` : `No ${name} seats are open tonight.`;
    const best = [...ls].sort((a, b) => discountOf(b) - discountOf(a))[0];
    intro = ls.length ? <><b className="font-medium">{ls.length} {name} spots near home have open seats{tn ? " tonight" : ""}.</b> {best ? <>Best deal: {best.merchant}, {discountOf(best)}% off.</> : null}</> : <><b className="font-medium">No {name} seats are open right now.</b> I can watch and tell you when one opens.</>;
    picks = ls.map((l, i) => pickOf(l.id, i === 0 ? "Soonest" : l.id === best?.id ? "Best deal" : found?.label ?? l.category, `You asked for ${name}.`));
    refine = [tn ? "Later tonight" : "Tonight only", "Cheaper", ...(watchWhy ? [] : [`Watch for ${name}`])];
  } else if (id === "when") {
    const day = /saturday/.test(q) ? "Sat" : /sunday/.test(q) ? "Sun" : /friday/.test(q) ? "Fri" : /weekend/.test(q) ? "Sat" : "";
    const pm = /afternoon/.test(q) ? (m: number) => m < 17 * 60 : /morning/.test(q) ? (m: number) => m < 12 * 60 : () => true;
    const onDay = all.filter((l) => !day || SLOT_OF(l.id).startsWith(day));
    const ok = onDay.filter((l) => pm(toMin(SLOT_OF(l.id).replace(/^\w+ /, ""))));
    const show = ok.length ? ok : onDay;
    intro = ok.length ? <><b className="font-medium">{ok.length === 1 ? "One seat is" : `${ok.length} seats are`} open in that window.</b></> : show.length ? <><b className="font-medium">Nothing in that exact window.</b> Here&rsquo;s the rest of that day.</> : <><b className="font-medium">Nothing is open then yet.</b> Want me to watch for it?</>;
    picks = show.map((l) => pickOf(l.id, SLOT_OF(l.id), "In the time you asked for."));
    refine = ["Evening instead", "Watch for that time"];
  } else if (id === "surprise") {
    const ranked = [...all].filter((l) => l.regular).sort((a, b) => discountOf(b) - discountOf(a));
    const top = ranked[0];
    intro = top ? <><b className="font-medium">My pick: {top.title} at {top.merchant}.</b> It&rsquo;s the biggest discount open right now, {discountOf(top)}% off. Two backups next to it.</> : null;
    picks = ranked.slice(0, 3).map((l, i) => pickOf(l.id, i === 0 ? "My pick" : "Backup", `${discountOf(l)}% off.`));
    refine = ["Something else", "Tonight only"];
  } else if (id === "access") {
    const ok = all.filter((l) => l.startsIn < 12);
    intro = <><b className="font-medium">None of these listings say whether they&rsquo;re wheelchair accessible [?].</b> Here&rsquo;s what&rsquo;s open tonight. I won&rsquo;t ask you to pay until the venue confirms access.</>;
    picks = ok.slice(0, 4).map((l) => pickOf(l.id, "Access not listed", "Open tonight. Access not listed."));
    refine = ["Ask the venue about access"];
  } else if (id === "kids") {
    const ok = all.filter((l) => ["Cooking", "Pottery", "Talks", "Tufting"].includes(l.category));
    intro = <><b className="font-medium">The listings don&rsquo;t give age limits [?].</b> These are daytime-friendly classes and talks. I&rsquo;ll check ages with the venue before you pay.</>;
    picks = ok.slice(0, 4).map((l) => pickOf(l.id, "Ages not listed", "A hands-on class or talk."));
    refine = ["Indoor only", "Free only"];
  }
  return (
    <div className="flex flex-col gap-3">
      {intro && <p className="text-[15px] leading-[22px]">{intro}</p>}
      {lead}
      {picks.length > 0 && <div className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-3">{picks.map((p) => card(p))}</div>}
      {(watchWhy ?? (id !== "form" && picks.length <= 2 ? (picks.length ? `Only ${picks.length} ${picks.length === 1 ? "match is" : "matches are"} open right now.` : "Nothing like that is open right now.") : null)) && (
        <WatchOffer q={t.you} why={watchWhy ?? (picks.length ? `Only ${picks.length} ${picks.length === 1 ? "match is" : "matches are"} open right now.` : "Nothing like that is open right now.")} />
      )}
      <SentChips options={refine} onPick={onSend} />
    </div>
  );
}

function FaqAnswer({ t, onSend }: { t: Turn; onSend: (q: string) => void }) {
  const id = caseOf(t.you)?.id ?? "";
  const l = t.ref ? L(t.ref) : null;
  const none = t.v === "none" || t.v === undefined;
  const [cancel, setCancel] = useState<"ask" | "yes" | "no">("ask");
  const say = (node: React.ReactNode, chips: string[], extra?: React.ReactNode) => (
    <div className="flex max-w-[620px] flex-col gap-3">
      <p className="text-[15px] leading-[22px]">{node}</p>
      {extra}
      {chips.length > 0 && <SentChips options={chips} onPick={onSend} />}
    </div>
  );
  switch (id) {
    case "holdcharge": return say(<><b className="font-medium">No.</b> Saving keeps the seats for you for 10 minutes and costs nothing. The only charge is when you tap Pay, and if the booking then fails, it&rsquo;s refunded.</>, ["Got it, show me tonight"]);
    case "whycheap": return say(<><b className="font-medium">These are open seats:</b> seats a venue didn&rsquo;t sell and released to Bilt members, so they&rsquo;re discounted. Same class, same show, same seat. Every card shows the regular price crossed out next to yours.</>, ["Show me the best deal", "Any last-minute seats tonight near me?"]);
    case "legit": return say(<>Yes. It books with the venue directly: Bilt partners confirm through Bilt, others through the venue&rsquo;s own site. After you pay you get a confirmation code, and it&rsquo;s in Receipts.</>, ["Show me tonight", "How do refunds work?"]);
    case "consent": return say(<><b className="font-medium">No, never.</b> I can save seats for you, for 10 minutes and for free. Paying is always your tap. A watch can save a seat when one opens, but it still waits for you.</>, ["Watch for a pottery class Thursday night"]);
    case "data": return say(<>I use your home area to sort by distance, your past bookings and saved places to explain my picks, and your points and Bilt Cash balances to price things. I don&rsquo;t share them with venues beyond the name on a booking [?]. You can turn personalization off in settings [?].</>, ["Show me tonight"]);
    case "dinner": return say(<><b className="font-medium">Tables are Bilt Dining, not Open Seats.</b> I can open Bilt Dining for 2 at 8, and I won&rsquo;t book anything without your OK. Or I can find something to do before or after dinner.</>, ["Open Bilt Dining", "Something before dinner"]);
    case "freeze": return say(<>I can&rsquo;t change your card from here. Freeze it in Wallet, under your Bilt Card. If it&rsquo;s lost, Wallet also has the replace option.</>, ["Show me tonight"], <Link href="/desktop" className="flex h-10 w-fit items-center rounded-full border border-[#e1e4e6] px-4 text-[14px] font-medium hover:border-[#b3b7bb]">Open Wallet</Link>);
    case "ticket":
      return none || !l ? say(<>You haven&rsquo;t booked anything in this chat yet. All your bookings and their confirmation codes are in Receipts.</>, ["Show me tonight"], <Link href="/desktop/receipts" className="flex h-10 w-fit items-center rounded-full border border-[#e1e4e6] px-4 text-[14px] font-medium hover:border-[#b3b7bb]">Open Receipts</Link>)
        : say(<>Your confirmation for <b className="font-medium">{l.title}</b> at {l.merchant}, {t.v}: <b className="font-medium tabular-nums">OS-4822</b>. Show it at the door if they ask.</>, ["Directions", "Add it to my calendar"], <Link href={`/desktop/receipts?new=${l.id}&slot=${encodeURIComponent(t.v ?? "")}`} className="flex h-10 w-fit items-center rounded-full border border-[#e1e4e6] px-4 text-[14px] font-medium hover:border-[#b3b7bb]">View receipt →</Link>);
    case "cancelbooking":
      if (none || !l) return say(<>There&rsquo;s no booking in this chat to cancel. Your bookings are in Receipts, and each one has a cancel option there.</>, ["Show me tonight"]);
      if (cancel === "yes") return say(<>Cancelled. {l.merchant} has been told, and the refund follows {l.merchant}&rsquo;s cancellation rule [?]. It shows in Receipts.</>, ["Something else tonight"]);
      if (cancel === "no") return say(<>Kept. You&rsquo;re still booked for {l.title}, {t.v}.</>, ["Directions"]);
      return (
        <div className="flex max-w-[460px] flex-col gap-3 rounded-[22px] border border-[#e1e3e4] p-4">
          <p className="text-[15px] leading-[22px]">Cancel <b className="font-medium">{l.title}</b> at {l.merchant}, {t.v}?</p>
          <p className="text-[13.5px] text-[#6b6b6b]">{l.merchant}&rsquo;s cancellation rule isn&rsquo;t listed [?], so I can&rsquo;t promise a full refund yet.</p>
          <div className="flex gap-2"><button onClick={() => setCancel("yes")} className="h-10 flex-1 rounded-full bg-[#000a14] text-[14px] font-medium text-white">Yes, cancel</button><button onClick={() => setCancel("no")} className="h-10 flex-1 rounded-full border border-[#e1e4e6] text-[14px] font-medium">Keep it</button></div>
        </div>
      );
    case "refund": return say(<>Your last refund was <b className="font-medium">$35 for Sauna and cold plunge social</b> at Bathhouse Row, back to your card. Card refunds can take a few days to show [?]. Points refunds are instant.</>, ["Show me tonight"], <Link href="/desktop/receipts" className="flex h-10 w-fit items-center rounded-full border border-[#e1e4e6] px-4 text-[14px] font-medium hover:border-[#b3b7bb]">Open Receipts</Link>);
    case "late": return say(<>The venue&rsquo;s late policy isn&rsquo;t listed [?], so I can&rsquo;t promise they&rsquo;ll hold your seat. Head straight there; directions are below.</>, ["Directions"]);
    case "calendar": return none || !l ? say(<>Nothing&rsquo;s booked in this chat yet. Once you book, I&rsquo;ll add it with the time and address.</>, ["Show me tonight"]) : say(<>Added <b className="font-medium">{l.title}</b>, {t.v}, at {l.address ?? l.neighborhood}, to your calendar.</>, ["Directions"]);
    case "stop": return say(<>Stopped. I&rsquo;m no longer watching for pottery. Nothing you&rsquo;ve booked is affected.</>, ["Watch for something else"]);
    case "mix": return say(<><b className="font-medium">Yes.</b> On the order card, pay with points first. If your points don&rsquo;t cover it, the rest goes on Bilt Cash, then your Bilt Card. 100 points is $1 either way.</>, ["Use my 12,000 points this weekend"]);
    case "split": return say(<>Splitting one order isn&rsquo;t supported yet [?]. The simple way: book 1 seat each, so you each pay for your own.</>, ["Book 1 seat"]);
    case "changetime": return none ? say(<>There&rsquo;s no open order to change. Tap Book on any card and pick the time there.</>, ["Show me tonight"]) : say(<>Changed to <b className="font-medium">{t.v}</b>. Same price. Your order below is updated, still saved for 10 minutes.</>, []);
    case "addseat": return none ? say(<>There&rsquo;s no open order yet. Tap Book on a card first.</>, ["Show me tonight"]) : say(<>Done, <b className="font-medium">{t.v} seats</b> now. The total on your order below is updated.</>, []);
    case "balance": return say(<>You have <b className="font-medium">31,200 points</b> and <b className="font-medium">$84 of Bilt Cash</b>. <span className="text-gold">$40 of it expires Jan 2.</span></>, ["Use my Bilt Cash before it expires", "Use my 12,000 points this weekend"]);
    case "pointvalue": return say(<>Here it&rsquo;s the same either way: 100 points is $1. If you have Bilt Cash expiring, use that first. Otherwise pick whichever you&rsquo;d rather keep.</>, ["Use my Bilt Cash before it expires"]);
    case "nevermind": return say(t.v === "released" ? <>No problem. I let the seats go, and nothing was charged.</> : <>No problem. Nothing&rsquo;s saved or charged.</>, ["Start over"]);
    case "failed": return say(<>Here&rsquo;s what happens when a venue can&rsquo;t confirm. Your order below shows it after you pay.</>, []);
    case "expired": return say(<>Here&rsquo;s what happens when the 10 minutes run out.</>, []);
    default: return say(<>I didn&rsquo;t catch that one.</>, ["Show me tonight"]);
  }
}

/* What the concierge says it's doing, per request. Each step shows for a beat, then the answer fades in. */
const STEPS: Record<Kind, string[]> = {
  date: ["Reading your request: date night for 2", "Checking 23 experiences near home", "Pulling live availability from Resy and Mindbody", "Comparing price, points and distance"],
  fitness: ["Checking SoulCycle near home", "SoulCycle is full tonight, searching 14 studios nearby", "Pulling live availability from Mindbody", "Ranking by distance and price"],
  tonight: ["Looking for seats released in the last hour", "Checking 14 studios near home", "Keeping only what starts tonight"],
  cash: ["Checking your Bilt Cash: $84, $40 expiring Jan 2", "Finding seats near home it fully covers"],
  find: ["Reading your request", "Checking what's open near home"],
  faq: ["Checking"],
  points: ["Checking your points balance", "Finding seats near home this weekend", "Fitting the most into your points"],
  rentday: ["Checking this month’s Rent Day picks", "Adding seats that opened this morning"],
  newhere: ["Reading your new address", "Finding what your new neighbors book most", "Keeping places with a seat open this week"],
  form: ["Checking what I already know about you", "Filling in your likely answers"],
  rule: ["Reading what you want watched", "Filling in anything you didn’t say", "Checking it with you before it starts"],
  refine: ["Reading your request"],
  other: ["Reading your request"],
  hold: ["Checking the 9:30 PM availability", "Holding 2 seats"],
  similar: ["Finding experiences like this one", "Keeping only cheaper options near home"],
  watch: ["Setting up a watch for this listing"],
  about: ["Reading the listing details"],
};
const SOURCES: Partial<Record<Kind, string[]>> = {
  date: ["Resy", "Mindbody", "Bilt Neighborhood", "Your Bilt profile"],
  fitness: ["Mindbody", "Bilt Fitness", "Your Bilt profile"],
  tonight: ["Bilt Neighborhood", "Mindbody", "Your Bilt profile"],
  similar: ["Bilt Neighborhood"],
  rule: ["Bilt Neighborhood", "Your Bilt profile"],
  form: ["Your Bilt profile", "Your past bookings"],
  cash: ["Your Bilt profile", "Bilt Neighborhood"],
  rentday: ["Bilt Neighborhood", "Your Bilt profile"],
  newhere: ["Bilt Neighborhood", "Your Bilt profile"],
};

/* Sources as small overlapping circles, like ChatGPT's source stack (Kaya, Dec 12: "These can be circle logos instead of
   the name"). Monogram stand-ins with the name on hover; swap in each partner's real logo file when you have it. */
const SRC_STYLE: Record<string, { mark: string; bg: string; fg: string }> = {
  Resy: { mark: "R", bg: "#f0f0f0", fg: "#000a14" },
  Mindbody: { mark: "M", bg: "#f0f0f0", fg: "#000a14" },
  "Bilt Neighborhood": { mark: "B", bg: "#000a14", fg: "#ffffff" },
  "Bilt Fitness": { mark: "B", bg: "#000a14", fg: "#ffffff" },
  "Your Bilt profile": { mark: "you", bg: "#99d5ff", fg: "#000a14" },
};
function SourceDots({ names, size = 22 }: { names: string[]; size?: number }) {
  return (
    <span className="flex items-center">
      {names.map((n, i) => {
        const st = SRC_STYLE[n] ?? { mark: n[0], bg: "#f0f0f0", fg: "#000a14" };
        return (
          <span key={n} title={n} aria-label={n} className="grid shrink-0 place-items-center rounded-full font-semibold ring-2 ring-white" style={{ width: size, height: size, marginLeft: i ? -4 : 0, background: st.bg, color: st.fg, fontSize: size * 0.45, zIndex: names.length - i }}>
            {st.mark === "you" ? <svg viewBox="0 0 20 20" width={size * 0.6} height={size * 0.6} fill="currentColor"><circle cx="10" cy="7" r="3.5" /><path d="M3.5 17a6.5 6.5 0 0 1 13 0Z" /></svg> : st.mark}
          </span>
        );
      })}
    </span>
  );
}

function Working({ steps, at, sources }: { steps: string[]; at: number; sources?: string[] }) {
  const done = at >= steps.length;
  const [open, setOpen] = useState(false);
  if (done)
    return (
      <div className="flex flex-col gap-2">
        <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 self-start text-[13px] text-[#6b6b6b] hover:text-[#000a14]">
          Worked for {steps.length}s{sources ? <><span>·</span><SourceDots names={sources} size={20} /><span>{sources.length} sources</span></> : ""} <span className={`transition-transform ${open ? "rotate-90" : ""}`}>›</span>
        </button>
        {open && (
          <div className="flex flex-col gap-1.5 border-l-2 border-[#f0f0f0] pl-3 text-[13px] text-[#6b6b6b]">
            {steps.map((x) => <span key={x} className="flex items-center gap-2"><span className="text-good">✓</span>{x}</span>)}
            {sources && <span className="flex items-center gap-2 pt-1"><SourceDots names={sources} /><span className="text-[12px]">{sources.join(", ")}</span></span>}
          </div>
        )}
      </div>
    );
  /* Working state, after Bilt's own concierge (Kaya's recording, Dec 13): the mark animates beside one gray status
     line that changes as the agent moves through its steps. Finished steps fold into "Worked for" above. */
  return (
    <div className="flex items-center gap-3 text-[15px]">
      <ThinkingMark />
      <span key={at} className="os-reveal os-shimmer">{steps[at]}…</span>
    </div>
  );
}

/* The Bilt mark's squares lighting up in turn while the concierge works. */
function ThinkingMark({ size = 22 }: { size?: number }) {
  const cell = (size - 4) / 3;
  return (
    <span className="grid shrink-0 grid-cols-3 gap-[2px]" style={{ width: size, height: size }} aria-label="Working">
      {[0, 1, 2, 5, 4, 3, 6, 7, 8].map((order, i) => <span key={i} className="vx-think" style={{ width: cell, height: cell, borderRadius: cell * 0.3, animationDelay: `${order * 110}ms` }} />)}
    </span>
  );
}


function Chat() {
  const params = useSearchParams();
  // The "Bilt today / With Open Seats" toggle was removed (Kaya, Dec 12); chat always shows the Open Seats version.
  const mode = "proposed" as "current" | "proposed";
  /* ?setup=order or ?setup=paid starts the chat with an order already open or paid, so the cases review can show
     questions that only make sense once there's an order ("Add one more seat", "Where's my confirmation?"). */
  const [init] = useState(() => {
    const q = params.get("q");
    const c = params.get("ctx");
    const setup = params.get("setup");
    const plain: Turn[] = q && c && LISTINGS.some((l) => l.id === c) ? [{ you: q, kind: ctxKind(q), ctx: c }] : q ? [{ you: STARTER[q] ?? q, kind: STARTER[q] ? (q as Kind) : route(q) }] : [];
    const empty = { turns: plain, held: null as Held, orders: [] as Order[], paid: {} as Record<string, true> };
    if (!q || (setup !== "order" && setup !== "paid")) return empty;
    const f = caseOf(q);
    let o: Order = { key: "o0", id: "wheel-101", slot: "7:30 PM", after: 0, ...(setup === "paid" ? { done: true } : {}) };
    let extra: Partial<Turn> = {};
    if (f?.id === "addseat") { o = { ...o, seats: 3, after: 1 }; extra = { ref: o.id, v: "3" }; }
    else if (f?.id === "changetime") { const m = q.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i); const slot = m ? `${m[1]}:${m[2] ?? "00"} ${(m[3] ?? "PM").toUpperCase()}` : o.slot; o = { ...o, slot, after: 1 }; extra = { ref: o.id, v: slot }; }
    else if (f && ["ticket", "cancelbooking", "calendar"].includes(f.id)) extra = { ref: o.id, v: o.slot };
    else if (f?.id === "nevermind") extra = { v: "released" };
    const turns: Turn[] = [{ you: "Book 2 seats", kind: "hold", ctx: o.id }, { you: q, kind: f?.kind ?? route(q), ...extra }];
    if (f?.id === "nevermind") return { ...empty, turns };
    return { turns, held: setup === "paid" ? null : ({ turn: 0, id: o.id, slot: o.slot } as Held), orders: [o], paid: (setup === "paid" ? { o0: true } : {}) as Record<string, true> };
  });
  const [turns, setTurns] = useState<Turn[]>(init.turns);
  const [draft, setDraft] = useState("");
  const [held, setHeld] = useState<Held>(init.held);
  const [orders, setOrders] = useState<Order[]>(init.orders);
  const orderSeq = useRef(1);
  const hold = (h: NonNullable<Held>) => {
    setHeld(h);
    orderSeq.current += 1;
    const o: Order = { key: `o${orderSeq.current}`, id: h.id, slot: h.slot, after: h.turn >= 0 ? h.turn : Math.max(0, turns.length - 1), ...(h.pay ? { pay: h.pay } : {}), ...(h.full ? { full: true } : {}), ...(h.seats ? { seats: h.seats } : {}) };
    setOrders((os) => [...os.filter((x) => paid[x.key]), o]);
  };
  const [paid, setPaid] = useState<Record<string, true>>(init.paid);
  const [orderSeen, setOrderSeen] = useState(false);
  const lastOrder = orders[orders.length - 1]?.key;
  useEffect(() => {
    const el = lastOrder ? document.getElementById(`order-${lastOrder}`) : null;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOrderSeen(!!e?.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); setOrderSeen(false); };
  }, [lastOrder]);
  const cardFor = (ti: number, seats?: number) => function renderCard(p: Pick) { return <CompactCard key={p.id} p={p} book={book} asking={ctx === p.id} onAsk={() => setCtx(ctx === p.id ? null : p.id)} held={held?.turn === ti && held.id === p.id ? held.slot : null} onHold={(slot: string, pay?: Pay, full?: boolean) => hold({ turn: ti, id: p.id, slot, ...(pay ? { pay } : {}), ...(full ? { full } : {}), ...(seats ? { seats } : {}) })} onCancel={() => setHeld(null)} onReview={() => toOrder()} open={detail?.turn === ti && detail.p.id === p.id} onOpen={() => setDetail(detail?.turn === ti && detail.p.id === p.id ? null : { turn: ti, p })} />; };
  const toOrder = () => { const o = orders[orders.length - 1]; if (o) document.getElementById(`order-${o.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); setDetail(null); setMapOpen(null); };
  
  const [sidebar, setSidebar] = useState(true);
  const [detail, setDetail] = useState<{ turn: number; p: Pick } | null>(null);
  const [receipt, setReceipt] = useState<ReceiptView | null>(null);
  /* Card style switcher removed (Kaya, Dec 13: "get rid of this"); Compact is the card. */
  const [look] = useState<"photo" | "compact" | "ticket" | "list">("compact");
  const [book] = useState<BookStyle>("split");
  const [moved, setMoved] = useState<Record<number, boolean>>({});
  const [mapOpen, setMapOpen] = useState<{ turn: number; picks: Pick[] } | null>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setDetail(null); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  // A bell tapped on the dashboard arrives as ?ctx=<listing id> and stays attached as the context node.
  const [budget, setBudget] = useState<Record<number, string[]>>({});
  const [slotPick, setSlotPick] = useState<Record<string, string>>({});
  const [work, setWork] = useState<string | null>(null);
  const [ctx, setCtx] = useState<string | null>(() => { const c = params.get("ctx"); return c && LISTINGS.some((l) => l.id === c) ? c : null; });
  const [progress, setProgress] = useState<Record<number, number>>({});
  const [form, setForm] = useState<Record<number, boolean>>({});
  const [answers, setAnswers] = useState<Record<number, string[]>>({});
  const count = useRef(turns.length);
  const run = (ti: number, kind: Kind) => {
    const n = STEPS[kind].length;
    setProgress((p) => ({ ...p, [ti]: 0 }));
    for (let k = 1; k <= n; k++) setTimeout(() => setProgress((p) => ({ ...p, [ti]: k })), k * 800);
  };
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Scroll only the chat's own column, so a chat embedded in another page (the cases review) never scrolls that page.
    let box = end.current?.parentElement ?? null;
    while (box && getComputedStyle(box).overflowY !== "auto") box = box.parentElement;
    box?.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [turns, progress]);
  /* Paying used to yank the chat to the bottom (the saved seat changing re-ran the scroll above). Now only a new order
     scrolls, and it brings that order card to the middle, gently (Kaya, Dec 13: "the transitions are so choppy"). */
  const orderCount = useRef(orders.length);
  useEffect(() => {
    if (orders.length > orderCount.current) { const o = orders[orders.length - 1]; if (o) setTimeout(() => document.getElementById(`order-${o.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }
    orderCount.current = orders.length;
  }, [orders]);
  useEffect(() => {
    if (turns.length) {
      const first = turns[0];
      const t = setTimeout(() => turns.forEach((x, i) => run(i, x.kind)), 0);
      const h = first.kind === "hold" && first.ctx && !init.orders.length && !init.turns[1] ? setTimeout(() => hold({ turn: 0, id: first.ctx as string, slot: SLOT_OF(first.ctx as string) }), STEPS.hold.length * 800) : undefined;
      return () => { clearTimeout(t); if (h) clearTimeout(h); };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ctxRoute = ctxKind;
  /* A turn whose message the member built (a submitted form), posted as-is with no routing. */
  const post = (t: Turn) => { const ti = count.current; count.current += 1; setTurns((ts) => [...ts, t]); run(ti, t.kind); };
  const send = (text: string, kind?: Kind, skipAsk?: boolean, about?: string | null) => {
    const ti = count.current;
    count.current += 1;
    if (/change my (work|office)/i.test(text)) setWork(null);
    if (text === "Change my answers") { post({ you: "Give me the form again", kind: "form" }); return; }
    const on0 = about !== undefined ? about : ctx;
    const c = kind ? null : caseOf(text);
    const on = c?.kind === "faq" ? null : on0;
    if (c?.kind === "faq") {
      const open = held ? orders.find((o) => !paid[o.key] && o.id === held.id) : undefined;
      const last = [...orders].reverse().find((o) => paid[o.key]);
      let extra: Partial<Turn> = {};
      if (c.id === "changetime") {
        const m = text.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
        if (held && open && m) {
          const slot = `${m[1]}:${m[2] ?? "00"} ${(m[3] ?? "PM").toUpperCase()}`;
          setHeld({ ...held, slot });
          setOrders((os) => os.map((o) => (o.key === open.key ? { ...o, slot } : o)));
          extra = { ref: held.id, v: slot };
        } else extra = { v: "none" };
      } else if (c.id === "addseat") {
        if (held && open) { const n = (open.seats ?? 2) + 1; setOrders((os) => os.map((o) => (o.key === open.key ? { ...o, seats: n } : o))); extra = { ref: held.id, v: String(n) }; }
        else extra = { v: "none" };
      } else if (c.id === "nevermind") {
        if (held) { setHeld(null); setOrders((os) => os.filter((o) => paid[o.key])); extra = { v: "released" }; }
      } else if (["ticket", "cancelbooking", "calendar"].includes(c.id)) {
        extra = last ? { ref: last.id, v: last.slot } : { v: "none" };
      } else if (c.id === "failed" || c.id === "expired") {
        orderSeq.current += 1;
        const o: Order = { key: `o${orderSeq.current}`, id: "wheel-101", slot: "7:30 PM", after: ti, sim: c.id };
        setOrders((os) => [...os.filter((x) => paid[x.key]), o]);
      }
      setTurns((t) => [...t, { you: text, kind: "faq", ...extra }]);
      run(ti, "faq");
    } else if (on) {
      const k = kind ?? ctxRoute(text);
      setTurns((t) => [...t, { you: text, kind: k, ctx: on }]);
      run(ti, k);
      if (k === "hold") setTimeout(() => hold({ turn: ti, id: on, slot: SLOT_OF(on) }), STEPS.hold.length * 800);
    } else {
      const k = kind ?? route(text);
      setTurns((t) => [...t, { you: text, kind: k }]);
      if (k in SETS && !skipAsk) setForm((f) => ({ ...f, [ti]: true }));
      else run(ti, k);
    }
    setDraft("");
  };
  const ctxL = ctx ? L(ctx) : null;
  const ctxNode: Ctx | null = ctxL ? { title: ctxL.title, place: ctxL.merchant, img: photoOf(ctxL) } : null;
  const heldL = held ? L(held.id) : null;

  return (
    <div className="font-sf flex h-screen bg-[#ffffff] pl-2 pt-2 text-[#000a14]">
      {sidebar && !detail && !mapOpen && (
        <aside className="flex h-[calc(100vh-16px)] w-[300px] shrink-0 max-lg:hidden xl:w-[324px] flex-col items-center overflow-hidden rounded-[16px] border border-[#e1e3e4] pt-5">
          <div className="flex h-[22px] w-full items-center justify-between px-[14px]">
            <Wordmark />
            <button aria-label="Toggle sidebar" onClick={() => setSidebar(false)} className="text-[#000a14]"><Icon name="sidebar" size={16} /></button>
          </div>
          <div className="flex w-full flex-col px-[19px] py-[29px]">
            <button onClick={() => { setTurns([]); setHeld(null); setProgress({}); count.current = 0; }} className="flex h-12 items-center gap-2.5 px-2.5 text-[15px]"><Icon name="compose" size={16} />New Chat</button>
            <div className="flex flex-col gap-4 py-4">
              <p className="px-2.5 text-[15px] font-medium text-[#696b6d]">History</p>
              <div className="flex flex-col">
                {turns[0] && (() => {
                  const li = turns.length - 1;
                  const last = turns[li];
                  const steps = last ? STEPS[last.kind] : [];
                  const at = progress[li] ?? steps.length;
                  const busy = at < steps.length;
                  return (
                    <div className="flex min-h-12 items-center justify-between rounded-[12px] bg-[#f0f0f0] px-2.5 py-2">
                      <span className="min-w-0 pr-3"><span className="block truncate text-[15px]">{turns[0].you}</span>{busy && <span key={at} className="os-reveal block truncate text-[12.5px] text-[#6b6b6b]">{steps[at]}…</span>}</span>
                      {busy ? <span className="size-3.5 shrink-0 animate-spin rounded-full border-[1.5px] border-[#c4c7ca] border-t-[#000a14]" aria-label="Working" /> : <span className="text-[11px] text-[#696b6d]">now</span>}
                    </div>
                  );
                })()}
                {[["Date night picks near home", "11h"], ["Here are a few options for clas…", "14h"], ["There is no set limit on how m…", "2mo"]].map(([t, a]) => (
                  <div key={t} className="flex h-12 items-center justify-between rounded-[12px] px-2.5">
                    <span className="truncate pr-3 text-[15px]">{t}</span><span className="text-[11px] text-[#696b6d]">{a}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col pb-[15px] pt-1.5">
        <div className={`flex h-8 items-start justify-between pl-4 pr-3 ${params.get("embed") ? "hidden" : ""}`}>
          <div className="flex items-center gap-2">
            {(!sidebar || detail || mapOpen) && <RoundBtn icon="sidebar" label="Show sidebar" onClick={() => { setSidebar(true); setDetail(null); setMapOpen(null); }} />}
          </div>
          <div className="flex gap-2">
            <ConciergeBtn />
            <RoundBtn icon="compose" label="Start new chat" onClick={() => { setTurns([]); setHeld(null); setProgress({}); count.current = 0; }} />
            <RoundBtn icon="collapse" label="Collapse chat" href="/desktop" />
          </div>
        </div>

        <div className="no-scrollbar flex min-h-0 flex-1 flex-col items-center overflow-y-auto py-8 px-3.5 [mask-image:linear-gradient(to_bottom,transparent,black_28px,black_calc(100%-36px),transparent)] lg:pl-3.5 lg:pr-0">
          {turns.length === 0 ? (
            <div className="m-auto flex flex-col items-center text-center">
              <span className="text-[#6b6b6b]"><Icon name="bell" size={40} /></span>
              <p className="mt-2 text-[17px] font-medium">Welcome, Eileen</p>
              <p className="mt-1.5 text-[13px] text-[#6b6b6b]">Your concierge handles payments, reservations, and trips around your home.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {(["tonight", "points", "date", "fitness", "cash", "rule"] as const).map((k) => (
                  <button key={k} onClick={() => send(STARTER[k] ?? "", k)} className="h-9 rounded-full border border-[#e1e4e6] bg-white px-3.5 text-[14px] font-medium transition-colors hover:border-[#b3b7bb]">{STARTER[k]}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex w-full max-w-[760px] flex-col gap-5">
              {turns.map((t, ti) => {
                const set = t.kind in SETS ? SETS[t.kind as keyof typeof SETS] : null;
                return (
                  <div key={ti} className="flex flex-col gap-5">
                    <div className="os-send flex flex-col items-end gap-2">
                      {t.ctx && <span className="flex w-[320px] max-w-full items-center gap-3 rounded-[20px] border border-[#e1e3e4] bg-white p-2 pr-3 text-left"><span className="size-12 shrink-0 overflow-hidden rounded-[12px] bg-[#f0f0f0]"><Art l={L(t.ctx)} small /></span><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-[#000a14]">{L(t.ctx).title}</span><span className="flex items-center gap-1 text-[12.5px] text-[#6b6b6b]"><Icon name="pin" size={12} />{L(t.ctx).merchant}</span></span></span>}
                      {t.you.startsWith("(") ? <div className="max-w-[656px] rounded-[16px] border border-dashed border-[#c4c7ca] px-4 py-2.5 text-[13.5px] text-[#6b6b6b]">Prototype: {t.you.slice(1, -1).replace(/^the /i, "The ")}</div> : <div className="max-w-[656px] rounded-[16px] rounded-br-[6px] bg-[#000a14] px-4 py-3 text-[15px] leading-[21px] whitespace-pre-line text-[#ffffff]">{t.you}</div>}
                      <span className="text-[11px] text-[#696b6d]">Now</span>
                    </div>
                    <div className="flex flex-col gap-[15px]">
                      {form[ti] && set ? (
                        /* Same step form as everywhere else (Kaya, Dec 13: "what happened to our new form system?"). */
                        <FormCard title="A few quick questions" lead="Find seats with these preferences:" submit="Show me seats"
                          questions={QUESTIONS.map(([q, opts], i) => { const g = (answers[ti] ?? set.ask)[i] ?? ""; return { key: ["Where", "Mood", "Seats", "When"][i] ?? q, q, options: opts.includes(g) || !g ? opts : [g, ...opts], ...(g ? { pick: g, why: "Suggested" } : {}) }; })}
                          onSubmit={(text, form) => {
                            const v = form.map(([, x]) => x);
                            const ni = count.current;
                            count.current += 1;
                            setAnswers((a) => ({ ...a, [ti]: v, [ni]: v }));
                            setMoved((m) => ({ ...m, [ti]: true }));
                            setTurns((ts) => [...ts, { you: text, kind: t.kind }]);
                            run(ni, t.kind);
                          }} />
                      ) : moved[ti] ? (
                        <p className="text-[13px] text-[#6b6b6b]">↳ {(answers[ti] ?? []).join(" · ")}</p>
                      ) : (<>
                      {mode === "proposed" && <Working steps={STEPS[t.kind]} at={progress[ti] ?? STEPS[t.kind].length} sources={SOURCES[t.kind]} />}
                      {mode === "proposed" && (progress[ti] ?? 99) < STEPS[t.kind].length ? null : <div className="os-stream flex flex-col gap-[15px]">
                      {t.ctx && mode === "proposed" ? (
                        <CtxAnswer t={t} onSend={(q) => send(q)} card={cardFor(ti)} />
                      ) : mode === "current" ? (
                        <div className="flex flex-col gap-[13px] text-[15px] leading-[20px]">
                          <p>To find the best experiences near you, could you confirm your location? You can share a specific neighborhood or address in NYC (like Midtown or Brooklyn), or let me know if you&rsquo;d like to use your home address.</p>
                          <p className="leading-[22px]">In the meantime, you can check out all available events and book directly on the <span className="font-medium underline">Browse Experiences</span> page!</p>
                        </div>
                      ) : t.kind === "find" ? (
                        <FindAnswer t={t} card={cardFor(ti, caseOf(t.you)?.id === "group" ? groupSize(t.you) : undefined)} onSend={(q) => send(q)} work={work} onWork={setWork} onOpen={(p) => setDetail({ turn: ti, p })} onExpand={(picks) => { setDetail(null); setMapOpen({ turn: ti, picks }); }} />
                      ) : t.kind === "faq" ? (
                        <FaqAnswer t={t} onSend={(q) => send(q)} />
                      ) : t.kind === "form" ? (
                        <FindForm onSubmit={(text, form) => post({ you: text, kind: "find", form })} />
                      ) : t.kind === "rule" ? (
                        <RuleAnswer q={t.you} preset={t.form} onPost={(text, form) => post({ you: text, kind: "rule", form })} />
                      ) : set ? (
                        <>
                                                    <p className="text-[15px] leading-[22px]">{set.intro}</p>
                          {(() => {
                            const k = t.kind as SetKind;
                            if (k === "points" || k === "cash") {
                              const total = k === "points" ? Number((t.you.match(/([\d,]{3,})\s*(?:points|pts)/i)?.[1] ?? "12,000").replace(/,/g, "")) : 40;
                              const chosen = budget[ti] ?? set.picks.filter((x) => x.tag !== "Add").map((x) => x.id);
                              const used = chosen.reduce((sum, id) => sum + (k === "points" ? pointsFor(L(id).price) : L(id).price), 0);
                              return <BudgetMeter used={used} total={total} unit={k === "points" ? "pts" : "$"} label={k === "points" ? "" : "Bilt Cash expiring Jan 2"} />;
                            }
                            if (k === "tonight" || k === "fitness") return <TimeStrip picks={set.picks} chosen={(id) => slotPick[`${ti}:${id}`]} onOpen={(p) => setDetail({ turn: ti, p })} />;
                            if ((k === "date" || k === "newhere") && look !== "list") return <PicksMap picks={set.picks} onOpen={(p) => setDetail({ turn: ti, p })} onExpand={() => { setDetail(null); setMapOpen({ turn: ti, picks: set.picks }); }} />;
                            if (k === "rentday") return <p className="flex items-center gap-2 text-[13.5px] text-[#1f5a85]"><span className="grid size-5 place-items-center rounded-full bg-[#e6f4ff] text-[11px]">✓</span>Rent paid · this month&rsquo;s picks</p>;
                            return null;
                          })()}
                          <div className={`grid gap-3 ${look === "list" ? "grid-cols-1 gap-5" : look === "photo" ? "grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))]" : look === "compact" ? "grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))]" : "grid-cols-[repeat(auto-fill,minmax(min(360px,100%),1fr))]"}`}>
                            {set.picks.map((p) => {
                              const cp: CardProps = { p, onSlot: (x: string) => setSlotPick((m) => ({ ...m, [`${ti}:${p.id}`]: x })), asking: ctx === p.id, onAsk: () => setCtx(ctx === p.id ? null : p.id), held: held?.turn === ti && held.id === p.id ? held.slot : null, onHold: (slot: string, pay?: Pay, full?: boolean) => hold({ turn: ti, id: p.id, slot, ...(pay ? { pay } : {}), ...(full ? { full } : {}) }), onCancel: () => setHeld(null), onReview: () => toOrder(), open: detail?.turn === ti && detail.p.id === p.id, onOpen: () => setDetail(detail?.turn === ti && detail.p.id === p.id ? null : { turn: ti, p }), ...(t.kind === "points" || t.kind === "cash" ? (() => { const chosen = budget[ti] ?? set.picks.filter((x) => x.tag !== "Add").map((x) => x.id); const on = chosen.includes(p.id); const cost = (id: string) => (t.kind === "points" ? pointsFor(L(id).price) : L(id).price); const cap = t.kind === "points" ? Number((t.you.match(/([\d,]{3,})\s*(?:points|pts)/i)?.[1] ?? "12,000").replace(/,/g, "")) : 40; const used = chosen.reduce((sum, id) => sum + cost(id), 0); return { pick: { on, fits: used + cost(p.id) <= cap, toggle: () => setBudget((b) => ({ ...b, [ti]: on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id] })) } }; })() : {}) }; return look === "list" ? <ListCard key={p.id} {...cp} book={book} /> : look === "compact" ? <CompactCard key={p.id} {...cp} book={book} /> : look === "ticket" ? <TicketCard key={p.id} {...cp} /> : <Card key={p.id} {...cp} />;
                            })}
                          </div>
                          {look === "list" && <PicksMap picks={set.picks} onOpen={(p) => setDetail({ turn: ti, p })} onExpand={() => { setDetail(null); setMapOpen({ turn: ti, picks: set.picks }); }} />}
                          {look === "list" && <p className="text-[15px] leading-[22px]"><b className="font-semibold">My pick:</b> {L(set.picks[0]?.id ?? "").title} at {L(set.picks[0]?.id ?? "").merchant}. {set.picks[0]?.why}</p>}
                          <SentChips options={set.refine} onPick={(o) => send(o, t.kind, true)} />
                        </>
                      ) : t.kind === "refine" ? (
                        <>
                          <p className="text-[15px] leading-[22px]">Happy to help. Two quick picks and I&rsquo;ll find what&rsquo;s open near home.</p>
                          <Refine onDone={(k) => send(k === "fitness" ? "Show me fitness classes" : k === "date" ? "Show me live music and comedy" : "Show me anything tonight", k as Kind, true)} />
                        </>
                      ) : (
                        <>
                          <p className="text-[15px] leading-[22px]">{/^(thanks|thank you|ty|ok|okay|cool|great|nice|perfect)\b/i.test(t.you) ? "Anytime. Enjoy it." : /^(hi|hello|hey)\b/i.test(t.you) ? "Hi! I find and hold seats at experiences near home. Where should we start?" : "Hmm, I didn’t quite get that. I find and hold seats at experiences near home. Try one of these:"}</p>
                          {/* Starter prompts only when the member hasn't started a search yet: a hello, a typo, or something we can't do.
                              Never mid-search (Kaya, Dec 13: "why would we suggest other prompts when they're already in the rabbit hole?"). */}
                          {!/^(thanks|thank you|ty|ok|okay|cool|great|nice|perfect)\b/i.test(t.you) && <SentChips options={Object.values(STARTER).slice(0, 4)} onPick={(o) => { const k = Object.keys(STARTER).find((x) => STARTER[x] === o); send(o, k as Kind | undefined); }} />}
                        </>
                      )}
                      <Feedback />
                      </div>}
                      </>)}
                    </div>
                    {orders.filter((o) => o.after === ti).map((o) => <OrderCard key={o.key} o={o} onReceipt={(r) => { setDetail(null); setMapOpen(null); setReceipt(r); }} live={!!paid[o.key] || orders[orders.length - 1]?.key === o.key} onRelease={() => setHeld(null)} onSeats={(n) => setOrders((os) => os.map((x) => (x.key === o.key ? { ...x, seats: n } : x)))} onDone={() => { setPaid((x) => ({ ...x, [o.key]: true })); setHeld(null); }} onNext={(q) => { const w = q.startsWith("Tell me when"); setCtx(w ? o.id : null); send(q, w ? "watch" : q.startsWith("Find something before") ? "tonight" : "points", true, w ? o.id : null); }} />)}
                  </div>
                );
              })}
              <div ref={end} />
            </div>
          )}
        </div>

        <div className="relative flex flex-col items-center gap-2 px-3.5 lg:pl-3.5 lg:pr-0">
          {held && heldL && mode === "proposed" && !orderSeen && (
            <button onClick={toOrder} className="flex w-full max-w-[760px] items-center gap-3 rounded-full bg-[#f0f7fe] py-1.5 pl-4 pr-1.5 text-left transition-colors hover:bg-[#e6f1fd]">
              <span className="relative flex size-2 shrink-0"><span className="absolute inset-0 animate-ping rounded-full bg-[#99d5ff]" /><span className="relative size-2 rounded-full bg-[#1f5a85]" /></span>
              <span className="min-w-0 flex-1 truncate text-[13.5px]"><b className="font-medium">{heldL.merchant.replace(/\.$/, "")}, {held.slot}</b><span className="text-[#3d6a8a]"> · saved, not paid</span></span>
              <span className="h-8 shrink-0 whitespace-nowrap rounded-full bg-[#000a14] px-4 text-[13px] font-medium leading-8 text-white">Review and pay</span>
            </button>
          )}
          {ctx && mode === "proposed" && (
            <div className="flex w-full max-w-[760px] flex-wrap gap-2">
              {(orders.some((o) => o.id === ctx && paid[o.key]) ? ["Something else tonight", ...CTX_SUGGEST.slice(1)] : CTX_SUGGEST).map((q) => <button key={q} onClick={() => send(q)} className="h-9 rounded-full border border-[#e1e4e6] bg-white px-3.5 text-[14px] font-medium transition-colors hover:border-[#b3b7bb]">{q}</button>)}
            </div>
          )}
          <Composer value={draft} onChange={setDraft} onSend={() => draft.trim() && send(draft.trim())} width="min(760px, 100%)" context={mode === "proposed" ? ctxNode : null} onClearContext={() => setCtx(null)} />
        </div>
      </div>
      {mapOpen && !detail && (
        <div className="py-2 pr-2 max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:flex max-lg:items-end max-lg:bg-[#000a14]/30 max-lg:p-0" onClick={(e) => e.target === e.currentTarget && setMapOpen(null)}>
          <MapPanel picks={mapOpen.picks} heldId={held?.turn === mapOpen.turn ? held.id : null} onClose={() => setMapOpen(null)} onOpen={(p) => setDetail({ turn: mapOpen.turn, p })} onHold={(p, slot) => hold({ turn: mapOpen.turn, id: p.id, slot })} />
        </div>
      )}
      {receipt && !detail && !mapOpen && (
        <div className="py-2 pr-2 max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:flex max-lg:items-end max-lg:bg-[#000a14]/30 max-lg:p-0" onClick={(e) => e.target === e.currentTarget && setReceipt(null)}>
          <ReceiptPanel key={receipt.id} r={receipt} onClose={() => setReceipt(null)} />
        </div>
      )}
      {detail && (
        <div className="py-2 pr-2 max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:flex max-lg:items-end max-lg:bg-[#000a14]/30 max-lg:p-0" onClick={(e) => e.target === e.currentTarget && setDetail(null)}>
          <Detail p={detail.p} held={held?.turn === detail.turn && held.id === detail.p.id ? held.slot : null} asking={ctx === detail.p.id} onClose={() => setDetail(null)} onHold={(slot, pay, full) => hold({ turn: detail.turn, id: detail.p.id, slot, ...(pay ? { pay } : {}), ...(full ? { full: true } : {}) })} onCancel={() => setHeld(null)} onReview={() => toOrder()} onAsk={() => setCtx(ctx === detail.p.id ? null : detail.p.id)} />
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  return <Suspense fallback={null}><Chat /></Suspense>;
}
