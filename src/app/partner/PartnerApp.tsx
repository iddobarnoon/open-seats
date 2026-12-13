"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge, Button, ClassTile, Simulated, Stat } from "@/components/ui";
import { IconBell, IconBolt, IconChart, IconChevron, IconHome, IconMessage, IconSpark, IconUser } from "@/components/icons";
import { ConciergeInput, MemberFrame, Rail, type RailItem } from "@/app/member/shared";
import { usd, whenLabel } from "@/lib/time";
import { card, Meter, SectionTitle, Spark, StackBar } from "./kit";
import Reports from "./tabs/Reports";
import Crm from "./tabs/Crm";
import Marketing from "./tabs/Marketing";

type Studio = { id: string; name: string; category: string; neighborhood: string; isBiltPartner: boolean };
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
  projection: { pace: number; postedUnsold: number; pendingUsd: number; total: number }; next3: NextClass[];
};
type Home = {
  studio: Studio & { bookingTool: string; minPointsPrice: number; maxDiscountSeatsPerClass: number };
  expiringBiltCashUsd: number; recommendations: Rec[]; sms: Sms[]; claudeEnabled: boolean; overview: Overview | null;
};
export type Tab = "home" | "reports" | "crm" | "marketing";

const TYPE_LABEL = { fill: "Fill", create: "Create", shift: "Shift" } as const;
const PATH: Record<Tab, string> = { home: "/partner", reports: "/partner/reports", crm: "/partner/crm", marketing: "/partner/marketing" };

export default function PartnerApp({ studioId, tab }: { studioId: string; tab: Tab }) {
  const router = useRouter();
  const [studios, setStudios] = useState<Studio[]>([]);
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = studios.find((s) => s.id === studioId);
  const isPartner = !current || current.isBiltPartner;

  useEffect(() => {
    fetch("/api/partner/studios").then((r) => r.json()).then((d) => setStudios(d.studios));
  }, []);

  const load = useCallback(async (regenerate = false) => {
    const r = await fetch(`/api/partner/${studioId}${regenerate ? "?regenerate=1" : ""}`);
    if (!r.ok) { setError("Could not load this studio"); return; }
    setError(null);
    setHome(await r.json());
  }, [studioId]);
  useEffect(() => { void Promise.resolve().then(() => { setHome(null); return load(); }); }, [load]);

  const q = `?studio=${studioId}`;
  const items: RailItem[] = [
    { href: `${PATH.home}${q}`, label: "Home", Icon: IconHome, match: (p) => p === "/partner" },
    { href: `${PATH.reports}${q}`, label: "Reports", Icon: IconChart, match: (p) => p.startsWith("/partner/reports") },
    { href: `${PATH.crm}${q}`, label: "CRM", Icon: IconUser, match: (p) => p.startsWith("/partner/crm") },
    { href: `${PATH.marketing}${q}`, label: "Marketing & automations", Icon: IconBolt, match: (p) => p.startsWith("/partner/marketing") },
  ];
  const initials = (current?.name ?? "OS").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  const picker = (
    <span className="relative inline-flex items-center">
      <select id="studio" aria-label="Studio" value={studioId} onChange={(e) => router.push(`${PATH[tab]}?studio=${e.target.value}`)}
        className="h-11 appearance-none rounded-full border border-hairline bg-surface pl-5 pr-10 text-[16px] text-ink outline-none hover:bg-secondary">
        {studios.map((s) => <option key={s.id} value={s.id}>{s.name}{s.isBiltPartner ? "" : " (not a partner)"}</option>)}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-4 text-muted">▾</span>
    </span>
  );

  const withPanel = tab === "home";
  const panel = !withPanel ? undefined : !isPartner ? <OutreachPanel studioId={studioId} />
    : home ? <SmsPanel key={studioId} studioId={studioId} initial={home.sms} onChange={() => load()} /> : undefined;

  return (
    <MemberFrame rail={<Rail items={items} avatar={initials} avatarTitle={current?.name ?? "Studio"} />} panel={panel}>
      <main className={`mx-auto flex w-full flex-col gap-12 px-6 pb-24 pt-14 ${withPanel ? "max-w-[800px]" : "max-w-[1120px]"}`}>
        <header className="flex flex-wrap items-center gap-3">
          {picker}
          {current && (current.isBiltPartner ? <Badge tone="dark">Bilt partner</Badge> : <Badge>Not a partner yet</Badge>)}
          <Simulated what="Simulated studio data" />
        </header>
        {!isPartner ? (
          <AcquisitionPreview studioId={studioId} />
        ) : tab === "home" ? (
          error ? <p className="t-body text-warning">{error}</p>
            : !home?.overview ? <p className="t-body text-muted">Running the forecast…</p>
            : <HomeTab home={home} overview={home.overview} reload={load} category={current?.category ?? "fitness"} q={q} />
        ) : tab === "reports" ? <Reports studioId={studioId} />
          : tab === "crm" ? <Crm studioId={studioId} />
          : <Marketing studioId={studioId} />}
        {isPartner && tab === "home" && home && (
          <div className="flex h-[560px] flex-col xl:hidden"><SmsPanel studioId={studioId} initial={home.sms} onChange={() => load()} /></div>
        )}
      </main>
    </MemberFrame>
  );
}

// ---------------- Home ----------------

function HomeTab({ home, overview: o, reload, category, q }: { home: Home; overview: Overview; reload: (regenerate?: boolean) => void; category: string; q: string }) {
  const recs = home.recommendations;
  const pending = recs.filter((r) => r.status === "pending");
  const byId = new Map(recs.map((r) => [r.id, r]));
  const other = pending.filter((r) => !o.next3.some((c) => c.recId === r.id));
  const delta = o.revenuePrev30 > 0 ? Math.round(((o.revenue30 - o.revenuePrev30) / o.revenuePrev30) * 100) : null;
  const parts = [
    { label: "At the last 30 days' pace", value: o.projection.pace, color: "#202223" },
    { label: "Seats already posted", value: o.projection.postedUnsold, color: "#6e7024" },
    { label: "If you approve what's pending", value: o.projection.pendingUsd, color: "#ced0d2" },
  ];

  return (
    <>
      <section className="flex flex-col gap-5">
        <div className={`mo-slide-up overflow-hidden ${card}`}>
          <div className="flex flex-col gap-1 p-7 pb-0">
            <p className="t-small text-muted">Bilt brought {home.studio.name}, last 30 days</p>
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="t-mono text-[56px] leading-none tracking-[-2px] text-ink">{usd(Math.round(o.revenue30))}</span>
              {delta != null && <Badge tone={delta >= 0 ? "positive" : "neutral"}>{delta >= 0 ? "+" : ""}{delta}% vs prior 30 days</Badge>}
            </div>
            <p className="mt-2 t-body text-muted"><span className="tabular-nums text-ink">{o.seats30}</span> seats filled through Open Seats · <span className="tabular-nums text-ink">{o.newCustomers30}</span> first-time customers</p>
          </div>
          <div className="mt-4 h-[84px]"><Spark values={o.cumulative} height={84} label="Cumulative Open Seats revenue, last 30 days" /></div>
        </div>

        <div className={`${card} p-7`}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="t-small text-muted">Projected next 30 days</p>
            <span className="t-mono text-[32px] leading-none tracking-[-1px] text-ink">{usd(Math.round(o.projection.total))}</span>
          </div>
          <div className="mt-4"><StackBar parts={parts} height={16} /></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {parts.map((p) => (
              <div key={p.label} className="flex items-start gap-2">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
                <div><p className="t-mono text-[17px] text-ink">{usd(Math.round(p.value))}</p><p className="t-label text-muted">{p.label}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <SectionTitle title="Needs you now" sub="Your next three classes, and anything waiting on a decision"
          action={<button onClick={() => reload(true)} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-secondary px-5 text-[16px] text-ink hover:bg-secondary-hover"><IconSpark size={18} />Re-run forecast</button>} />
        <p className="flex items-center gap-2 t-small text-muted"><IconBell size={16} />{usd(home.expiringBiltCashUsd)} of Bilt Cash expires within a mile of you in the next 30 days. <Simulated what="Simulated demand signals" /></p>

        <div className={`${card} divide-y divide-[var(--color-hairline)]`}>
          {o.next3.map((c) => {
            const rec = c.recId ? byId.get(c.recId) : undefined;
            const bookedPct = Math.round((c.booked / c.capacity) * 100);
            const status = rec ? { text: "Decision needed", tone: "dark" as const }
              : c.listing ? { text: `Open Seats live · ${c.listing.seatsPosted - c.listing.seats} of ${c.listing.seatsPosted} sold`, tone: "positive" as const }
              : c.forecastPct >= 60 ? { text: "On pace", tone: "positive" as const } : { text: "Watching", tone: "neutral" as const };
            return (
              <div key={c.id} className="flex flex-col gap-4 p-6">
                <div className="flex items-center gap-5">
                  <ClassTile category={category} label={false} className="h-[64px] w-[84px] shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[18px] font-[460] tracking-[-0.2px] text-ink">{c.title}</p>
                      <Badge tone={status.tone}>{status.text}</Badge>
                    </div>
                    <p className="t-body text-muted">{whenLabel(c.startsAt)} · {c.booked} of {c.capacity} booked · forecast {c.forecastPct}%</p>
                    <div className="mt-2.5 max-w-[360px]"><Meter pct={bookedPct} marker={c.forecastPct} color={c.forecastPct < 60 ? "#a65b2a" : "#202223"} /></div>
                  </div>
                </div>
                {rec && <RecCard rec={rec} onDone={() => reload()} compact />}
              </div>
            );
          })}
        </div>

        {other.length > 0 && (
          <div className="flex flex-col gap-4">
            <h3 className="text-[20px] font-[460] tracking-[-0.3px] text-ink">Other decisions</h3>
            {other.map((r) => <RecCard key={r.id} rec={r} onDone={() => reload()} />)}
          </div>
        )}
        <p className="t-small text-muted">Forecasts and rules run in code; {home.claudeEnabled ? "Claude writes the wording." : "template wording (no ANTHROPIC_API_KEY set)."}</p>
      </section>

      <Link href={`/partner/reports${q}`} className={`lift flex items-center justify-between ${card} p-6`}>
        <span><span className="block text-[18px] font-[460] text-ink">Detailed results and competitors</span><span className="t-body text-muted">Revenue by week, fill by class, payment mix, nearby studios</span></span>
        <IconChevron dir="right" />
      </Link>
    </>
  );
}

function RecCard({ rec, onDone, compact }: { rec: Rec; onDone: () => void; compact?: boolean }) {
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
    <article className={compact ? "rounded-[24px] bg-secondary p-5" : `lift ${card} p-7`}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className={`inline-flex h-8 items-center rounded-full px-3.5 text-[14px] font-[460] ${rec.type === "fill" ? "bg-primary text-on-primary" : "bg-secondary text-ink"}`}>{TYPE_LABEL[rec.type]}</span>
        <span className="t-small text-muted">Est. +{usd(rec.estimatedImpactUsd)}{rec.phrasedBy === "claude" ? " · worded by Claude" : ""}</span>
        {!pending && <span className="ml-auto"><Badge tone="positive">{rec.status}{rec.decidedVia === "sms" ? " by text" : ""}</Badge></span>}
      </div>
      <h3 className="text-[20px] font-[460] leading-[1.35] tracking-[-0.3px] text-ink">{rec.reasoning}</h3>
      <p className="t-blurb mt-3 text-muted">Why: {rec.topReason}.</p>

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
              <Button size="lg" disabled={busy} onClick={() => decide("approve")}>Approve</Button>
              <Button size="lg" variant={compact ? "ghost" : "secondary"} disabled={busy} onClick={() => setEditing(true)}>Edit</Button>
              <Button size="lg" variant="ghost" disabled={busy} onClick={() => decide("skip")}>Skip</Button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

/** Right-hand panel: the owner's text thread, styled like the member concierge chat. */
function SmsPanel({ studioId, initial, onChange }: { studioId: string; initial: Sms[]; onChange: () => void }) {
  const [sent, setSent] = useState<{ base: Sms[]; extra: Sms[] }>({ base: initial, extra: [] });
  const sms = sent.base === initial ? [...initial, ...sent.extra] : initial;

  async function send(body: string) {
    setSent({ base: initial, extra: [{ id: "tmp", direction: "in", body, createdAt: new Date().toISOString() }] });
    await fetch("/api/sms/inbound", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ studioId, body }) });
    onChange();
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${card} p-4`}>
      <div className="flex items-center justify-between px-2 pt-1">
        <p className="flex items-center gap-2 text-[17px] font-[460] text-ink"><IconMessage size={18} />Approve by text</p>
        <Simulated what="Simulated SMS" />
      </div>
      <div className="mt-3 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 py-2">
        {sms.length === 0 && (
          <div className="m-auto flex flex-col items-center gap-2 text-center">
            <span aria-hidden className="text-[#9a9c9e]"><IconMessage size={40} /></span>
            <p className="text-[18px] font-[460] text-ink">No texts yet</p>
            <p className="max-w-[260px] t-body text-muted">When a recommendation is ready, Open Seats texts the owner here.</p>
          </div>
        )}
        {sms.map((m, i) => m.direction === "in" ? (
          <p key={m.id + i} className="max-w-[85%] self-end rounded-2xl bg-primary px-4 py-2.5 text-[16px] leading-[1.4] text-on-primary">{m.body}</p>
        ) : (
          <div key={m.id + i} className="flex flex-col gap-1">
            <span className="t-label text-muted">Open Seats</span>
            <p className="text-[16px] leading-[1.45] text-ink">{m.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-2">
        <p className="px-2 t-label text-muted">Reply YES, EDIT &lt;seats&gt; &lt;pts&gt;, or SKIP. A String or Twilio webhook would hit the same handler.</p>
        <ConciergeInput placeholder="Text message" label="Reply by text" onAsk={send} />
      </div>
    </div>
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
  if (!d) return <p className="t-body text-muted">Loading…</p>;
  return (
    <section className="flex flex-col gap-6">
      <SectionTitle title={`${d.studio.name} on Open Seats`} sub={`Outreach preview: what ${d.studio.name} would see before joining. Aggregated counts only.`} />
      <div className={`mo-slide-up flex items-stretch overflow-hidden ${card}`}>
        <div className="flex flex-1 flex-col gap-3 p-7">
          <span className="text-ink"><IconSpark size={24} /></span>
          <p className="t-h2">
            {d.aggregate ? <><span className="tabular-nums">{d.aggregate.memberCount}</span> Bilt members booked you this quarter.</> : "Bilt members are booking studios like yours nearby."}
          </p>
          <p className="t-body text-muted">As a partner you&apos;d get demand insights and fill tools: post open seats at a locked points price, approve by text, and see who came back.</p>
        </div>
        <ClassTile category={d.studio.category} label={false} className="hidden w-[200px] shrink-0 sm:block" />
      </div>
      <div className={`${card} grid grid-cols-2 gap-6 p-7 md:grid-cols-4`}>
        <Stat label={`Member visits (${d.aggregate?.quarter ?? "quarter"})`} value={d.aggregate?.visitCount ?? "—"} />
        <Stat label="Card spend at your studio" value={d.aggregate ? usd(d.aggregate.spendUsd) : "—"} />
        <Stat label="Bilt Cash expiring within 1 mi" value={usd(d.expiringBiltCashUsd)} sub="next 30 days" />
        <Stat label="Unsold seats, next 2 weeks" value={d.openSeatsNext2Weeks} sub={`~${usd(d.potentialUsd)} if 1 in 4 fill`} />
      </div>
      <div className="flex flex-wrap gap-2"><Simulated what="Simulated card-spend aggregate" /><Simulated what="Simulated schedule" /></div>
      <div className="xl:hidden"><OutreachPanel studioId={studioId} /></div>
    </section>
  );
}

/** Right-hand panel for a non-partner: the first text Bilt would send. */
function OutreachPanel({ studioId }: { studioId: string }) {
  const d = usePreview(studioId);
  return (
    <div className={`flex flex-col ${card} p-6`}>
      <p className="flex items-center gap-2 text-[17px] font-[460] text-ink"><IconMessage size={18} />Text from Bilt for Business</p>
      <p className="mt-1 t-small text-muted">Preview of the first outreach text</p>
      {d && (
        <div className="mt-5 flex flex-col gap-1">
          <span className="t-label text-muted">Bilt</span>
          <p className="text-[16px] leading-[1.45] text-ink">
            Hi from Bilt. {d.aggregate ? `${d.aggregate.memberCount} Bilt members` : "Bilt members"} visited {d.studio.name} this quarter.
            Want to fill your open seats with them at about {d.samplePointsPrice.toLocaleString()} pts ({usd(d.samplePriceUsd)}) a seat? Works with {d.studio.bookingTool}. Reply JOIN to learn more.
          </p>
        </div>
      )}
    </div>
  );
}
