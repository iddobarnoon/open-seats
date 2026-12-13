"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RoundBtn } from "@/components/desktop/Shell";
import { Art } from "@/components/SeatCard";
import { Countdown } from "@/components/directions/Kit";
import { LISTINGS, pointsFor, type Listing } from "@/lib/listings";

/* Receipts (Kaya, Dec 13: "a receipts tab to see what things you have held, what things you have actually
   purchased"). One place for every seat, from hold to booking. It follows the order lifecycle in
   packages/domain/src/Order.ts: held → checkout open → paid → booking → confirmed, or it ends as expired, cancelled,
   refunded or needs attention. A hold, a payment and a booking are three separate events, so each row says exactly
   which ones have happened. Everything here is sample data; confirmation codes are made up.
   Open questions, marked [?] on the page: how long a hold lasts (the chat says 10 minutes, the Watching section
   says 30; the server makes it a setting) and the refund rules. */

// Placeholder photo (free Unsplash image) for the listing that has none in the prototype.
const PHOTO: Record<string, string> = { "wheel-101": "https://images.unsplash.com/photo-1794208936282-b62c8e6082ba?w=300&q=80&fm=jpg&fit=crop" };
function Thumb({ l }: { l: Listing }) {
  const src = PHOTO[l.id];
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <Art l={l} small />;
}
const by = (id: string) => LISTINGS.find((l) => l.id === id) as Listing;

type Status = "held" | "checkout_open" | "paid" | "booking" | "confirmed" | "needs_attention" | "refunded" | "expired" | "cancelled";
type Receipt = { id: string; listing: string; when: string; qty: number; status: Status; pay: "points" | "cash" | null; code?: string; steps: [string, string][] };

const RECEIPTS: Receipt[] = [
  { id: "r1", listing: "wheel-101", when: "Tonight · 7:30 PM", qty: 2, status: "held", pay: null, steps: [["7:12 PM", "Saved 2 seats. Nothing charged."]] },
  { id: "r2", listing: "late-set", when: "Tonight · 9:30 PM", qty: 2, status: "booking", pay: "points", steps: [["6:40 PM", "Saved 2 seats. Nothing charged."], ["6:44 PM", "Paid 3,600 pts with Bilt."], ["6:44 PM", "Booking with Third Rail…"]] },
  { id: "r3", listing: "reformer-9", when: "Tomorrow · 7:00 PM", qty: 1, status: "confirmed", pay: "points", code: "OS-4821", steps: [["Yesterday", "Saved 1 seat. Nothing charged."], ["Yesterday", "Paid 2,200 pts with Bilt."], ["Yesterday", "Booked with Still Point Pilates."]] },
  { id: "r4", listing: "supper-club", when: "Sat · 7:00 PM", qty: 2, status: "confirmed", pay: "cash", code: "OS-4790", steps: [["Mon", "Saved 2 seats. Nothing charged."], ["Mon", "Paid $96 by card."], ["Mon", "Booked with Table Nine."]] },
  { id: "r5", listing: "sauna-social", when: "Last Thu · 9:00 PM", qty: 1, status: "refunded", pay: "cash", steps: [["Last Wed", "Saved 1 seat. Nothing charged."], ["Last Wed", "Paid $35 by card."], ["Last Wed", "Bathhouse Row couldn’t confirm the seat."], ["Last Wed", "Refunded $35 to your card. [?]"]] },
  { id: "r6", listing: "book-talk", when: "Last Tue · 7:00 PM", qty: 1, status: "expired", pay: null, steps: [["Last Tue", "Saved 1 seat. Nothing charged."], ["Last Tue", "Time ran out. Nothing charged, seat released."]] },
];

const LABEL: Record<Status, [string, string]> = {
  held: ["Saved · not paid", "bg-[#e6f4ff] text-[#000a14]"],
  checkout_open: ["Paying", "bg-[#e6f4ff] text-[#000a14]"],
  paid: ["Paid", "bg-[#99d5ff] text-[#000a14]"],
  booking: ["Paid · booking", "bg-[#99d5ff] text-[#000a14]"],
  confirmed: ["Booked", "bg-[#000a14] text-white"],
  needs_attention: ["Needs you", "bg-[#fde8e4] text-[#9b2c1f]"],
  refunded: ["Refunded", "bg-[#f0f1f2] text-[#6b6b6b]"],
  expired: ["Not booked", "bg-[#f0f1f2] text-[#6b6b6b]"],
  cancelled: ["Cancelled", "bg-[#f0f1f2] text-[#6b6b6b]"],
};
const GROUP: Record<Status, "Saved" | "Upcoming" | "Past"> = { held: "Saved", checkout_open: "Saved", paid: "Upcoming", booking: "Upcoming", confirmed: "Upcoming", needs_attention: "Upcoming", refunded: "Past", expired: "Past", cancelled: "Past" };
const FILTERS = ["All", "Saved", "Upcoming", "Past"] as const;

const amount = (r: Receipt) => { const l = by(r.listing); if (l.price === 0) return "Free"; if (r.pay === "cash") return `$${l.price * r.qty}`; return `${(pointsFor(l.price) * r.qty).toLocaleString()} pts`; };

/* Receipts, round 2 (Kaya, Dec 13): side by side. The list on the left, the receipt itself on the right, in the same
   style as the event panel in the chat. The chat's "View receipt" button lands here with that booking selected. */
function Row({ r, sel, onSel }: { r: Receipt; sel: boolean; onSel: () => void }) {
  const l = by(r.listing);
  const [label, tone] = LABEL[r.status];
  return (
    <button onClick={onSel} className={`flex w-full items-center gap-3.5 rounded-[18px] p-2.5 text-left transition-colors ${sel ? "bg-[#f0f7fe] ring-1 ring-[#99d5ff]" : "hover:bg-[#f8f8f8]"}`}>
      <span className={`size-14 shrink-0 overflow-hidden rounded-[12px] ${GROUP[r.status] === "Past" ? "opacity-60 grayscale" : ""}`}><Thumb l={l} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{l.title}</span>
        <span className="mt-0.5 block truncate text-[13px] text-[#6b6b6b]">{l.merchant} · {r.when}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${tone}`}>{label}</span>
        <span className="text-[13px] font-medium tabular-nums">{r.status === "held" ? <span className="text-[#6b6b6b]"><Countdown minutes={10} /></span> : amount(r)}</span>
      </span>
    </button>
  );
}

function Detail({ r }: { r: Receipt }) {
  const l = by(r.listing);
  const [released, setReleased] = useState(false);
  const [label, tone] = released ? ["Cancelled", "bg-[#f0f1f2] text-[#6b6b6b]"] : LABEL[r.status];
  const pill = "flex h-11 flex-1 items-center justify-center rounded-full border border-[#e1e4e6] text-[14px] font-medium transition-colors hover:border-[#000a14]";
  return (
    <aside key={r.id} className="os-slide sticky top-6 flex max-h-[calc(100vh-48px)] flex-col overflow-y-auto rounded-[22px] border border-[#e1e3e4] bg-white p-2.5 no-scrollbar">
      <div className="relative h-[220px] shrink-0 overflow-hidden rounded-[14px]">
        <Thumb l={l} />
        <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[12px] font-medium ${tone === LABEL.confirmed[1] ? "bg-white text-[#000a14]" : tone}`}>{label}</span>
      </div>
      <div className="flex flex-col gap-6 p-3.5 pt-5">
        <div>
          <h2 className="text-[24px] font-medium leading-tight">{l.title}</h2>
          <p className="mt-1 text-[14.5px] text-[#3d4247]">{l.merchant} · {r.when} · {r.qty} {r.qty === 1 ? "seat" : "seats"}</p>
        </div>

        {(r.code || r.pay) && (
          <div className="divide-y divide-[#eef0f1] overflow-hidden rounded-[14px] border border-[#e1e3e4] text-[14px]">
            {r.code && <div className="flex items-center justify-between px-4 py-3"><span className="text-[#6b6b6b]">Confirmation</span><b className="text-[17px] font-medium tracking-[0.02em] tabular-nums">{r.code}</b></div>}
            {r.pay && <div className="flex items-center justify-between px-4 py-3"><span className="text-[#6b6b6b]">{r.status === "refunded" ? "Refunded" : "Paid"}</span><span className="tabular-nums">{amount(r)} <span className="text-[#6b6b6b]">· {r.pay === "points" ? "Points" : "Bilt Cash"}</span></span></div>}
            <div className="flex items-center justify-between px-4 py-3"><span className="text-[#6b6b6b]">Where</span><span className="text-right">{l.address ?? l.neighborhood}</span></div>
          </div>
        )}

        <section>
          <h3 className="mb-3 text-[15px] font-medium">What happened</h3>
          <ol className="flex flex-col gap-3">
            {r.steps.map(([t, x], i) => (
              <li key={i} className="flex gap-3 text-[14px]">
                <span className="mt-[5px] size-2.5 shrink-0 rounded-full bg-[#99d5ff]" />
                <span className="min-w-0 flex-1">{x}<span className="block text-[12.5px] text-[#989898]">{t}</span></span>
              </li>
            ))}
            {released && <li className="flex gap-3 text-[14px]"><span className="mt-[5px] size-2.5 shrink-0 rounded-full bg-[#c4c7ca]" /><span>Cancelled. Nothing was charged and the seats are back on sale.<span className="block text-[12.5px] text-[#989898]">Just now</span></span></li>}
          </ol>
        </section>

        {r.status === "held" && !released && <p className="-mb-3 text-[13.5px] text-[#6b6b6b]">Not paid yet. Review and pay to book it, or cancel to let the seats go.</p>}
        <div className="flex gap-2">
          {r.status === "held" && !released && <><Link href={`/desktop/chat?ctx=${l.id}&q=${encodeURIComponent("Hold it for me")}`} className="flex h-11 flex-1 items-center justify-center rounded-full bg-[#000a14] text-[14px] font-medium text-white">Review and pay</Link><button onClick={() => setReleased(true)} className={pill}>Cancel</button></>}
          {(r.status === "confirmed" || r.status === "booking") && <><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${l.address ?? l.neighborhood}, New York`)}`} target="_blank" rel="noreferrer" className={pill}>Directions</a><Link href={`/desktop/chat?ctx=${l.id}&q=${encodeURIComponent("Tell me more about it")}`} className={pill}>Ask the concierge</Link></>}
          {GROUP[r.status] === "Past" && <Link href={`/desktop/chat?ctx=${l.id}&q=${encodeURIComponent("Find something cheaper like this")}`} className={pill}>Find something like it</Link>}
        </div>
        {r.status === "booking" && <p className="-mt-3 text-[13px] text-[#6b6b6b]">Your concierge is finishing the booking with {l.merchant}. The confirmation shows up here.</p>}

        <p className="border-t border-[#f0f0f0] pt-5 font-serif text-[16px] leading-relaxed">{l.description}</p>
      </div>
    </aside>
  );
}

function ReceiptsPage() {
  const q = useSearchParams();
  const fresh = q.get("new");
  const extra: Receipt[] = fresh && LISTINGS.some((l) => l.id === fresh) ? [{ id: "new", listing: fresh, when: q.get("slot") ?? "Tonight", qty: 2, status: "confirmed", pay: q.get("pay") === "points" ? "points" : "cash", code: "OS-4822", steps: [["Just now", "Saved 2 seats. Nothing charged."], ["Just now", `Paid ${q.get("pay") === "points" ? "with Points" : "with Bilt Cash"}.`], ["Just now", `Booked with ${by(fresh).merchant.replace(/\.$/, "")}.`]] }] : [];
  const all = [...extra, ...RECEIPTS.filter((r) => !(fresh && r.listing === fresh && r.status === "held"))];
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [sel, setSel] = useState<string | null>(null);
  const shown = all.filter((r) => filter === "All" || GROUP[r.status] === filter);
  const groups = (["Saved", "Upcoming", "Past"] as const).filter((g) => shown.some((r) => GROUP[r.status] === g));
  const current = (sel ? all.find((r) => r.id === sel) : extra[0]) ?? shown[0];
  return (
    <div className="font-sf flex min-h-screen justify-center bg-white text-[#000a14]">
      <div className="flex w-full max-w-[1512px]">
        {/* Left nav removed (Kaya, Dec 13: "we dont need this"); Back leads out. */}
        <main className="min-w-0 flex-1 px-8 pb-16 pt-8">
          <div className="flex items-center gap-3"><RoundBtn icon="left" label="Back" href="/desktop/chat" size={40} /><h1 className="text-[22px] font-semibold">Receipts</h1></div>
          <p className="mt-2 max-w-[640px] text-[13.5px] text-[#6b6b6b]">Saved means the seats are kept for you for a few minutes [?] and nothing is charged. Paying is the only step that charges you. Booked means the place confirmed it.</p>

          <div className="mt-6 grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-start gap-6 max-md:grid-cols-1">
            <div>
              <div className="flex gap-1.5">
                {FILTERS.map((f) => <button key={f} onClick={() => setFilter(f)} className={`h-9 rounded-full px-4 text-[13.5px] font-medium transition-colors ${filter === f ? "bg-[#000a14] text-white" : "border border-[#e1e4e6] hover:border-[#b3b7bb]"}`}>{f}{f !== "All" && <span className="ml-1.5 opacity-60">{all.filter((r) => GROUP[r.status] === f).length}</span>}</button>)}
              </div>
              {groups.map((g) => (
                <section key={g} className="mt-6">
                  <h2 className="mb-1.5 px-2.5 text-[13px] font-medium text-[#989898]">{g}</h2>
                  <div className="space-y-1">{shown.filter((r) => GROUP[r.status] === g).map((r) => <Row key={r.id} r={r} sel={current?.id === r.id} onSel={() => setSel(r.id)} />)}</div>
                </section>
              ))}
              <p className="mt-8 px-2.5 text-[12.5px] text-[#989898]">Sample data. Confirmation codes are made up.</p>
            </div>
            {current && <Detail r={current} />}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function Receipts() {
  return <Suspense><ReceiptsPage /></Suspense>;
}
