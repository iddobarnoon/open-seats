"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, buttonClass, Simulated } from "@/components/ui";
import { IconBell, IconBolt, IconChart, IconChevron, IconHome, IconMessage, IconTag, IconUsers } from "@/components/icons";
import { MemberFrame, Rail, type RailItem } from "@/app/member/shared";
import { usd } from "@/lib/time";
import { card, DailyBars, DateRangeChip, Delta, Meter, MetricWidget, Money, OccupancyGrid, StackBar, useInsights, type OccupancyDay } from "./kit";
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
// The three demo stories, one seeded studio each. A merchant never picks their tier, so these sit in one quiet
// "Demo" dropdown at the top right instead of tabs (2026-12-13 review).
const STORIES = [
  { id: "studio_kitchen", label: "New to Open Seats" },
  { id: "studio_inkpress", label: "Open Seats" },
  { id: "studio_kiln", label: "Open Seats + Neighborhood OS" },
];
export type Tab = "home" | "reports" | "crm" | "marketing" | "open-seats" | "concierge" | "demand" | "guests";
const NOS_TABS: Tab[] = ["crm", "marketing", "demand", "guests"];

const PATH: Record<Tab, string> = { home: "/partner", reports: "/partner/reports", crm: "/partner/crm", marketing: "/partner/marketing", "open-seats": "/partner/open-seats", concierge: "/partner/concierge", demand: "/partner/demand", guests: "/partner/guests" };

export default function PartnerApp({ studioId, tab }: { studioId: string; tab: Tab }) {
  const router = useRouter();
  const [studios, setStudios] = useState<Studio[]>([]);
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = studios.find((s) => s.id === studioId);
  const isPartner = !current || current.isBiltPartner;
  // Bilt partner = Open Seats + Neighborhood OS. Open Seats partner = seats only.
  const hasNos = !current || current.hasNeighborhoodOs;

  useEffect(() => {
    fetch("/api/partner/studios").then((r) => r.json()).then((d) => setStudios(d.studios));
  }, []);

  const [days, setDays] = useState<Days>(30);
  const load = useCallback(async (regenerate = false) => {
    const r = await fetch(`/api/partner/${studioId}?days=${days}${regenerate ? "&regenerate=1" : ""}`);
    if (!r.ok) { setError("Could not load this studio"); return; }
    setError(null);
    setHome(await r.json());
  }, [studioId, days]);
  // A new studio starts blank; a new timescale keeps the old numbers on screen until the new ones arrive.
  useEffect(() => { void Promise.resolve().then(() => setHome(null)); }, [studioId]);
  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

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
    <span className="relative inline-flex max-w-full items-center">
      <select id="studio" aria-label="Demo view" value={studioId} onChange={(e) => router.push(`${PATH[tab]}?studio=${e.target.value}`)}
        className="h-10 max-w-[280px] min-w-0 appearance-none truncate rounded-full border border-hairline bg-surface pl-4 pr-9 text-[14px] font-medium text-ink outline-none hover:border-[#b3b7bb]">
        <optgroup label="Demo stories">
          {STORIES.map((st) => <option key={st.id} value={st.id}>Demo: {st.label}</option>)}
        </optgroup>
        <optgroup label="Other studios">
          {studios.filter((s) => !STORIES.some((st) => st.id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </optgroup>
      </select>
      <span aria-hidden className="pointer-events-none absolute right-3.5 text-[12px] text-muted">▾</span>
    </span>
  );

  return (
    <ConciergeProvider key={studioId} studioId={studioId} inline={tab === "concierge"}>
    <MemberFrame rail={<Rail items={items} avatar={initials} avatarTitle={current?.name ?? "Studio"} expandable />}>
      <main className={`mx-auto flex w-full flex-col gap-10 px-6 pb-24 pt-8 max-w-[1180px]`}>
        <header className="-mb-4 flex flex-wrap items-center justify-end gap-3">
          {current && !current.isBiltPartner && <Badge>Not on Open Seats yet</Badge>}
          {picker}
        </header>
        {!isPartner ? (
          <AcquisitionPreview studioId={studioId} />
        ) : tab === "home" ? (
          error ? <p className="t-body text-warning">{error}</p>
            : !home?.overview ? <p className="t-body text-muted">Running the forecast…</p>
            : <HomeTab studioId={studioId} home={home} overview={home.overview} q={q} hasNos={hasNos} days={days} setDays={setDays} />
        ) : tab === "reports" ? <Reports studioId={studioId} />
          : NOS_TABS.includes(tab) && !hasNos ? <NeighborhoodOsUpsell key={studioId} studioId={studioId} focus={tab === "demand" || tab === "guests" || tab === "marketing" ? tab : "crm"} />
          : tab === "crm" || tab === "guests" ? <Guests key={studioId} studioId={studioId} />
          : tab === "marketing" || tab === "demand" ? <Marketing key={studioId} studioId={studioId} q={q} initialView="demand" />
          : tab === "open-seats" ? <OpenSeats key={studioId} studioId={studioId} />
          : <Concierge studioName={current?.name ?? "your studio"} hasNos={hasNos} />}
        <footer className="mt-4 flex flex-wrap items-center gap-2 border-t border-hairline pt-6">
          <Simulated what="Simulated studio data" />
          <span className="t-label text-subtle">Hackathon prototype. Studios, classes and demand are seeded.</span>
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
    { label: "At current pace", value: o.projection.pace, color: "#000a14" },
    { label: "Posted", value: o.projection.postedUnsold, color: "#2f6aa3" },
    { label: "Waiting on you", value: o.projection.pendingUsd, color: "#99d5ff" },
  ];

  return (
    <>
      {/* Hero: the studio first, then the window, then the one number (2026-12-13 review). */}
      <section className="grid items-stretch gap-6 lg:grid-cols-[1fr_400px]">
        <div className="flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <h1 className="t-h1 text-ink">{home.studio.name}</h1>
            <div className="flex flex-wrap items-center gap-3">
              <p className="t-small text-muted">Your empty seats over</p>
              <DateRangeChip days={days} onChange={setDays} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/partner/open-seats${q}`} className={buttonClass("primary", "lg")}><IconTag size={16} />Post seats</Link>
            <AskConcierge prompt="What needs me before my next classes?" label="Ask the concierge" size="lg" />
          </div>
        </div>
        <div className="mo-slide-up relative flex flex-col gap-4 overflow-hidden rounded-[24px] border border-sky bg-[linear-gradient(160deg,#e6f4ff_0%,#f4faff_55%,#ffffff_100%)] p-7">
          <span aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sky/40 blur-2xl" />
          <span className="relative t-small font-medium text-blue">Open Seats revenue</span>
          <Money value={o.revenue30} countUp className="relative text-[48px] font-medium tracking-[-1.5px] tabular-nums" />
          <div className="relative flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center rounded-full bg-surface px-2.5 t-label text-ink">{o.seats30} empty seats sold</span>
            <Delta now={o.revenue30} prev={o.revenuePrev30} label={vsLabel} />
          </div>
        </div>
      </section>

      {/* Suggestions: classes to add, move or pause next week */}
      {hasNos ? <ScheduleIdeas studioId={studioId} q={q} /> : <><ScheduleIdeasLocked studioId={studioId} q={q} /><ScheduleCard studioId={studioId} /></>}

      {/* Overview chart + four metrics */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${card} flex flex-col gap-6 p-7`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-3">
              <span className="flex items-center gap-1 text-[17px] font-[460] tracking-[-0.2px] text-ink">Revenue by day</span>
              <span className="flex items-baseline gap-2"><Money value={o.revenue30 / o.days} className="text-[40px] tracking-[-1.5px]" /><span className="t-small text-muted">a day</span></span>
            </div>
            <Link href={`/partner/reports${q}`} className="t-small text-muted underline-offset-4 hover:underline">Reports</Link>
          </div>
          <DailyBars values={o.daily} endDate={new Date()} format={(n) => usd(Math.round(n))} label={`Open Seats revenue by day, last ${o.days} days`} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <MetricWidget title="Seats posted" value={o.posted30} sub={`in ${o.drops30} drop${o.drops30 === 1 ? "" : "s"}`}><Delta now={o.posted30} prev={o.prev.posted} label={vsLabel} /></MetricWidget>
          <MetricWidget title="Seats sold" value={o.sold30} sub={`of ${o.posted30} posted`} />
          <MetricWidget title="Sell-through" value={`${sellThrough}%`}>
            <Meter pct={sellThrough} />
            <Delta now={sellThrough} prev={prevSellThrough} label={vsLabel} />
          </MetricWidget>
          <MetricWidget title="Next 30 days" value={usd(Math.round(o.projection.total))}>
            <StackBar parts={parts} height={8} />
          </MetricWidget>
        </div>
      </section>

      <section className={`${card} flex flex-col gap-2 p-7`}>
        <span className="text-[17px] font-medium tracking-[-0.2px] text-ink">Seats filled</span>
        <span className="-mt-1 mb-2 t-small text-muted">Every class, every day. Darker means fuller.</span>
        <OccupancyGrid days={o.occupancy} />
      </section>
    </>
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
    <Link href={`/partner/demand${q}`} className={`lift ${card} flex flex-wrap items-center gap-x-8 gap-y-3 p-7`}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2 text-[17px] font-medium tracking-[-0.2px] text-ink">Suggestions<Badge>With Neighborhood OS</Badge></span>
        <span className="t-small text-muted">{ideas ? `${ideas.count} class idea${ideas.count === 1 ? "" : "s"} from what nearby members book and ask for` : "Class ideas from what nearby members book and ask for"}</span>
      </div>
      <span className="flex flex-col items-end">
        <span className="t-mono text-[32px] leading-none tracking-[-1px] text-ink">{ideas ? `+${usd(ideas.weeklyUsd)}` : "—"}</span>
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
          <div className={`mo-slide-up relative ${card} flex flex-col gap-4 p-7`}>
            <span className="t-small text-muted">Empty seats, next 2 weeks</span>
            <span className="t-mono text-[52px] leading-none tracking-[-2px] text-ink">{d.openSeatsNext2Weeks}</span>
            <span className="self-start"><Badge tone="positive">About {usd(d.potentialUsd)} if 1 in 4 sell</Badge></span>
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${card} flex flex-col gap-5 p-7`}>
          <div className="flex items-start justify-between gap-3">
            <span className="text-[17px] font-[460] tracking-[-0.2px] text-ink">Bilt&apos;s first text</span>
            <span className="text-muted"><IconMessage size={20} /></span>
          </div>
          <div className="max-w-[460px] rounded-[24px] rounded-bl-md bg-secondary p-5">
            <p className="text-[17px] leading-[1.45] text-ink">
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
