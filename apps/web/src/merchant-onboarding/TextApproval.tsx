import avatarsMayaR from "../../../../prototypes/merchant-onboarding/public/avatars/maya-r.jpg"
import avatarsJordan from "../../../../prototypes/merchant-onboarding/public/avatars/jordan.jpg"
import avatarsPriya from "../../../../prototypes/merchant-onboarding/public/avatars/priya.jpg"
import biltConcierge from "../../../../prototypes/merchant-onboarding/public/bilt-concierge.png"

import { useState } from "react";

type Choice = "release" | "edit" | "skip";

const CHOICES: { id: Choice; label: string }[] = [
  { id: "release", label: "Release 4 at $25" },
  { id: "edit", label: "Edit" },
  { id: "skip", label: "Skip" },
];

// Tonight's session, as the merchant would see it after approving.
const CAPACITY = 16;
const REGULARS = 11;
const GUESTS = [
  { name: "Maya R.", photo: avatarsMayaR, note: "Lives 0.3 mi away", visit: "First visit", first: true },
  { name: "Jordan T.", photo: avatarsJordan, note: "Lives 0.6 mi away", visit: "First visit", first: true },
  { name: "Priya S.", photo: avatarsPriya, note: "Came through Open Seats in October", visit: "3rd visit", first: false },
];

/**
 * A Bilt Concierge thread: the merchant approves a release with one tap,
 * then can open tonight's roster to see who is coming and who is new.
 */
export default function TextApproval() {
  const [choice, setChoice] = useState<Choice>("release");
  const [rosterOpen, setRosterOpen] = useState(false);
  const replyLabel = CHOICES.find((c) => c.id === choice)?.label;

  return (
    <div className="mx-auto w-full max-w-[400px] rounded-[32px] border border-line bg-white px-6 pb-7 pt-6 shadow-[0_12px_32px_rgba(0,0,0,0.08)]">
      <div className="mb-5 flex items-center gap-3 border-b border-line pb-4">
        <img src={biltConcierge} alt="Bilt" className="h-9 w-9 rounded-full" />
        <div>
          <p className="text-sm font-medium">Bilt Concierge</p>
          <p className="text-xs text-label">Today 3:12 PM</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 text-[14px] leading-5">
        <p className="max-w-[85%] self-start rounded-2xl rounded-bl-md bg-surface-2 px-4 py-2.5">
          Tonight&apos;s 7:30 Power Flow has 5 open seats. 41 members within a mile were free last
          Tuesday. Release 4 at $25 (your 70% floor)?
        </p>

        {/* Quick replies: one tap instead of typing YES */}
        <div className="flex flex-wrap gap-1.5 self-start" role="group" aria-label="Reply">
          {CHOICES.map((c) => {
            const active = c.id === choice;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setChoice(c.id);
                  setRosterOpen(false);
                }}
                className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                  active
                    ? c.id === "release"
                      ? "border-blue bg-blue text-ink"
                      : "border-ink bg-ink text-white"
                    : "border-line bg-white text-ink-soft hover:border-ink/30 hover:text-ink"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <p key={`reply-${choice}`} className="fade-enter self-end rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-white">
          {replyLabel}
        </p>

        {choice === "release" && (
          <div key="done" className="fade-enter max-w-[85%] self-start rounded-2xl rounded-bl-md bg-surface-2 px-4 py-2.5">
            Done. Live until 6:30.
            <span className="mt-1 block text-ink-soft">7:04 PM · 3 held, 1 left. Two are first-timers.</span>
            <button
              type="button"
              onClick={() => setRosterOpen((o) => !o)}
              aria-expanded={rosterOpen}
              className="mt-2.5 flex w-full items-center justify-between rounded-xl bg-white px-3 py-2 text-left text-[13px] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-[#fafafa]"
            >
              <span>{rosterOpen ? "Hide tonight's roster" : "See who's coming tonight"}</span>
              <span aria-hidden className={`transition-transform ${rosterOpen ? "rotate-90" : ""}`}>
                →
              </span>
            </button>
          </div>
        )}

        {choice === "release" && rosterOpen && <Roster />}

        {choice === "edit" && (
          <div key="edit" className="fade-enter max-w-[85%] self-start rounded-2xl rounded-bl-md bg-surface-2 px-4 py-2.5">
            Sure. Change the seats, price, or cutoff for tonight.
            <span className="mt-2.5 block rounded-xl bg-white px-3 py-2 text-[13px] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
              Edit release in Neighborhood OS →
            </span>
          </div>
        )}

        {choice === "skip" && (
          <p key="skip" className="fade-enter max-w-[85%] self-start rounded-2xl rounded-bl-md bg-surface-2 px-4 py-2.5">
            Skipped. Tonight stays at full price. I&apos;ll check in before Thursday&apos;s class.
          </p>
        )}
      </div>
    </div>
  );
}

/** Rich card for tonight's session: who booked, who's new, and what's still open. */
function Roster() {
  const guests = GUESTS.length;
  const open = CAPACITY - REGULARS - guests;
  return (
    <div className="fade-enter w-full self-start overflow-hidden rounded-2xl border border-line bg-white text-[13px]">
      <div className="border-b border-line px-5 py-4">
        <p className="font-medium">Power Flow · Tonight 7:30 PM</p>
        <p className="mt-0.5 text-xs text-label">
          {REGULARS + guests} of {CAPACITY} spots booked
        </p>
        {/* One segment per spot: regulars, Open Seats guests, still open */}
        <div className="mt-3 flex gap-[3px]" aria-hidden>
          {Array.from({ length: CAPACITY }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full ${
                i < REGULARS ? "bg-ink" : i < REGULARS + guests ? "bg-blue" : "bg-[#ebebeb]"
              }`}
            />
          ))}
        </div>
        <p className="mt-2.5 flex flex-wrap gap-x-3 text-[11px] text-ink-soft">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-ink" /> {REGULARS} regulars
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-blue" /> {guests} via Open Seats
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#ebebeb]" /> {open} open
          </span>
        </p>
      </div>
      <ul className="divide-y divide-line">
        {GUESTS.map((g) => (
          <li key={g.name} className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <img src={g.photo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
              <div>
                <p className="font-medium">{g.name}</p>
                <p className="text-[11px] text-label">{g.note}</p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                g.first ? "bg-accent-soft text-[#1f7a4a]" : "bg-surface-2 text-ink-soft"
              }`}
            >
              {g.visit}
            </span>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-5 py-3.5 text-[12px] font-medium">Open full schedule in Neighborhood OS →</p>
    </div>
  );
}
