import { notFound } from "next/navigation";
import {
  BookingResult, Bubble, ErrorLine, HoldReceipt, MatchAlert, OrderStatus, ProfileCard, QuickReplies, SeatDetail, SeatResults, ToolLine, WatchReceipt,
} from "@/components/concierge/Replies";

/* The response architecture (Kaya, Dec 12): every reply the concierge can send, with when it's used, what it carries
   and what it lets you do. Grounded in the handoff's concierge abilities: search availability, hold seats, create
   and look up watches, look up orders, read the Bilt profile, receipts after changes, errors inline. */
type Spec = { n: string; name: string; when: string; carries: string; actions: string; demo: React.ReactNode };

const SPECS: Spec[] = [
  { n: "1", name: "Answer", when: "Every turn. A sentence or two before any card, saying what it found or did.", carries: "Plain text, short.", actions: "None.", demo: <Bubble from="agent">A few seats opened up tonight. The pottery class is closest to you and 40% off.</Bubble> },
  { n: "2", name: "Working", when: "While a tool runs (search, hold, watch), then it settles into a one-line receipt.", carries: "What it's doing, then the result count or outcome.", actions: "None.", demo: <div className="flex flex-col gap-2"><ToolLine>Searching open seats tonight near Greenpoint…</ToolLine><ToolLine done>Searched open seats tonight near Greenpoint · 5 found</ToolLine></div> },
  { n: "3", name: "Seat results", when: "A search with more than one match.", carries: "Up to 4 compact seats, soonest first: photo, discount, time until, neighborhood, title, merchant, points or Free.", actions: "Hold (opens the hold right there), tap a title for the listing, 'more in Explore'.", demo: <SeatResults ids={["wheel-101", "late-set", "open-mic"]} total={5} /> },
  { n: "4", name: "Seat detail", when: "One seat is the answer, or you picked one from results.", carries: "Everything needed to decide: description, seats left or 'Seat count undisclosed', price.", actions: "Seat count, Hold my seat.", demo: <SeatDetail id="wheel-101" /> },
  { n: "5", name: "Hold receipt", when: "After any hold, manual or by the agent.", carries: "Held, not paid; the countdown; seats, time, total points.", actions: "Review held order (one tap to Bilt Checkout), Cancel hold.", demo: <HoldReceipt id="wheel-101" /> },
  { n: "6", name: "Clarifying question", when: "When one missing detail changes the answer (night, party size, mode).", carries: "The question as text, then 2 to 4 quick replies.", actions: "Tap a reply; typing still works.", demo: <div className="flex flex-col gap-3"><Bubble from="agent">Should I just tell you, or hold the best one when it opens?</Bubble><QuickReplies options={["Hold it for me", "Just let me know"]} /></div> },
  { n: "7", name: "Watch receipt", when: "After creating a watch.", carries: "What it understood, as fields (when, what, where, budget, seats) so a wrong read is easy to spot; the mode.", actions: "View watch, Pause.", demo: <WatchReceipt mode="hold" /> },
  { n: "8", name: "Match alert", when: "The agent speaking first: a watch found a seat (notify mode, or after an auto-hold).", carries: "Which watch it's for, the seat.", actions: "Hold, Not this one.", demo: <MatchAlert id="late-set" /> },
  { n: "9", name: "Order status", when: "Asking about an order, or after paying.", carries: "Held → Checkout → Paid → Booking → Result, and one line on what's happening.", actions: "Updates on its own.", demo: <OrderStatus at={3} /> },
  { n: "10", name: "Booking result", when: "When booking finishes.", carries: "Confirmation code (only when one exists), or 'Practice run complete', or what needs attention.", actions: "Retry booking, View order (when it needs attention).", demo: <div className="flex flex-col gap-3"><BookingResult kind="confirmed" /><BookingResult kind="attention" /></div> },
  { n: "11", name: "Bilt profile", when: "Asking about points, tier or home; or before a hold that's over balance.", carries: "Points, tier, Bilt Cash, home neighborhood; any can read 'Unavailable'.", actions: "None (Refresh lives in Account).", demo: <ProfileCard /> },
  { n: "12", name: "Error", when: "Something failed or changed under us.", carries: "What happened in plain words.", actions: "The next step (Show similar, Try again).", demo: <ErrorLine /> },
];

/* A spec page, not an app screen: each reply shown at phone width (390) beside its rules (Kaya, Dec 12: "this is a
   mobile app"). Local only, like the desk. */
export default function Responses() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto max-w-[1100px] px-6 pb-24">
      <section className="flex flex-col gap-3 pb-10 pt-14">
        <h1 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.035em]">Concierge reply types</h1>
        <p className="max-w-[64ch] text-[16px] text-ink-2">
          Every reply the concierge can send, at phone width. Each turn opens with a short answer in words; a card follows only when there&rsquo;s something to look at or do.
        </p>
      </section>
      {SPECS.map((s) => (
        <article key={s.n} className="grid grid-cols-1 gap-8 border-t border-line py-10 md:grid-cols-[minmax(0,1fr)_430px]">
          <div className="flex flex-col gap-3">
            <span className="text-[13px] text-ink-3">{s.n.padStart(2, "0")}</span>
            <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{s.name}</h2>
            <dl className="flex flex-col gap-2 text-[14px]">
              <div><dt className="text-ink-3">When</dt><dd>{s.when}</dd></div>
              <div><dt className="text-ink-3">Carries</dt><dd>{s.carries}</dd></div>
              <div><dt className="text-ink-3">Actions</dt><dd>{s.actions}</dd></div>
            </dl>
          </div>
          <div className="flex justify-center rounded-[24px] bg-soft py-8">
            <div className="flex w-[358px] flex-col gap-3">{s.demo}</div>
          </div>
        </article>
      ))}
    </div>
  );
}
