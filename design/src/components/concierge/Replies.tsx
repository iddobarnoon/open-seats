"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Art } from "@/components/SeatCard";
import { discountOf, listingBy, pointsFor, untilStart, type Listing } from "@/lib/listings";

/* The concierge's reply types (Kaya, Dec 12: "come up with UI for what the chat would respond to with, like the
   response architecture"). Each one maps to something the handoff says the concierge can do: search availability,
   hold seats, create and look up watches, look up orders, read the Bilt profile; replies can carry listing links,
   "View watch" and "Review held order", a receipt after anything it changes, and errors inline. */

const L = (id: string) => listingBy(id) as Listing;

/* ---------- shared bits ---------- */
export function Bubble({ from, children }: { from: "you" | "agent"; children: React.ReactNode }) {
  return from === "you" ? (
    <div className="max-w-[80%] self-end rounded-[20px] bg-ink px-4 py-2.5 text-[15px] leading-[1.4] text-white">{children}</div>
  ) : (
    <div className="max-w-[92%] self-start text-[15px] leading-[1.5]">{children}</div>
  );
}

function Btn({ children, primary, onClick }: { children: React.ReactNode; primary?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`h-10 flex-1 rounded-full px-4 text-[14px] font-medium ${primary ? "bg-ink text-white" : "border border-line text-ink"}`}>
      {children}
    </button>
  );
}


const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`w-full overflow-hidden rounded-[18px] border border-line bg-white ${className}`}>{children}</div>
);

/* ---------- last-minute signals (Kaya, Dec 12: "each listing should really emphasize the last minute seats
   aspect"). Every seat leads with time: a live countdown to the start; then how few seats are left (only when the
   release gives a count, never made up); how fresh the release is; and the price framed as a last-minute price. */
export function useCountdown(hours: number) {
  const [left, setLeft] = useState(Math.round(hours * 3600));
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return left;
}
const fmtLeft = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h >= 1) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(s % 60).padStart(2, "0")}s`;
};
export function Starts({ l, onPhoto = true }: { l: Listing; onPhoto?: boolean }) {
  const left = useCountdown(l.startsIn);
  const soon = left < 3600;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums ${onPhoto ? "bg-black/75 text-white backdrop-blur" : "bg-soft text-ink"}`}
    >
      <i className={`h-1.5 w-1.5 rounded-full ${soon ? "animate-pulse bg-[#ff4d3d]" : "bg-[#5ee08a]"}`} />
      Starts in {fmtLeft(left)}
    </span>
  );
}
export function SeatsLeft({ l }: { l: Listing }) {
  if (l.seats === undefined || !l.capacity) return null;
  const share = l.seats / l.capacity;
  return (
    <span className="flex items-center gap-2 text-[12px]">
      <span className="flex h-1.5 w-16 overflow-hidden rounded-full bg-line">
        <span className={`h-full rounded-full ${share <= 0.25 ? "bg-[#e5484d]" : "bg-ink"}`} style={{ width: `${Math.max(8, share * 100)}%` }} />
      </span>
      <span className={share <= 0.25 ? "font-medium text-[#c4372f]" : "text-ink-2"}>
        {l.seats} of {l.capacity} left
      </span>
    </span>
  );
}
const released = (l: Listing) => (l.released === undefined ? null : l.released < 60 ? `Released ${l.released} min ago` : `Released ${Math.round(l.released / 60)}h ago`);
function LastPrice({ l }: { l: Listing }) {
  if (l.price === 0) return <b className="font-semibold">Free</b>;
  return (
    <span className="flex flex-wrap items-baseline gap-x-1.5">
      <b className="font-semibold">{pointsFor(l.price).toLocaleString()} pts</b>
      <span className="text-[12px] text-ink-3">
        ${l.price} last-minute{l.regular ? ` · was $${l.regular}` : ""}
      </span>
    </span>
  );
}

/* ---------- 1. Seat results: a row of compact cards, swipeable, each holdable ---------- */
export function SeatResults({ ids, total }: { ids: string[]; total?: number }) {
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-1">
        {ids.map((id) => {
          const l = L(id);
          const off = discountOf(l);
          return (
            <div key={id} className="flex w-[78%] shrink-0 snap-start flex-col overflow-hidden rounded-[16px] border border-line bg-white">
              <span className="relative block h-[132px]">
                <Art l={l} />
                <span className="absolute left-2 top-2"><Starts l={l} /></span>
                {off > 0 && <span className="absolute right-2 top-2 rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold">{off}% off</span>}
              </span>
              <span className="flex flex-1 flex-col gap-1 p-3">
                <span className="text-[11.5px] text-ink-3">
                  {l.neighborhood}
                  {released(l) ? ` · ${released(l)}` : ""}
                </span>
                <Link href={`/listing/${id}`} className="text-[14px] font-semibold leading-[1.25]">
                  {l.title}
                </Link>
                <span className="text-[12.5px] text-ink-2">{l.merchant}</span>
                <span className="pt-1"><SeatsLeft l={l} /></span>
                <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-[13px]">
                  <LastPrice l={l} />
                  <button className="h-8 rounded-full bg-ink px-3.5 text-[12.5px] font-medium text-white">Hold</button>
                </span>
              </span>
            </div>
          );
        })}
      </div>
      {total && total > ids.length && <span className="text-[13px] text-ink-3">{total - ids.length} more in Explore →</span>}
    </div>
  );
}

/* ---------- 2. One seat, opened up in the chat: enough to decide, plus the hold ---------- */
export function SeatDetail({ id }: { id: string }) {
  const l = L(id);
  const [qty, setQty] = useState(2);
  return (
    <Card>
      <div className="flex gap-4 p-3">
        <span className="block h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[12px]">
          <Art l={l} small />
        </span>
        <div className="flex min-w-0 flex-col gap-1 py-1">
          <span><Starts l={l} onPhoto={false} /></span>
          <span className="text-[12px] text-ink-3">
            {l.category} · {l.neighborhood}
          </span>
          <span className="text-[16px] font-semibold leading-[1.25]">{l.title}</span>
          <span className="text-[13px] text-ink-2">{l.merchant}</span>
          <span className="pt-1 text-[14px]">
            <LastPrice l={l} />
          </span>
        </div>
      </div>
      <p className="px-4 pb-3 text-[13.5px] leading-[1.5] text-ink-2">{l.description}</p>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
        <span className="flex items-center gap-2 text-[13.5px]">
          <button aria-label="Fewer" onClick={() => setQty(Math.max(1, qty - 1))} className="h-9 w-9 rounded-full border border-line">−</button>
          <span className="w-12 text-center tabular-nums">{qty} seats</span>
          <button aria-label="More" onClick={() => setQty(Math.min(l.seats ?? 8, qty + 1))} className="h-9 w-9 rounded-full border border-line">+</button>
        </span>
        <span className="ml-auto">{l.capacity ? <SeatsLeft l={l} /> : <span className="text-[12.5px] text-ink-3">{l.seats !== undefined ? `${l.seats} left` : "Seat count undisclosed"}</span>}</span>
        <span className="flex w-full">
          <Btn primary>Hold my seat</Btn>
        </span>
      </div>
    </Card>
  );
}

/* ---------- 3. Hold receipt: the hold is not a payment; the clock runs; one tap to Bilt Checkout ---------- */
export function HoldReceipt({ id, qty = 2, minutes = 10 }: { id: string; qty?: number; minutes?: number }) {
  const l = L(id);
  const [left, setLeft] = useState(minutes * 60);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <Card>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[12.5px]">
        <i className="h-1.5 w-1.5 rounded-full bg-good" />
        <span className="font-medium">Held</span>
        <span className="text-ink-3">· not paid yet</span>
        <span className="ml-auto font-mono tabular-nums">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-[10px]">
          <Art l={l} small />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[14.5px] font-semibold">{l.title}</span>
          <span className="text-[12.5px] text-ink-3">
            {qty} seats · {untilStart(l)} · {l.neighborhood}
          </span>
        </span>
        <span className="ml-auto whitespace-nowrap text-right text-[14px] font-semibold">{(pointsFor(l.price) * qty).toLocaleString()} pts</span>
      </div>
      <div className="flex items-center gap-2 border-t border-line px-4 py-3">
        <Btn primary>Review held order</Btn>
        <Btn>Cancel hold</Btn>
      </div>
    </Card>
  );
}

/* ---------- 4. Watch receipt: what it understood, in fields, so a wrong read is easy to spot ---------- */
export function WatchReceipt({ mode = "hold" }: { mode?: "hold" | "notify" }) {
  const rows: [string, string][] = [
    ["When", "Thu Dec 17, after 7 PM"],
    ["What", "Pottery, Tufting"],
    ["Where", "Near home (Greenpoint)"],
    ["Budget", "Up to $60 a seat"],
    ["Seats", "2"],
  ];
  return (
    <Card>
      <div className="flex items-center gap-2 px-4 pt-3 text-[12.5px]">
        <span className="font-medium">Watch created</span>
        <span className="text-ink-3">· {mode === "hold" ? "Hold it for me" : "Let me know"}</span>
      </div>
      <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1.5 px-4 py-3 text-[13.5px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-3">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="px-4 pb-3 text-[12.5px] text-ink-3">
        {mode === "hold" ? "I'll hold the biggest discount for 30 minutes. You still decide at checkout." : "One heads-up per match."}
      </p>
      <div className="flex gap-2 border-t border-line px-4 py-3">
        <Btn>View watch</Btn>
        <Btn>Pause</Btn>
      </div>
    </Card>
  );
}

/* ---------- 5. Match alert: the agent speaking first, when a watch finds something ---------- */
export function MatchAlert({ id }: { id: string }) {
  const l = L(id);
  return (
    <Card>
      <div className="flex items-center gap-2 bg-soft px-4 py-2 text-[12.5px]">
        <span className="font-medium">New match</span>
        <span className="text-ink-3">· for &ldquo;Live music this weekend for 2&rdquo;</span>
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-[10px]">
          <Art l={l} small />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[14.5px] font-semibold">{l.title}</span>
          <span className="text-[12.5px] text-ink-3">{l.merchant}</span>
          <span className="pt-1"><Starts l={l} onPhoto={false} /></span>
          <span className="pt-1 text-[13px]">
            <LastPrice l={l} />
          </span>
        </span>
      </div>
      <div className="flex gap-2 border-t border-line px-4 py-3">
        <Btn primary>Hold 2 seats</Btn>
        <Btn>Not this one</Btn>
      </div>
    </Card>
  );
}

/* ---------- 6. Order status: the Held → Checkout → Paid → Booking → Result track ---------- */
const STEPS = ["Held", "Checkout", "Paid", "Booking", "Result"];
export function OrderStatus({ at = 3, id = "wheel-101" }: { at?: number; id?: string }) {
  const l = L(id);
  return (
    <Card>
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-[14.5px] font-semibold">{l.title}</span>
        <span className="text-[12.5px] text-ink-3">2 seats</span>
      </div>
      <ol className="flex items-center gap-1 px-4 py-4">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 flex-col gap-1.5">
            <span className={`h-1 rounded-full ${i < at ? "bg-ink" : i === at ? "bg-ink/40" : "bg-line"}`} />
            <span className={`text-[11.5px] ${i <= at ? "text-ink" : "text-ink-3"}`}>{s}</span>
          </li>
        ))}
      </ol>
      <p className="border-t border-line px-4 py-3 text-[13px] text-ink-2">Paid with Bilt. Booking with the studio now; this updates on its own.</p>
    </Card>
  );
}

/* ---------- 7. Booking result: confirmation, or what happened and what's next ---------- */
export function BookingResult({ kind = "confirmed" }: { kind?: "confirmed" | "practice" | "attention" }) {
  const l = L("wheel-101");
  if (kind === "attention")
    return (
      <Card className="border-[#f0d9a8]">
        <div className="bg-[#fff8ea] px-4 py-3 text-[13.5px]">
          <b className="font-semibold">Needs attention.</b> The studio&rsquo;s site asked for a login, so the booking stopped before anything was charged by them.
        </div>
        <div className="flex gap-2 px-4 py-3">
          <Btn primary>Retry booking</Btn>
          <Btn>View order</Btn>
        </div>
      </Card>
    );
  return (
    <Card>
      <div className="flex flex-col gap-1 px-4 py-4">
        <span className="text-[12.5px] text-ink-3">{kind === "practice" ? "Practice run complete" : "Booking confirmation"}</span>
        <span className="text-[16px] font-semibold">{l.title}</span>
        <span className="text-[13px] text-ink-2">
          {l.merchant} · {l.address}
        </span>
      </div>
      {kind === "confirmed" ? (
        <div className="flex items-center justify-between border-t border-dashed border-line px-4 py-3">
          <span className="text-[12.5px] text-ink-3">Show this at the door</span>
          <span className="font-mono text-[18px] tracking-[0.12em]">OS-7K4Q</span>
        </div>
      ) : (
        <p className="border-t border-line px-4 py-3 text-[13px] text-ink-2">The browser stopped before Register. You don&rsquo;t have a ticket yet.</p>
      )}
    </Card>
  );
}

/* ---------- 8. Bilt profile: what the concierge can see about you ---------- */
export function ProfileCard() {
  const rows: [string, string][] = [
    ["Points", "12,480"],
    ["Tier", "Gold"],
    ["Bilt Cash", "$24.00"],
    ["Home", "Greenpoint"],
  ];
  return (
    <Card>
      <div className="grid grid-cols-2 gap-px bg-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 bg-white px-4 py-3">
            <span className="text-[12px] text-ink-3">{k}</span>
            <span className="text-[16px] font-semibold">{v}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ---------- 9. Clarifying question: quick replies instead of making you type ---------- */
export function QuickReplies({ options, onPick }: { options: string[]; onPick?: (o: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} onClick={() => onPick?.(o)} className="h-9 rounded-full border border-line px-4 text-[14px] hover:border-ink">
          {o}
        </button>
      ))}
    </div>
  );
}

/* ---------- 10. Tool status: what the concierge is doing right now, then what it found ---------- */
export function ToolLine({ done, children }: { done?: boolean; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-[13px] text-ink-3">
      {done ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-good" aria-hidden="true">
          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <i className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-ink-3 border-t-transparent" />
      )}
      {children}
    </span>
  );
}

/* ---------- 11. Error: said plainly, with the way forward ---------- */
export function ErrorLine() {
  return (
    <div className="flex items-center gap-3 rounded-[12px] border border-line px-4 py-3 text-[13.5px]">
      <span className="text-ink-2">That seat sold out while we were talking.</span>
      <button className="ml-auto font-medium underline underline-offset-4">Show similar</button>
    </div>
  );
}

/* ---------- 13. Watch list: looking up what it's watching for ---------- */
export function WatchList() {
  const rows: [string, string, boolean][] = [
    ["Live music this weekend for 2", "Let me know", true],
    ["Tufting next Thursday, under $60", "Hold it for me", true],
    ["A morning reformer class in Fort Greene", "Let me know", false],
  ];
  return (
    <Card>
      {rows.map(([t, m, on], i) => (
        <div key={t} className={`flex items-center gap-3 px-4 py-3 ${i ? "border-t border-line" : ""}`}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[14px] font-medium">{t}</span>
            <span className="text-[12px] text-ink-3">{m}</span>
          </span>
          <span className={`flex items-center gap-1.5 text-[12px] ${on ? "text-good" : "text-ink-3"}`}>
            <i className={`h-1.5 w-1.5 rounded-full ${on ? "bg-good" : "bg-ink-3"}`} />
            {on ? "Active" : "Paused"}
          </span>
        </div>
      ))}
    </Card>
  );
}
