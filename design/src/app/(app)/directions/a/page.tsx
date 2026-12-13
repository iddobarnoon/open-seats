"use client";

import { useState } from "react";
import { Bell, Chips, Reassure, HoldBar, L, LastMinute, Meta, Say, Serif, Shell, Status, Thumb, TimeBtn, Why, You, price } from "@/components/directions/Kit";
import { useCountdown } from "@/components/concierge/Replies";
import type { Listing } from "@/lib/listings";

/* Direction A · Cards in the thread. Closest to ChatGPT (Kaya, Dec 12: "we want to mimic a similar experience to like
   the ChatGPT app"), built from Bilt's own listing anatomy (bilt.com/rewards/experiences): thumbnail, title, icon meta
   row, serif italic one-liner, "pts or $" price, bell + filled time pill. Tap a time and that card becomes the hold;
   a slim bar keeps the hold in view; refine chips re-run the search. */

const PICKS = [
  { id: "reformer-9", tag: "Closest to home", slots: ["7:00 PM", "7:45 PM"], line: "A 50-minute reformer class, grip socks on the house", why: "You asked for Pilates tonight near home. Still Point is 9 minutes from Greenpoint." },
  { id: "wheel-101", tag: "Best deal", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "You held two pottery classes this month. This one is 40% off." },
  { id: "sauna-social", tag: "Later tonight", slots: ["9:00 PM", "9:30 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
];

function Urgency({ l }: { l: Listing }) {
  const left = useCountdown(l.startsIn);
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60);
  return <LastMinute>Last-minute · starts in {h}h {String(m).padStart(2, "0")}m{l.seats ? ` · ${l.seats} left` : ""}</LastMinute>;
}

function Pick({ p, held, onHold }: { p: (typeof PICKS)[number]; held: string | null; onHold: (slot: string) => void }) {
  const l = L(p.id);
  if (held)
    return (
      <div className="flex flex-col gap-3 rounded-[12px] border border-line bg-white p-4">
        <div className="flex gap-3">
          <Thumb l={l} className="h-16 w-16" />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-medium text-good">Held · not paid yet</div>
            <div className="truncate text-[16px] font-medium">{l.title}</div>
            <Meta items={[{ icon: "pin", text: l.merchant }, { icon: "clock", text: `Tonight ${held}` }]} />
          </div>
        </div>
        <div className="flex gap-2">
          <TimeBtn>Review held order</TimeBtn>
          <TimeBtn ghost>Cancel hold</TimeBtn>
        </div>
        <Reassure>Nothing is charged until you pay</Reassure>
      </div>
    );
  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-line bg-white p-4">
      <div className="flex gap-3">
        <Thumb l={l} className="h-[72px] w-[72px]" />
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-medium text-gold">{p.tag}</div>
          <div className="text-[18px] font-medium leading-tight tracking-[-0.01em]">{l.title}</div>
          <div className="pt-1"><Meta items={[{ icon: "pin", text: l.neighborhood }, { icon: "tag", text: l.category }, { icon: "cal", text: "Tonight" }]} /></div>
        </div>
      </div>
      <Serif>{p.line}</Serif>
      <Urgency l={l} />
      <div className="text-[18px] font-medium">{price(l)}{l.regular ? <span className="text-[13px] font-normal text-ink-2"> · was ${l.regular}</span> : null}</div>
      <div className="flex items-center gap-2">
        <Bell />
        {p.slots.map((s) => <TimeBtn key={s} onClick={() => onHold(s)}>{s}</TimeBtn>)}
      </div>
      <Why text={p.why} />
    </div>
  );
}

export default function DirectionA() {
  const [held, setHeld] = useState<{ id: string; slot: string } | null>(null);
  const [refined, setRefined] = useState<string[]>([]);
  return (
    <Shell title="A · Cards in the thread" pinned={held ? <HoldBar id={held.id} qty={1} onCancel={() => setHeld(null)} /> : null}>
      <You>pilates or something chill tonight near me?</You>
      <Status>Checked 14 studios near Greenpoint · 3 open tonight</Status>
      <Say>
        <b className="font-medium">My pick: <span className="text-blue">Still Point at 7</span>.</b> It&rsquo;s the closest and 2 seats just opened. Tap a time to hold it. Nothing is charged until you pay.
      </Say>
      {PICKS.map((p) => (
        <Pick key={p.id} p={p} held={held?.id === p.id ? held.slot : null} onHold={(slot) => setHeld({ id: p.id, slot })} />
      ))}
      <Chips options={["Cheaper", "Later tonight", "Closer", "+1 friend"]} picked={refined} onPick={(o) => setRefined((r) => (r.includes(o) ? r.filter((x) => x !== o) : [...r, o]))} />
      {refined.length > 0 && <Status>Updating for: {refined.join(", ").toLowerCase()}…</Status>}
    </Shell>
  );
}
