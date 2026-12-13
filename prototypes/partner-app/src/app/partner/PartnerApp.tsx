"use client";

import { PillSelect } from "@/components/select";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, buttonClass, Simulated } from "@/components/ui";
import { IconBell, IconBolt, IconChart, IconChevron, IconHome, IconMessage, IconTag, IconUsers } from "@/components/icons";
import { MemberFrame, Rail, type RailItem } from "@/app/member/shared";
import { usd } from "@/lib/time";
import { card, DATA_CHANGED, DailyBars, DateRangeChip, Delta, MetricWidget, RevenueHero, StackBar, useInsights, type OccupancyDay } from "./kit";
import { NextWeekSchedule, type ScheduleSuggestion } from "./tabs/Demand";
import Reports from "./tabs/Reports";
import Marketing from "./tabs/Marketing";
import Concierge, { ConciergeDrawer } from "./tabs/Concierge";
import { AskConcierge, ConciergeProvider } from "./concierge-context";
import OpenSeats from "./tabs/OpenSeats";
import { ScheduleCard } from "./schedule-editor";
import NeighborhoodOsUpsell from "./tabs/NeighborhoodOsUpsell";
import Guests from "./tabs/Guests";

type Studio = { id: string; name: string; category: string; neighborhood: string; isBiltPartner: boolean; hasNeighborhoodOs: boolean };
type Rec = {
  id: string; type: "fill" | "create" | "shift"; reasoning: string; topReason: string; smsText: string;
  estimatedImpactUsd: number; status: string; payload: Record<string, number | string>; phrasedBy: string; decidedVia: string | null;
};
type Sms = { id: string; direction: "in" | "out"; body: string; createdAt: string };
type NextClass = {
  id: string; title: string; startsAt: string; booked: number; capacity: number; forecastPct: number; reason: string;
  listing: { seats: number; seatsPosted: number; pointsPrice: number } | null; recId: string | null;
};
type Overview = {
  revenue30: number; revenuePrev30: number; seats30: number; newCustomers30: number; cumulative: number[];
  days: number; drops30: number; posted30: number; sold30: number; daily: number[]; occupancy: OccupancyDay[];
  prev: { seats: number; drops: number; posted: number; sold: number };
  projection: { pace: number; postedUnsold: number; pendingUsd: number; total: number }; next3: NextClass[];
};
type Home = {
  studio: Studio & { bookingTool: string; minPointsPrice: number; maxDiscountSeatsPerClass: number };
  expiringBiltCashUsd: number; recommendations: Rec[]; sms: Sms[]; claudeEnabled: boolean; overview: Overview | null;
};
const OS = "Open Seats", NOS = "Neighborhood OS";
// The demo stories, one seeded studio each. A merchant never picks their tier, so these sit in one quiet
// "Demo" dropdown at the top right instead of tabs (2026-12-13 review).
const STORIES = [
  { id: "studio_kitchen", label: "New to Open Seats" },
  { id: "studio_kiln", label: "Open Seats + Neighborhood OS" },
];
import type { Tab, PartnerProps } from "../../integration/client.d.ts";
export type { Tab };
const NOS_TABS: Tab[] = ["crm", "marketing", "demand", "guests"];

const PATH: Record<Tab, string> = { home: "/partner", reports: "/partner/reports", crm: "/partner/crm", marketing: "/partner/marketing", "open-seats": "/partner/open-seats", concierge: "/partner/concierge", demand: "/partner/demand", guests: "/partner/guests" };

export default function PartnerApp({ studioId, tab, focus }: PartnerProps) {
  const router = useRouter();
  const [studios, setStudios] = useState<Studio[]>([]);
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = studios.find((s) => s.id === studioId);
  const isPartner = !current || current.isBiltPartner;
  // Bilt partner = Open Seats + Neighborhood OS. Open Seats partner = seats only.
  const hasNos = !current || current.hasNeighborhoodOs;

  useEffect(() => {
    fetch("/api/partner/studios").then((r) => r.json()).then((d) => {
      if (!d.studios?.some((s: Studio) => s.id === studioId)) setError("Could not load this studio");
      setStudios(d.studios ?? []);
    }).catch(() => setError("Could not load this studio"));
  }, [studioId]);

  const [days, setDays] = useState<Days>(30);
  useEffect(() => {
    if (tab !== "home" || !current?.isBiltPartner) return;
    let controller: AbortController | undefined;
    const load = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const r = await fetch(`/api/partner/${studioId}?days=${days}`, { signal });
        if (!r.ok) throw new Error("Studio unavailable");
        const data = await r.json();
        if (!signal.aborted) { setError(null); setHome(data); }
      } catch {
        if (!signal.aborted) setError("Could not load this studio");
      }
    };
    void load();
    window.addEventListener(DATA_CHANGED, load);
    return () => { controller?.abort(); window.removeEventListener(DATA_CHANGED, load); };
  }, [studioId, days, tab, current?.isBiltPartner]);

  const q = `?studio=${studioId}`;
  const items: RailItem[] = [
    { href: `${PATH.home}${q}`, label: "Home", Icon: IconHome, match: (p) => p === "/partner", group: OS },
    { href: `${PATH["open-seats"]}${q}`, label: "Open seats", Icon: IconTag, match: (p) => p.startsWith("/partner/open-seats"), group: OS },
    { href: `${PATH.reports}${q}`, label: "Reports", Icon: IconChart, match: (p) => p.startsWith("/partner/reports"), group: OS },
    // Neighborhood OS: the CRM is its home; Marketing holds campaigns, automations and demand insights.
    // The older /partner/guests and /partner/demand links still land on these two pages.
    { href: `${PATH.crm}${q}`, label: "Guests", Icon: IconUsers, match: (p) => p.startsWith("/partner/crm") || p.startsWith("/partner/guests"), group: NOS, locked: !hasNos },
    { href: `${PATH.marketing}${q}`, label: "Marketing", Icon: IconBolt, match: (p) => p.startsWith("/partner/marketing") || p.startsWith("/partner/demand"), group: NOS, locked: !hasNos },
    { href: `${PATH.concierge}${q}`, label: "Concierge", Icon: IconBell, match: (p) => p.startsWith("/partner/concierge") },
  ];
  const initials = (current?.name ?? "OS").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  const picker = (
    <PillSelect label="Demo view" value={studioId} onChange={(v) => router.push(`${PATH[tab]}?studio=${v}`)} className="max-w-[300px]" menuWidth={280}
      renderValue={(option) => option?.label ?? current?.name}
      options={[
        ...STORIES.map((st) => ({ value: st.id, label: `Demo: ${st.label}`, group: "Demo stories" })),
        ...studios.filter((s) => s.id !== "studio_inkpress" && !STORIES.some((st) => st.id === s.id)).map((s) => ({ value: s.id, label: s.name, group: "Other studios" })),
      ]} />
  );

  return (
    <ConciergeProvider key={studioId} studioId={studioId} inline={tab === "concierge"}>
    <MemberFrame rail={<Rail items={items} avatar={initials} avatarTitle={current?.name ?? "Studio"} expandable />}>
      <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-8 pb-24 pt-6">
        <header className="-mb-4 flex flex-wrap items-center justify-end gap-3">
          {current && !current.isBiltPartner && <Badge>Not on Open Seats yet</Badge>}
          {picker}
        </header>
        {error ? <p role="alert" className="t-body text-warning">{error}</p> : !current ? <p className="t-body text-muted">Loading…</p> : !isPartner ? (
          <AcquisitionPreview studioId={studioId} />
        ) : tab === "home" ? (
          !home?.overview ? <p className="t-body text-muted">Running the forecast…</p>
            : <HomeTab studioId={studioId} home={home} overview={home.overview} q={q} hasNos={hasNos} days={days} setDays={setDays} />
        ) : tab === "reports" ? <Reports studioId={studioId} />
          : NOS_TABS.includes(tab) && !hasNos ? <NeighborhoodOsUpsell key={studioId} studioId={studioId} focus={tab === "demand" || tab === "guests" || tab === "marketing" ? tab : "crm"} />
          : tab === "crm" || tab === "guests" ? <Guests key={studioId} studioId={studioId} />
          : tab === "marketing" || tab === "demand" ? <Marketing key={`${studioId}:${focus ?? ""}`} studioId={studioId} q={q} initialView="demand" {...(focus ? { focus } : {})} />
          : tab === "open-seats" ? <OpenSeats key={studioId} studioId={studioId} />
          : <Concierge studioName={current?.name ?? "your studio"} hasNos={hasNos} />}
        <footer className="mt-4 flex flex-wrap items-center gap-2 border-t border-hairline pt-6">
          <Simulated what="Simulated studio data" />
          <span className="t-label text-subtle">Demo studios, nearby demand and campaign delivery are simulated.</span>
        </footer>
      </main>
    </MemberFrame>
    {tab !== "concierge" && <ConciergeDrawer studioName={current?.name ?? "your studio"} hasNos={hasNos} fullHref={`${PATH.concierge}${q}`} />}
    </ConciergeProvider>
  );
}

// ---------------- Home ----------------

type Days = number;

function HomeTab({ studioId, home, overview: o, q, hasNos, days, setDays }: {
  studioId: string; home: Home; overview: Overview; q: string; hasNos: boolean; days: Days; setDays: (d: Days) => void;
}) {
  const sellThrough = o.posted30 ? Math.round((o.sold30 / o.posted30) * 100) : 0;
  const prevSellThrough = o.prev.posted ? Math.round((o.prev.sold / o.prev.posted) * 100) : 0;
  const vsLabel = `vs the ${o.days} days before`;
  const parts = [
    // Plain names (2026-12-13 review asked what "current pace" and "waiting on you" meant). Empty parts are hidden.
    { label: "If sales match the last 30 days", value: o.projection.pace, color: "#0c2235", detail: "New seats you'd post and sell at last month's rate" },
    { label: "Seats on sale now", value: o.projection.postedUnsold, color: "#2f6aa3", detail: "Already listed, at the half that usually sells" },
    { label: "Seat drops waiting for your yes", value: o.projection.pendingUsd, color: "#99d5ff", detail: "Approve them on Open Seats to post them" },
  ].filter((x) => Math.round(x.value) > 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Hero: the studio, its actions, then one full-width revenue card with a chart you can scrub. */}
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-4">
          <h1 className="t-h1 text-ink">{home.studio.name}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/partner/open-seats${q}`} className={buttonClass("primary", "lg")}><IconTag size={16} />Post seats</Link>
            <AskConcierge prompt="What needs me before my next classes?" label="Ask the concierge" size="lg" />
            <DateRangeChip days={days} onChange={setDays} />
          </div>
        </div>
        <RevenueHero daily={o.daily} total={o.revenue30} seats={o.seats30} endDate={new Date()}
          delta={<Delta now={o.revenue30} prev={o.revenuePrev30} label={vsLabel} />} />
      </section>

      {/* Suggestions: classes to add, move or pause next week */}
      {hasNos ? <ScheduleIdeas studioId={studioId} q={q} /> : <><ScheduleIdeasLocked studioId={studioId} q={q} /><ScheduleCard studioId={studioId} /></>}

      {/* Overview chart + four metrics */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${card} flex flex-col gap-6 p-6`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col">
              <span className="flex h-6 items-center t-small text-muted">Revenue by day</span>
              <span className="mt-2 flex items-baseline gap-2"><span className="t-metric text-ink">{o.daily.filter((v) => v > 0).length}</span><span className="t-small text-muted">of {o.days} days had sales</span></span>
            </div>
            <Link href={`/partner/reports${q}`} className="inline-flex h-6 items-center gap-0.5 t-small text-ink underline-offset-4 hover:underline">Reports<IconChevron dir="right" size={14} /></Link>
          </div>
          <DailyBars values={o.daily} endDate={new Date()} format={(n) => usd(Math.round(n))} label={`Open Seats revenue by day, last ${o.days} days`} />
        </div>
        {/* Two cards, each explained in plain words (2026-12-13 review: "what drop and posted mean is not clear"). */}
        <div className="flex flex-col gap-4">
          <SeatsCard posted={o.posted30} sold={o.sold30} classes={o.drops30} days={o.days} delta={<Delta now={sellThrough} prev={prevSellThrough} label={vsLabel} />} />
          <div className={`${card} flex flex-col gap-4 p-6`}>
            <div className="flex flex-col">
              <span className="flex h-6 items-center t-small text-muted">Coming in the next 30 days</span>
              <span className="mt-2 t-metric text-ink">{usd(Math.round(o.projection.total))}</span>
            </div>
            <StackBar parts={parts} height={10} format={(n) => usd(Math.round(n))} />
            <ul className="flex flex-col gap-1.5">
              {parts.map((x) => (
                <li key={x.label} className="flex items-center gap-2 t-small">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: x.color }} />
                  <span className="min-w-0 flex-1 text-ink">{x.label}</span>
                  <span className="tabular-nums text-ink">{usd(Math.round(x.value))}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

    </div>
  );
}

/**
 * The empty seats the studio put on Open Seats, one square per seat: filled = sold, outlined = didn't sell.
 */
function SeatsCard({ posted, sold, classes, days, delta }: { posted: number; sold: number; classes: number; days: number; delta: ReactNode }) {
  const pct = posted ? Math.round((sold / posted) * 100) : 0;
  return (
    <div className={`${card} flex flex-col gap-4 p-6`}>
      <div className="flex flex-col">
        <span className="flex h-6 items-center t-small text-muted">Empty seats you sold</span>
        <span className="mt-2 flex items-baseline gap-2">
          <span className="t-metric text-ink">{sold}</span>
          <span className="t-body text-muted">of {posted} · {pct}%</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="img" aria-label={`${sold} of ${posted} seats sold`}>
        {Array.from({ length: posted }, (_, i) => (
          <span key={i} className={`h-4 w-4 rounded-[4px] ${i < sold ? "bg-blue-700" : "border-[1.5px] border-blue-300 bg-blue-50"}`} />
        ))}
      </div>
      <span className="flex gap-4 t-label text-muted" title={`From ${classes} ${classes === 1 ? "class" : "classes"}, last ${days} days`}>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-blue-700" />Sold</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border-[1.5px] border-blue-300 bg-blue-50" />Didn&apos;t sell</span>
      </span>
      {delta}
    </div>
  );
}

// ---------------- Next week's schedule, on Home ----------------

/** Every schedule idea for next week, full width under the hero, with the demand behind them one click away. */
function ScheduleIdeas({ studioId, q }: { studioId: string; q: string }) {
  const d = useInsights<{ suggestions: ScheduleSuggestion[] }>(studioId, "demand");
  if (!d) return <div className={`${card} h-[320px]`} aria-busy />;
  return (
    <NextWeekSchedule studioId={studioId} items={d.suggestions} more={
      <Link href={`/partner/demand${q}`} className="mt-4 inline-flex items-center gap-1 self-start t-small text-ink">
        See demand<IconChevron dir="right" size={14} />
      </Link>
    } />
  );
}

/** For Open Seats partners: the count and the dollars, with the ideas themselves held back for Bilt partners. */
function ScheduleIdeasLocked({ studioId, q }: { studioId: string; q: string }) {
  const d = useInsights<{ scheduleIdeas?: { count: number; weeklyUsd: number } }>(studioId, "nos-teaser");
  const ideas = d?.scheduleIdeas;
  if (ideas && ideas.count === 0) return null;
  return (
    <Link href={`/partner/demand${q}`} className={`lift ${card} flex flex-wrap items-center gap-x-8 gap-y-3 p-6`}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2 t-h3 text-ink">Suggestions<Badge>With Neighborhood OS</Badge></span>
        <span className="t-small text-muted">{ideas ? `${ideas.count} class idea${ideas.count === 1 ? "" : "s"} from what nearby members book and ask for` : "Class ideas from what nearby members book and ask for"}</span>
      </div>
      <span className="flex flex-col items-end">
        <span className="t-metric text-ink">{ideas ? `+${usd(ideas.weeklyUsd)}` : "—"}</span>
        <span className="t-label text-muted">a week if you add them all</span>
      </span>
      <span className="inline-flex items-center gap-1 t-small text-ink">See what they are<IconChevron dir="right" size={14} /></span>
    </Link>
  );
}


// ---------------- Non-partner preview ----------------

type Preview = {
  studio: { name: string; category: string; neighborhood: string; bookingTool: string };
  aggregate: { quarter: string; memberCount: number; visitCount: number; spendUsd: number } | null;
  expiringBiltCashUsd: number; openSeatsNext2Weeks: number; potentialUsd: number; samplePointsPrice: number; samplePriceUsd: number;
};

function usePreview(studioId: string) {
  const [d, setD] = useState<Preview | null>(null);
  useEffect(() => { fetch(`/api/partner/${studioId}/preview`).then((r) => r.json()).then(setD); }, [studioId]);
  return d;
}

function AcquisitionPreview({ studioId }: { studioId: string }) {
  const d = usePreview(studioId);
  const [joined, setJoined] = useState(false);
  if (!d) return <p className="t-body text-muted">Loading…</p>;
  const members = d.aggregate?.memberCount;
  return (
    <>
      <section className="grid items-end gap-8 lg:grid-cols-[1fr_400px]">
        <div className="flex flex-col gap-6">
          <div>
            <p className="t-lead">{members ? `${members} Bilt members came to you this quarter` : "Bilt members book studios like yours"}</p>
            <h1 className="mt-1 t-display text-ink">{d.studio.name}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {joined ? <p className="t-body text-ink">Bilt will text you to set it up.</p> : (
              <><Button size="lg" onClick={() => setJoined(true)}>Join Open Seats</Button><AskConcierge label="What would I earn?" prompt={`What would Open Seats earn ${d.studio.name}, and how does it work with ${d.studio.bookingTool}?`} /><span className="t-small text-muted">Works with {d.studio.bookingTool}</span></>
            )}
          </div>
        </div>
        <div className="relative pt-4">
          <div className={`mo-slide-up relative ${card} flex flex-col gap-4 p-6`}>
            <span className="t-small text-muted">Empty seats, next 2 weeks</span>
            <span className="t-metric-xl text-ink">{d.openSeatsNext2Weeks}</span>
            <span className="self-start"><Badge tone="positive">About {usd(d.potentialUsd)} if 1 in 4 sell</Badge></span>
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${card} flex flex-col gap-5 p-6`}>
          <div className="flex items-start justify-between gap-3">
            <span className="t-h3 text-ink">Bilt&apos;s first text</span>
            <span className="text-muted"><IconMessage size={20} /></span>
          </div>
          <div className="max-w-[460px] rounded-[24px] rounded-bl-md bg-secondary p-5">
            <p className="text-[16px] leading-[1.45] text-ink">
              Hi from Bilt. {members ? `${members} Bilt members` : "Bilt members"} visited {d.studio.name} this quarter.
              Sell them your empty seats at about {d.samplePointsPrice.toLocaleString()} pts ({usd(d.samplePriceUsd)}) each. Works with {d.studio.bookingTool}. Reply JOIN.
            </p>
          </div>
          <span className="mt-auto t-label text-muted">Sent to the owner&apos;s phone</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <MetricWidget title="Card spend" value={d.aggregate ? usd(d.aggregate.spendUsd) : "—"} sub="from Bilt members, this quarter" />
          <MetricWidget title="Visits" value={d.aggregate?.visitCount ?? "—"} sub={d.aggregate ? `by ${d.aggregate.memberCount} members` : undefined} />
          <MetricWidget title="Demand nearby" value={usd(d.expiringBiltCashUsd)} sub="Bilt Cash expiring within a mile" />
          <MetricWidget title="Seat price" value={usd(d.samplePriceUsd)} sub={`${d.samplePointsPrice.toLocaleString()} pts`} />
        </div>
      </section>
      <div className="flex flex-wrap gap-2"><Simulated what="Simulated card-spend aggregate" /><Simulated what="Simulated schedule" /></div>
    </>
  );
}
