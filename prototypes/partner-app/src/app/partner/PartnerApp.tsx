"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, buttonClass, ClassTile, Simulated } from "@/components/ui";
import { IconBolt, IconChart, IconChevron, IconHome, IconMessage, IconSpark, IconTag, IconUser } from "@/components/icons";
import { MemberFrame, Rail, type RailItem } from "@/app/member/shared";
import { usd, whenLabel } from "@/lib/time";
import { card, DailyBars, Delta, Meter, MetricWidget, Money, StackBar } from "./kit";
import Reports from "./tabs/Reports";
import Crm from "./tabs/Crm";
import Marketing from "./tabs/Marketing";
import Concierge from "./tabs/Concierge";
import OpenSeats from "./tabs/OpenSeats";
import NeighborhoodOsUpsell from "./tabs/NeighborhoodOsUpsell";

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
  days: number; drops30: number; posted30: number; sold30: number; daily: number[];
  prev: { seats: number; drops: number; posted: number; sold: number };
  projection: { pace: number; postedUnsold: number; pendingUsd: number; total: number }; next3: NextClass[];
};
type Home = {
  studio: Studio & { bookingTool: string; minPointsPrice: number; maxDiscountSeatsPerClass: number };
  expiringBiltCashUsd: number; recommendations: Rec[]; sms: Sms[]; claudeEnabled: boolean; overview: Overview | null;
};
const OS = "Open Seats", NOS = "Neighborhood OS";
// The three onboarding stories, one seeded studio each.
const STORIES = [
  { id: "studio_kitchen", label: "New to Open Seats" },
  { id: "studio_inkpress", label: "Open Seats" },
  { id: "studio_kiln", label: "Open Seats + Neighborhood OS" },
];
export type Tab = "home" | "reports" | "crm" | "marketing" | "open-seats" | "concierge";

const PATH: Record<Tab, string> = { home: "/partner", reports: "/partner/reports", crm: "/partner/crm", marketing: "/partner/marketing", "open-seats": "/partner/open-seats", concierge: "/partner/concierge" };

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
    { href: `${PATH.crm}${q}`, label: "CRM", Icon: IconUser, match: (p) => p.startsWith("/partner/crm"), group: NOS, locked: !hasNos },
    { href: `${PATH.marketing}${q}`, label: "Marketing & automations", Icon: IconBolt, match: (p) => p.startsWith("/partner/marketing"), group: NOS, locked: !hasNos },
    { href: `${PATH.concierge}${q}`, label: "Concierge", Icon: IconSpark, match: (p) => p.startsWith("/partner/concierge") },
  ];
  const initials = (current?.name ?? "OS").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  const picker = (
    <span className="relative inline-flex max-w-full items-center">
      <select id="studio" aria-label="Studio" value={studioId} onChange={(e) => router.push(`${PATH[tab]}?studio=${e.target.value}`)}
        className="h-11 max-w-full min-w-0 appearance-none rounded-full border border-hairline bg-surface pl-5 pr-10 text-[16px] text-ink outline-none hover:bg-secondary">
        {studios.map((s) => <option key={s.id} value={s.id}>{s.name}{!s.isBiltPartner ? " (not on Open Seats)" : s.hasNeighborhoodOs ? "" : " (Open Seats only)"}</option>)}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-4 text-muted">▾</span>
    </span>
  );


  return (
    <MemberFrame rail={<Rail items={items} avatar={initials} avatarTitle={current?.name ?? "Studio"} />}>
      <main className={`mx-auto flex w-full flex-col gap-12 px-6 pb-24 pt-14 max-w-[1180px]`}>
        <nav aria-label="Demo story" className="-mb-6 flex flex-wrap gap-1.5">
          {STORIES.map((st) => (
            <Link key={st.id} href={`${PATH[tab]}?studio=${st.id}`} aria-current={st.id === studioId ? "page" : undefined}
              className={`inline-flex h-9 items-center rounded-full px-4 text-[15px] ${st.id === studioId ? "bg-primary text-on-primary" : "bg-secondary text-ink hover:bg-secondary-hover"}`}>
              {st.label}
            </Link>
          ))}
        </nav>
        <header className="flex flex-wrap items-center gap-3">
          {picker}
          {current && (!current.isBiltPartner ? <Badge>Not on Open Seats yet</Badge> : current.hasNeighborhoodOs ? <Badge tone="dark">Bilt partner</Badge> : <Badge>Open Seats partner</Badge>)}
          <Simulated what="Simulated studio data" />
        </header>
        {!isPartner ? (
          <AcquisitionPreview studioId={studioId} />
        ) : tab === "home" ? (
          error ? <p className="t-body text-warning">{error}</p>
            : !home?.overview ? <p className="t-body text-muted">Running the forecast…</p>
            : <HomeTab home={home} overview={home.overview} reload={load} category={current?.category ?? "fitness"} q={q} hasNos={hasNos} days={days} setDays={setDays} />
        ) : tab === "reports" ? <Reports studioId={studioId} />
          : (tab === "crm" || tab === "marketing") && !hasNos ? <NeighborhoodOsUpsell key={studioId} studioId={studioId} focus={tab} />
          : tab === "crm" ? <Crm studioId={studioId} />
          : tab === "marketing" ? <Marketing studioId={studioId} />
          : tab === "open-seats" ? <OpenSeats key={studioId} studioId={studioId} />
          : <Concierge key={studioId} studioId={studioId} studioName={current?.name ?? "your studio"} hasNos={hasNos} />}
      </main>
    </MemberFrame>
  );
}

// ---------------- Home ----------------

const DAYS = [7, 30, 90] as const;
type Days = (typeof DAYS)[number];

function HomeTab({ home, overview: o, reload, category, q, hasNos, days, setDays }: {
  home: Home; overview: Overview; reload: (regenerate?: boolean) => void; category: string; q: string; hasNos: boolean; days: Days; setDays: (d: Days) => void;
}) {
  const recs = home.recommendations;
  const pending = recs.filter((r) => r.status === "pending");
  const byId = new Map(recs.map((r) => [r.id, r]));
  const other = pending.filter((r) => !o.next3.some((c) => c.recId === r.id));
  const sellThrough = o.posted30 ? Math.round((o.sold30 / o.posted30) * 100) : 0;
  const prevSellThrough = o.prev.posted ? Math.round((o.prev.sold / o.prev.posted) * 100) : 0;
  const vsLabel = `vs the ${o.days} days before`;
  const parts = [
    { label: "At current pace", value: o.projection.pace, color: "#202223" },
    { label: "Posted", value: o.projection.postedUnsold, color: "#6e7024" },
    { label: "Waiting on you", value: o.projection.pendingUsd, color: "#ced0d2" },
  ];

  return (
    <>
      {/* Hero: who, what to do, and the one number */}
      <section className="grid items-end gap-8 lg:grid-cols-[1fr_400px]">
        <div className="flex flex-col gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="t-lead">Your empty seats, last</p>
              <div role="radiogroup" aria-label="Timescale" className="inline-flex rounded-full bg-secondary p-1">
                {DAYS.map((d) => (
                  <button key={d} role="radio" aria-checked={d === days} onClick={() => setDays(d)}
                    className={`h-8 rounded-full px-3.5 text-[14px] tabular-nums ${d === days ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-muted hover:text-ink"}`}>
                    {d} days
                  </button>
                ))}
              </div>
            </div>
            <h1 className="mt-1 t-display text-ink">{home.studio.name}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/partner/open-seats${q}`} className={buttonClass("primary", "lg")}><IconTag size={18} />Post seats</Link>
            <Link href={`/partner/concierge${q}`} className={buttonClass("secondary", "lg")}><IconSpark size={18} />Ask the concierge</Link>
          </div>
        </div>
        <div className="relative pt-4">
          <span aria-hidden className={`absolute inset-x-8 top-0 h-10 ${card} bg-secondary`} />
          <span aria-hidden className={`absolute inset-x-4 top-2 h-10 ${card}`} />
          <div className={`mo-slide-up relative ${card} flex flex-col gap-4 p-7`}>
            <span className="t-small text-muted">Open Seats revenue</span>
            <Money value={o.revenue30} className="text-[52px] tracking-[-2px]" />
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="positive">{o.seats30} empty seats sold</Badge>
              <Delta now={o.revenue30} prev={o.revenuePrev30} label={vsLabel} />
            </div>
          </div>
        </div>
      </section>

      {/* Overview chart + four metrics */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${card} flex flex-col gap-6 p-7`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-3">
              <span className="text-[17px] font-[460] tracking-[-0.2px] text-ink">Revenue by day</span>
              <span className="flex items-baseline gap-2"><Money value={o.revenue30 / o.days} className="text-[40px] tracking-[-1.5px]" /><span className="t-small text-muted">a day on average</span></span>
            </div>
            <Link href={`/partner/reports${q}`} className="t-small text-muted underline-offset-4 hover:underline">Reports</Link>
          </div>
          <DailyBars values={o.daily} endDate={new Date()} format={(n) => usd(Math.round(n))} label="Open Seats revenue by day, last 30 days" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <MetricWidget title="Seats posted" value={o.posted30} sub={`in ${o.drops30} drop${o.drops30 === 1 ? "" : "s"}`}><Delta now={o.posted30} prev={o.prev.posted} label={vsLabel} /></MetricWidget>
          <MetricWidget title="Seats sold" value={o.sold30} sub={`of ${o.posted30} posted`} />
          <MetricWidget title="Sell-through" value={`${sellThrough}%`}>
            <Meter pct={sellThrough} />
            <Delta now={sellThrough} prev={prevSellThrough} label={vsLabel} />
          </MetricWidget>
          <MetricWidget title="Next 30 days" value={usd(Math.round(o.projection.total))} sub={`${usd(Math.round(o.projection.pendingUsd))} waiting on you`}>
            <StackBar parts={parts} height={8} />
          </MetricWidget>
        </div>
      </section>

      {/* Seats to fill + side widgets */}
      <section className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className={`${card} flex flex-col p-7`}>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[17px] font-[460] tracking-[-0.2px] text-ink">Seats to fill</span>
            <button onClick={() => reload(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-secondary px-4 t-small text-ink hover:bg-secondary-hover"><IconSpark size={16} />Re-run forecast</button>
          </div>
          <SeatRows classes={o.next3} recs={byId} category={category} q={q} reload={reload} />
          {other.length > 0 && (
            <div className="mt-6 flex flex-col gap-3">
              <span className="t-small text-muted">Also waiting on you</span>
              {other.map((r) => <RecCard key={r.id} rec={r} onDone={() => reload()} compact />)}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className={`${card} flex flex-col gap-3 p-6`}>
            <div className="flex items-start justify-between gap-3">
              <span className="text-[17px] font-[460] tracking-[-0.2px] text-ink">Demand nearby</span>
            </div>
            <Money value={home.expiringBiltCashUsd} className="mt-4 text-[40px] tracking-[-1.5px]" />
            <span className="t-small text-muted">Bilt Cash expiring within a mile this month</span>
            <span className="self-start"><Simulated what="Simulated demand signals" /></span>
          </div>
          <Link href={`/partner/crm${q}`} className={`lift ${card} flex flex-col gap-3 p-6`}>
            <div className="flex items-start justify-between gap-3">
              <span className="text-[17px] font-[460] tracking-[-0.2px] text-ink">Neighborhood OS</span>
              {!hasNos && <Badge>Bilt partners</Badge>}
            </div>
            <span className="mt-4 t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{o.newCustomers30}</span>
            <span className="t-small text-muted">guests new to you, last {o.days} days</span>
            <span className="inline-flex items-center gap-1 t-small text-ink">{hasNos ? "Message them" : "See who they are"}<IconChevron dir="right" size={14} /></span>
          </Link>
        </div>
      </section>
    </>
  );
}

/**
 * The next classes, each marked on or off Open Seats. Resting on a row (or clicking it) slides a panel open
 * under it with what to do; the rows below move down instead of being covered.
 */
function SeatRows({ classes, recs, category, q, reload }: {
  classes: NextClass[]; recs: Map<string, Rec>; category: string; q: string; reload: (regenerate?: boolean) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = (fn: () => void, ms: number) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(fn, ms); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Hover intent: open after a brief rest (enough to skip a mouse passing over), close only when the pointer leaves the whole list.
  const enter = (id: string) => { if (!pinned) later(() => setOpen(id), 50); };
  const leave = () => { if (!pinned) later(() => setOpen(null), 150); };
  const toggle = (id: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (open === id && pinned) { setPinned(false); setOpen(null); } else { setOpen(id); setPinned(true); }
  };
  const close = () => { setPinned(false); setOpen(null); };

  return (
    <div className="mt-4 flex flex-col gap-3" onMouseLeave={leave}>
      {classes.map((c) => {
        const rec = c.recId ? recs.get(c.recId) : undefined;
        const sold = c.listing ? c.listing.seatsPosted - c.listing.seats : 0;
        const status = c.listing ? { text: "On Open Seats", tone: "positive" as const }
          : rec ? { text: "Add to Open Seats?", tone: "dark" as const }
          : { text: "Not on Open Seats", tone: "neutral" as const };
        const isOpen = open === c.id;
        return (
          <div key={c.id} onMouseEnter={() => enter(c.id)}
            className={`rounded-[24px] transition-colors duration-300 ${isOpen ? "bg-secondary" : "bg-[#f7f8f9]"}`}>
            <button type="button" aria-expanded={isOpen} aria-controls={`row-${c.id}`} onClick={() => toggle(c.id)}
              className="flex w-full items-center gap-4 rounded-[24px] p-4 text-left">
              <ClassTile category={category} label={false} className="h-12 w-12 shrink-0 rounded-full" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-[460] text-ink">{c.title}</span>
                <span className="block t-small text-muted">{whenLabel(c.startsAt)}</span>
              </span>
              <Badge tone={status.tone}>{status.text}</Badge>
              <span className="hidden w-[120px] flex-col items-end gap-1.5 sm:flex">
                <span className="t-mono text-[15px] text-ink">{c.booked}/{c.capacity}</span>
                <Meter pct={Math.round((c.booked / c.capacity) * 100)} marker={c.forecastPct} color={c.forecastPct < 60 ? "#a65b2a" : "#202223"} />
              </span>
            </button>
            <div id={`row-${c.id}`} inert={!isOpen}
              className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
              <div className="min-h-0 overflow-hidden">
                <div className="mx-4 mb-4 rounded-[20px] bg-surface p-5">
                  <p className="t-small text-muted">Forecast {c.forecastPct}% full · {c.booked} of {c.capacity} booked</p>
                  {rec ? (
                    <div className="mt-3"><RecCard rec={rec} onDone={() => { close(); reload(); }} bare /></div>
                  ) : c.listing ? (
                    <>
                      <p className="mt-2 text-[18px] font-[460] text-ink">No action needed</p>
                      <p className="t-body text-muted">{c.listing.seatsPosted} seats on Open Seats at {c.listing.pointsPrice.toLocaleString()} pts. {sold} sold so far.</p>
                    </>
                  ) : c.forecastPct >= 60 ? (
                    <>
                      <p className="mt-2 text-[18px] font-[460] text-ink">No action needed</p>
                      <p className="t-body text-muted">On pace to fill without Open Seats.</p>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-[18px] font-[460] text-ink">Consider adding it to Open Seats</p>
                      <p className="t-body text-muted">{c.reason}</p>
                      <div className="mt-4 flex gap-2">
                        <Link href={`/partner/open-seats${q}`} className={buttonClass("primary", "lg")}>Add to Open Seats</Link>
                        <Button size="lg" variant="ghost" onClick={close}>No action</Button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RecCard({ rec, onDone, compact, bare }: { rec: Rec; onDone: () => void; compact?: boolean; bare?: boolean }) {
  const p = rec.payload;
  const [editing, setEditing] = useState(false);
  const [seats, setSeats] = useState(Number(p.seats));
  const [price, setPrice] = useState(Number(p.pointsPrice));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pending = rec.status === "pending";

  async function decide(action: "approve" | "skip", edit = false) {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/partner/recommendations/${rec.id}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(edit ? { action, seats, pointsPrice: price } : { action }),
    });
    setBusy(false);
    if (!r.ok) { setErr((await r.json()).error ?? "Failed"); return; }
    onDone();
  }

  const field = "h-11 rounded-full border border-hairline bg-surface px-4 text-[16px] tabular-nums text-ink outline-none";
  return (
    <article className={bare ? "" : compact ? "rounded-[24px] bg-secondary p-5" : `lift ${card} p-7`}>
      <div className="flex items-start gap-3">
        <h3 className="flex-1 text-[20px] font-[460] leading-[1.35] tracking-[-0.3px] text-ink">{rec.reasoning}</h3>
        {!pending && <Badge tone="positive">{rec.status}{rec.decidedVia === "sms" ? " by text" : rec.decidedVia === "chat" ? " in chat" : ""}</Badge>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="inline-flex h-8 items-center rounded-full bg-[#e8f5ee] px-3 text-[15px] tabular-nums text-positive">
          +{usd(rec.estimatedImpactUsd)}{rec.type === "create" ? " a class" : rec.type === "shift" ? " a week" : ""}
        </span>
        {Number(rec.payload.bonusPct) > 0 && <span className="inline-flex h-8 items-center rounded-full bg-secondary px-3 text-[15px] text-ink">+{Math.round(Number(rec.payload.bonusPct) * 100)}% Bilt Cash back</span>}
        <span className="t-body text-muted">{rec.topReason}</span>
      </div>

      {editing && pending && (
        <div className={`mt-5 grid grid-cols-2 gap-4 rounded-[24px] p-5 ${compact ? "bg-surface" : "bg-secondary"}`}>
          <label className="flex flex-col gap-1.5 t-small text-muted">
            Seats (max {p.maxSeats})
            <input type="number" min={1} max={Number(p.maxSeats)} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className={field} />
          </label>
          <label className="flex flex-col gap-1.5 t-small text-muted">
            Points price ({Number(p.minPointsPrice).toLocaleString()}–{Number(p.maxPointsPrice).toLocaleString()})
            <input type="number" step={100} min={Number(p.minPointsPrice)} max={Number(p.maxPointsPrice)} value={price}
              onChange={(e) => setPrice(Number(e.target.value))} className={field} />
          </label>
          <p className="col-span-2 t-small text-muted">Guardrails: your max discounted seats per class and your points floor.</p>
        </div>
      )}
      {err && <p className="mt-3 t-small text-warning">{err}</p>}

      {pending && (
        <div className="mt-6 flex flex-wrap gap-2">
          {editing ? (
            <>
              <Button size="lg" disabled={busy} onClick={() => decide("approve", true)}>Save and post</Button>
              <Button size="lg" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
            </>
          ) : (
            <>
              <Button size="lg" disabled={busy} onClick={() => decide("approve")}>{rec.type === "fill" ? "Add to Open Seats" : "Approve"}</Button>
              <Button size="lg" variant={compact ? "ghost" : "secondary"} disabled={busy} onClick={() => setEditing(true)}>Edit</Button>
              <Button size="lg" variant="ghost" disabled={busy} onClick={() => decide("skip")}>No action</Button>
            </>
          )}
        </div>
      )}
    </article>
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
              <><Button size="lg" onClick={() => setJoined(true)}>Join Open Seats</Button><span className="t-small text-muted">Works with {d.studio.bookingTool}</span></>
            )}
          </div>
        </div>
        <div className="relative pt-4">
          <span aria-hidden className={`absolute inset-x-8 top-0 h-10 ${card} bg-secondary`} />
          <span aria-hidden className={`absolute inset-x-4 top-2 h-10 ${card}`} />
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
