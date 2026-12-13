"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import SeatCard from "@/components/SeatCard";
import TopBar from "@/components/TopBar";
import { CATEGORIES, LISTINGS, inPeriod, type Period } from "@/lib/listings";
import { useNow } from "@/lib/useNow";

/* Explore, on a phone: the time periods as a swipeable row of chips, category and neighborhood as two pills
   under them, one column of seats. Rules from the handoff: changing the time clears the neighborhood but keeps
   the category; neighborhoods come from that period's inventory; the count reflects every filter. */
const PERIODS: { key: Period; label: string }[] = [
  { key: "any", label: "Any time" },
  { key: "tonight", label: "Tonight" },
  { key: "tomorrow", label: "Tomorrow" },
  { key: "weekend", label: "This weekend" },
];

export default function Explore() {
  const [period, setPeriod] = useState<Period>("tonight");
  const [category, setCategory] = useState("");
  const [hood, setHood] = useState("");
  const now = useNow();

  const inTime = useMemo(() => (now ? LISTINGS.filter((l) => inPeriod(l, period, now)) : []).sort((a, b) => a.startsIn - b.startsIn), [period, now]);
  const hoods = useMemo(() => [...new Set(inTime.map((l) => l.neighborhood))].sort(), [inTime]);
  const rows = inTime.filter((l) => (!category || l.category === category) && (!hood || l.neighborhood === hood));

  return (
    <>
      <TopBar title="Explore" sub="Last-minute seats in New York." />
      <div className="sticky top-0 z-10 flex flex-col gap-2.5 border-b border-line bg-white/95 pb-3 pt-1 backdrop-blur">
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-5" role="tablist" aria-label="Time">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              role="tab"
              aria-selected={period === p.key}
              onClick={() => {
                setPeriod(p.key);
                setHood("");
              }}
              className={`h-9 shrink-0 rounded-full px-4 text-[14px] ${period === p.key ? "bg-ink font-medium text-white" : "bg-soft text-ink-2"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 px-5">
          <Pill label="Category" value={category} onChange={setCategory} options={[...CATEGORIES]} />
          <Pill label="Area" value={hood} onChange={setHood} options={hoods} />
          <span className="ml-auto text-[12.5px] text-ink-3">{now ? `${rows.length} ${rows.length === 1 ? "seat" : "seats"}` : ""}</span>
        </div>
      </div>

      <div className="flex flex-col gap-7 px-5 pb-8 pt-5">
        {!now ? (
          [0, 1].map((i) => <span key={i} className="aspect-[16/10] animate-pulse rounded-[16px] bg-soft" />)
        ) : rows.length ? (
          rows.map((l) => <SeatCard key={l.id} l={l} now={now} />)
        ) : (
          <div className="flex flex-col items-start gap-3 py-16">
            <p className="text-[17px] font-medium">Nothing open for these filters right now.</p>
            <Link href="/agent" className="flex h-11 items-center rounded-full border border-ink px-5 text-[14.5px]">
              Set a watch for the next release
            </Link>
          </div>
        )}
        <Link href="/concierge" className="flex h-12 items-center justify-center rounded-full bg-soft text-[14.5px] font-medium">
          Ask the seat agent
        </Link>
      </div>
    </>
  );
}

function Pill({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <label className="relative flex min-w-0 items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-9 max-w-[150px] appearance-none truncate rounded-full border bg-white pl-3.5 pr-8 text-[13.5px] ${value ? "border-ink text-ink" : "border-line text-ink-2"}`}
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <svg viewBox="0 0 16 16" className="pointer-events-none absolute right-3 h-3 w-3 text-ink-3" aria-hidden="true">
        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
