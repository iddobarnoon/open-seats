"use client";

import { useState } from "react";
import { Simulated } from "@/components/ui";
import { usd } from "@/lib/time";
import { Bars, card, CardTitle, INK, Legend, SectionTitle, SOFT, StackBar, useInsights } from "../kit";

const BLUE = "#2f6aa3", LIGHT = "#6fa8d8";
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

type Competitor = { name: string; miles: number; avgPrice: number; fillPct: number; biltPartner: boolean; memberShare: number; simulated: boolean; you: boolean };
type BeforeAfter = {
  title: string; when: string; capacity: number; withPct: number | null; withoutPct: number | null; soldTotal: number;
  weeks: { label: string; own: number; sold: number; capacity: number; fillPct: number; posted: boolean }[];
};
type Data = {
  includesDemoSales: boolean;
  totals: { revenue: number; seats: number; drops: number; seatsPosted: number; seatsSold: number };
  weekly: { label: string; usd: number; seats: number }[];
  tender: Record<string, number>;
  classes: { key: string; title: string; when: string; fillPct: number | null; sessions: number; cashPrice: number; onOpenSeats: boolean; openSeatsNights: number; firstDate: string | null }[];
  competitors: Competitor[];
  beforeAfter: BeforeAfter | null;
  fill: {
    listings: { title: string; startsAt: string; fillPct: number; seatsFilled: number; seatsPosted: number }[];
    latest: { pricePaid: number; isNewCustomer: boolean; createdAt: string; mode: string } | null;
  };
};

const TENDER = [
  { key: "points", label: "Points", color: "#202223" },
  { key: "biltCash", label: "Bilt Cash", color: "#2f6aa3" },
  { key: "card", label: "Card", color: "#ced0d2" },
];

export default function Reports({ studioId }: { studioId: string }) {
  const d = useInsights<Data>(studioId, "reports");
  if (!d) return <p className="t-body text-muted">Loading reports…</p>;
  const tenderTotal = Object.values(d.tender).reduce((a, b) => a + b, 0) || 1;

  return (
    <section className="flex flex-col gap-6">
      <SectionTitle eyebrow="Open Seats" title="Reports" sub={d.includesDemoSales ? "Includes simulated sales for the demo." : "What Open Seats has done for you so far."} />

      {/* One hero: revenue large on a tinted panel, and the seats as squares beside it (2026-12-13 review: the three
          stats "lack visual hierarchy"). */}
      <div className="grid gap-4 md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col justify-between gap-6 rounded-[24px] bg-blue-100 p-6">
          <span className="t-small font-medium text-blue-700">Open Seats revenue, all time</span>
          <span className="text-[56px] font-normal leading-none tracking-[-0.03em] tabular-nums text-ink">{usd(Math.round(d.totals.revenue))}</span>
        </div>
        <div className={`${card} flex flex-col justify-between gap-4 p-6`}>
          <span className="flex items-baseline justify-between gap-3">
            <span className="t-small text-muted">Empty seats sold</span>
            <span className="t-small tabular-nums text-muted">{d.totals.drops} drops</span>
          </span>
          <span className="flex items-baseline gap-2"><span className="t-metric text-ink">{d.totals.seatsSold}</span><span className="t-body text-muted">of {d.totals.seatsPosted}</span></span>
          <div className="flex flex-wrap gap-1.5" role="img" aria-label={`${d.totals.seatsSold} of ${d.totals.seatsPosted} seats sold`}>
            {Array.from({ length: d.totals.seatsPosted }, (_, i) => <span key={i} className={`h-4 w-4 rounded-[4px] ${i < d.totals.seatsSold ? "bg-blue-700" : "border-[1.5px] border-blue-300"}`} />)}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className={`${card} p-6`}>
          <CardTitle sub="Open Seats sales in each of the last 6 weeks, labeled by the week's first day.">Revenue by week</CardTitle>
          <Bars data={d.weekly.map((w) => ({ label: w.label, value: w.usd }))} format={(n) => (n ? usd(Math.round(n)) : "")} label="Open Seats revenue by week" highlightLast />
        </div>
        <div className={`${card} p-6`}>
          <CardTitle sub="Points, Bilt Cash or card: Bilt pays you the same either way.">How members paid</CardTitle>
          <StackBar parts={TENDER.map((t) => ({ label: t.label, value: d.tender[t.key] ?? 0, color: t.color }))} height={18} format={(n) => usd(Math.round(n))} />
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 t-small">
            {TENDER.map((t) => (
              <span key={t.key} className="flex items-center gap-1.5 text-ink">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: t.color }} />{t.label}
                <span className="tabular-nums text-muted">{Math.round(((d.tender[t.key] ?? 0) / tenderTotal) * 100)}%</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <ClassFill classes={d.classes} />
        <div className={`${card} p-6`}>
          <CardTitle sub="One weekly class, week by week, with and without seats posted." right={<Simulated what="Seeded history" />}>Before and after Open Seats</CardTitle>
          {d.beforeAfter ? <BeforeAfterChart b={d.beforeAfter} /> : <p className="t-body text-muted">Post seats for a class to compare its weeks with and without Open Seats.</p>}
        </div>
      </div>

    </section>
  );
}

/** A small dark tooltip, placed by the caller. */
function Tip({ children, style }: { children: React.ReactNode; style: React.CSSProperties }) {
  return (
    <div role="tooltip" style={style}
      className="pointer-events-none absolute z-20 w-max max-w-[240px] -translate-x-1/2 -translate-y-full rounded-xl bg-[#0c2235] px-3 py-2 t-label text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
      {children}
    </div>
  );
}

/** Every weekly class as one thin bar, emptiest first. Details on hover; the six emptiest show until expanded. */
function ClassFill({ classes }: { classes: Data["classes"] }) {
  const [all, setAll] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const sorted = [...classes].sort((a, b) => (a.fillPct ?? 101) - (b.fillPct ?? 101));
  const shown = all ? sorted : sorted.slice(0, 6);
  const status = (c: Data["classes"][number]) =>
    c.fillPct == null ? (c.firstDate ? `New, starts ${shortDate(c.firstDate)}` : "New")
      : c.openSeatsNights ? `Seats posted ${c.openSeatsNights} of the last ${c.sessions} weeks`
      : c.onOpenSeats ? "On Open Seats, no seats posted yet" : "Not on Open Seats";
  return (
    <div className={`${card} flex flex-col p-6`}>
      <CardTitle sub="Seats booked over each class's last 6 dates, emptiest first." right={<Simulated what="Seeded history" />}>How full each class runs</CardTitle>
      <div className="flex flex-1 flex-col justify-between gap-0.5" onMouseLeave={() => setHot(null)}>
        {shown.map((c) => (
          <div key={c.key} onMouseEnter={() => setHot(c.key)} className={`relative grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_40px] items-center gap-3 rounded-lg px-2 py-1.5 ${hot === c.key ? "bg-[#f3f4f5]" : ""}`}>
            <span className="truncate t-small text-ink">{c.title} <span className="text-muted">{c.when}</span></span>
            <span className="relative h-2 rounded-full bg-secondary">
              {c.fillPct != null && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${c.fillPct}%`, background: c.fillPct < 50 ? LIGHT : INK }} />}
              {c.onOpenSeats && <span aria-label="On Open Seats" className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-surface bg-[#99d5ff]" />}
            </span>
            <span className="text-right t-small tabular-nums text-ink">{c.fillPct == null ? "—" : `${c.fillPct}%`}</span>
            {hot === c.key && (
              <Tip style={{ left: "50%", top: 0 }}>
                <span className="block font-medium">{c.title} · {c.when}</span>
                <span className="block text-white/75">{c.fillPct == null ? "" : `${c.fillPct}% full · `}{status(c)}</span>
              </Tip>
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <Legend items={[{ label: "Under half full", color: LIGHT }, { label: "Half full or more", color: INK }, { label: "On Open Seats", color: "#99d5ff" }]} />
        {classes.length > 6 && <button onClick={() => setAll(!all)} className="mt-4 t-small text-ink underline underline-offset-4">{all ? "Show less" : `Show all ${classes.length}`}</button>}
      </div>
    </div>
  );
}

/** One weekly class, each week a bar: the studio's own bookings, Open Seats seats stacked on top. Hover a week. */
function BeforeAfterChart({ b }: { b: BeforeAfter }) {
  const [hot, setHot] = useState<number | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <p className="t-body text-ink">
        <span className="font-medium">{b.title}, {b.when}.</span>{" "}
        {b.withPct != null && b.withoutPct != null
          ? <>With seats posted: <span className="font-medium">{b.withPct}%</span> full. Without: <span className="font-medium">{b.withoutPct}%</span>.</>
          : null}
      </p>
      <div role="img" aria-label={`${b.title} seats booked by week`} className="relative flex h-[160px] items-end gap-2" onMouseLeave={() => setHot(null)}>
        {[100, 50].map((g) => <span key={g} aria-hidden className="absolute inset-x-0 border-t border-dashed border-hairline" style={{ top: `${100 - g}%` }} />)}
        {b.weeks.map((w, i) => (
          <div key={i} onMouseEnter={() => setHot(i)} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            <div className="flex w-full max-w-[40px] flex-col overflow-hidden rounded-t-[8px] transition-opacity" style={{ height: `${Math.max(1, w.fillPct)}%`, opacity: hot == null || hot === i ? 1 : 0.45 }}>
              {w.sold > 0 && <div style={{ flex: w.sold, background: BLUE }} />}
              <div style={{ flex: Math.max(w.own, 0.001), background: SOFT }} />
            </div>
            {hot === i && (
              <Tip style={{ left: "50%", top: `${100 - w.fillPct}%` }}>
                <span className="block font-medium">{w.label} · {w.fillPct}% full</span>
                <span className="block text-white/75">{w.own} your own · {w.posted ? `${w.sold} from Open Seats` : "no seats posted"}</span>
              </Tip>
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-2">{b.weeks.map((w, i) => <span key={i} className="min-w-0 flex-1 truncate text-center t-label text-muted">{w.label}</span>)}</div>
      <Legend items={[{ label: "Your own bookings", color: SOFT }, { label: "Sold on Open Seats", color: BLUE }]} />
    </div>
  );
}
