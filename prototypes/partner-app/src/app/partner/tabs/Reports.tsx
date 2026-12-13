"use client";

import { Badge, Simulated, Stat } from "@/components/ui";
import { usd, whenLabel } from "@/lib/time";
import { Bars, card, CardTitle, FillChart, GRID, INK, Legend, Meter, MUTED, SectionTitle, SOFT, StackBar, useInsights, type Slot } from "../kit";

type Competitor = { name: string; miles: number; avgPrice: number; fillPct: number; biltPartner: boolean; memberShare: number; simulated: boolean; you: boolean };
type Data = {
  totals: { revenue: number; seats: number; drops: number; seatsPosted: number; seatsSold: number };
  weekly: { label: string; usd: number; seats: number }[];
  tender: Record<string, number>;
  classes: { title: string; fillPct: number; sessions: number; cashPrice: number; openSeatsNights: number }[];
  competitors: Competitor[];
  fill: {
    slot: Slot | null;
    listings: { title: string; startsAt: string; fillPct: number; seatsFilled: number; seatsPosted: number }[];
    latest: { pricePaid: number; isNewCustomer: boolean; createdAt: string; mode: string } | null;
  };
};

const TENDER = [
  { key: "points", label: "Points", color: "#202223" },
  { key: "biltCash", label: "Bilt Cash", color: "#1f7a4d" },
  { key: "card", label: "Card", color: "#ced0d2" },
];

export default function Reports({ studioId }: { studioId: string }) {
  const d = useInsights<Data>(studioId, "reports");
  if (!d) return <p className="t-body text-muted">Loading reports…</p>;
  const tenderTotal = Object.values(d.tender).reduce((a, b) => a + b, 0) || 1;

  return (
    <section className="flex flex-col gap-6">
      <SectionTitle eyebrow="Open Seats" title="Reports" sub="What Open Seats has done for you so far." />

      <div className={`${card} grid grid-cols-2 gap-6 p-7 md:grid-cols-4`}>
        <Stat label="Open Seats revenue, all time" value={usd(Math.round(d.totals.revenue))} />
        <Stat label="Seats filled" value={d.totals.seats} />
        <Stat label="Sell-through" value={d.totals.seatsPosted ? `${Math.round((d.totals.seatsSold / d.totals.seatsPosted) * 100)}%` : "—"} sub={`${d.totals.seatsSold} of ${d.totals.seatsPosted} seats posted`} />
        <Stat label="Drops posted" value={d.totals.drops} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className={`${card} p-7`}>
          <CardTitle sub="What Open Seats earned you each week.">Revenue by week</CardTitle>
          <Bars data={d.weekly.map((w) => ({ label: w.label, value: w.usd }))} format={(n) => (n ? usd(Math.round(n)) : "")} label="Open Seats revenue by week" highlightLast />
        </div>
        <div className={`${card} p-7`}>
          <CardTitle sub="Points, Bilt Cash or card: Bilt pays you the same either way.">How members paid</CardTitle>
          <StackBar parts={TENDER.map((t) => ({ label: t.label, value: d.tender[t.key] ?? 0, color: t.color }))} height={18} />
          <div className="mt-6 flex flex-col gap-4">
            {TENDER.map((t) => (
              <div key={t.key} className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-sm" style={{ background: t.color }} />
                <span className="flex-1 t-body text-ink">{t.label}</span>
                <span className="t-mono text-[16px] text-ink">{usd(Math.round(d.tender[t.key] ?? 0))}</span>
                <span className="w-11 text-right t-small text-muted">{Math.round(((d.tender[t.key] ?? 0) / tenderTotal) * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className={`${card} p-7`}>
          <CardTitle sub="How full each class was. Low bars are the classes to put on Open Seats." right={<Simulated what="Seeded history" />}>Fill rate by class, last 6 weeks</CardTitle>
          <div className="flex flex-col gap-5">
            {d.classes.map((c) => (
              <div key={c.title} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[16px] text-ink">{c.title}</span>
                  <span className="t-mono text-[16px] text-ink">{c.fillPct}%</span>
                </div>
                <Meter pct={c.fillPct} marker={60} color={c.fillPct < 60 ? "#a65b2a" : INK} />
                <span className="t-label text-muted">{c.sessions} classes · {usd(c.cashPrice)} drop-in · {c.openSeatsNights} with Open Seats</span>
              </div>
            ))}
          </div>
          <Legend items={[{ label: "Under 60%: Open Seats steps in", color: "#a65b2a" }, { label: "60% target", color: "#9a9c9e" }]} />
        </div>
        <div className={`${card} p-7`}>
          <CardTitle sub="One weekly class, before you posted seats and since." right={<Simulated what="Seeded history" />}>Before and after Open Seats</CardTitle>
          {d.fill.slot ? <FillChart slot={d.fill.slot} /> : <p className="t-body text-muted">Post seats to see before and after for that class.</p>}
        </div>
      </div>

      <div className={`${card} p-7`}>
        <CardTitle sub="Each time you put empty seats on sale, and how many sold.">Open Seats drops</CardTitle>
        {d.fill.listings.length === 0 ? <p className="t-body text-muted">No drops yet.</p> : (
          <div className="flex flex-col">
            {d.fill.listings.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-hairline py-4 last:border-b-0 md:grid-cols-[1.4fr_1fr_1fr]">
                <div><p className="text-[16px] text-ink">{l.title}</p><p className="t-small text-muted">{whenLabel(l.startsAt)}</p></div>
                <div className="hidden items-center gap-3 md:flex">
                  <div className="flex gap-1">{Array.from({ length: l.seatsPosted }, (_, k) => <span key={k} className={`h-3.5 w-3.5 rounded-full ${k < l.seatsFilled ? "bg-primary" : "border border-[#9a9c9e]"}`} />)}</div>
                  <span className="t-small text-muted">{l.seatsFilled} of {l.seatsPosted} seats</span>
                </div>
                <span className="text-right t-small text-muted">class {l.fillPct}% full</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Competitors list={d.competitors} />
    </section>
  );
}

function Competitors({ list }: { list: Competitor[] }) {
  const maxP = Math.max(...list.map((c) => c.avgPrice), 1) * 1.15, minP = Math.min(...list.map((c) => c.avgPrice)) * 0.8;
  const W = 520, H = 260, pad = 40;
  const x = (p: number) => pad + ((p - minP) / (maxP - minP || 1)) * (W - pad - 16);
  const y = (f: number) => H - pad - (f / 100) * (H - pad - 16);
  const maxShare = Math.max(...list.map((c) => c.memberShare), 1);

  return (
    <div className={`${card} p-7`}>
      <CardTitle ask="How do I compare to studios nearby? Is my pricing competitive with ClassPass?" right={<Simulated what="Nearby studios partly simulated" />} sub="How full studios near you are, and what they charge.">Competitor analysis</CardTitle>
      <p className="-mt-2 mb-6 t-body text-muted">Studios within a mile. You&apos;re the dark dot.</p>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Competitors: fill rate against price">
          {[0, 50, 100].map((g) => (
            <g key={g}><line x1={pad} x2={W - 8} y1={y(g)} y2={y(g)} stroke={GRID} /><text x={4} y={y(g) + 4} fontSize={11} fill={MUTED}>{g}%</text></g>
          ))}
          <text x={W - 8} y={H - 8} fontSize={11} textAnchor="end" fill={MUTED}>Drop-in price →</text>
          {list.map((c) => (
            <g key={c.name}>
              <circle cx={x(c.avgPrice)} cy={y(c.fillPct)} r={c.you ? 9 : 7} fill={c.you ? INK : c.biltPartner ? "#1f7a4d" : SOFT} stroke="#fff" strokeWidth={2} />
              <text x={x(c.avgPrice)} y={y(c.fillPct) - 13} fontSize={11} textAnchor="middle" fill={c.you ? INK : MUTED}>{c.you ? "You" : c.name.split(" ")[0]}</text>
            </g>
          ))}
        </svg>
        <div className="flex flex-col">
          <div className="grid grid-cols-[1.5fr_0.6fr_0.6fr_1fr] gap-3 border-b border-hairline pb-2 t-label text-muted">
            <span>Studio</span><span className="text-right">Price</span><span className="text-right">Fill</span><span>Bilt member share</span>
          </div>
          {list.map((c) => (
            <div key={c.name} className={`grid grid-cols-[1.5fr_0.6fr_0.6fr_1fr] items-center gap-3 border-b border-hairline py-3 last:border-b-0 ${c.you ? "font-[460]" : ""}`}>
              <span className="min-w-0">
                <span className="block truncate text-[15px] text-ink">{c.name}</span>
                <span className="flex items-center gap-1.5 t-label text-muted">{c.you ? "You" : `${c.miles} mi`}{c.biltPartner && !c.you && <Badge>Bilt partner</Badge>}</span>
              </span>
              <span className="text-right t-mono text-[15px] text-ink">{usd(Math.round(c.avgPrice))}</span>
              <span className="text-right t-mono text-[15px] text-ink">{c.fillPct}%</span>
              <span className="flex items-center gap-2">
                <span className="h-2 flex-1 rounded-full bg-secondary"><span className="block h-2 rounded-full" style={{ width: `${(c.memberShare / maxShare) * 100}%`, background: c.you ? INK : SOFT }} /></span>
                <span className="w-9 text-right t-small text-muted">{c.memberShare}%</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <Legend items={[{ label: "You", color: INK }, { label: "Bilt partner", color: "#1f7a4d" }, { label: "Not on Bilt", color: SOFT }]} />
    </div>
  );
}
