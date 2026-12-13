"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, ClassTile, Simulated, Stat } from "@/components/ui";
import { IconBell, IconChart, IconHome, IconMessage, IconPin, IconSpark } from "@/components/icons";
import { ConciergeInput, MemberFrame, Rail, type RailItem } from "@/app/member/shared";
import { pts, usd, whenLabel } from "@/lib/time";
type Studio = { id: string; name: string; category: string; neighborhood: string; isBiltPartner: boolean };
type Rec = {
  id: string; type: "fill" | "create" | "shift"; reasoning: string; topReason: string; smsText: string;
  estimatedImpactUsd: number; status: string; payload: Record<string, number | string>; phrasedBy: string; decidedVia: string | null;
};
type Sms = { id: string; direction: "in" | "out"; body: string; createdAt: string };
type ListingRow = { id: string; seats: number; seatsPosted: number; pointsPrice: number; status: string; session: { title: string; startsAt: string } };
type Home = { studio: Studio & { bookingTool: string; minPointsPrice: number; maxDiscountSeatsPerClass: number }; expiringBiltCashUsd: number; recommendations: Rec[]; listings: ListingRow[]; sms: Sms[]; claudeEnabled: boolean };

const TYPE_LABEL = { fill: "Fill", create: "Create", shift: "Shift" } as const;

export default function PartnerApp({ studioId, tab }: { studioId: string; tab: "week" | "results" }) {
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

  const go = (id: string) => router.push(`/partner${tab === "results" ? "/results" : ""}?studio=${id}`);
  const q = `?studio=${studioId}`;
  const items: RailItem[] = [
    { href: `/partner${q}`, label: "This week", Icon: IconHome, match: (p) => p === "/partner" },
    { href: `/partner/results${q}`, label: "Results", Icon: IconChart, match: (p) => p.startsWith("/partner/results") },
    { href: "/member", label: "Member app", Icon: IconPin, match: () => false },
  ];
  const initials = (current?.name ?? "OS").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  const picker = (
    <span className="relative inline-flex items-center">
      <select id="studio" aria-label="Studio" value={studioId} onChange={(e) => go(e.target.value)}
        className="h-11 appearance-none rounded-full border border-hairline bg-surface pl-5 pr-10 text-[16px] text-ink outline-none hover:bg-secondary">
        {studios.map((s) => <option key={s.id} value={s.id}>{s.name}{s.isBiltPartner ? "" : " (not a partner)"}</option>)}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-4 text-muted">▾</span>
    </span>
  );

  const panel = !isPartner ? <OutreachPanel studioId={studioId} />
    : home ? <SmsPanel key={studioId} studioId={studioId} initial={home.sms} onChange={() => load()} /> : undefined;

  return (
    <MemberFrame rail={<Rail items={items} avatar={initials} avatarTitle={current?.name ?? "Studio"} />} panel={panel}>
      <main className="mx-auto flex w-full max-w-[760px] flex-col gap-12 px-6 pb-24 pt-14">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {picker}
            {current && (current.isBiltPartner ? <Badge tone="dark">Bilt partner</Badge> : <Badge>Not a partner yet</Badge>)}
            <Simulated what="Simulated studio data" />
          </div>
        </header>
        {!isPartner ? (
          <AcquisitionPreview studioId={studioId} />
        ) : tab === "week" ? (
          error ? <p className="t-body text-warning">{error}</p>
            : !home ? <p className="t-body text-muted">Running the forecast…</p>
            : <ThisWeek home={home} reload={load} category={current?.category ?? "fitness"} />
        ) : (
          <Results studioId={studioId} />
        )}
        {isPartner && tab === "week" && home && (
          <div className="flex h-[560px] flex-col xl:hidden"><SmsPanel studioId={studioId} initial={home.sms} onChange={() => load()} /></div>
        )}
      </main>
    </MemberFrame>
  );
}

const card = "rounded-[32px] border border-hairline bg-surface";

function SectionTitle({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div><h2 className="t-h2">{title}</h2>{sub && <p className="mt-1 t-lead">{sub}</p>}</div>
      {action}
    </div>
  );
}

// ---------------- This week ----------------

function ThisWeek({ home, reload, category }: { home: Home; reload: (regenerate?: boolean) => void; category: string }) {
  const order = { fill: 0, create: 1, shift: 2 };
  const recs = [...home.recommendations].sort((a, b) => order[a.type] - order[b.type]);

  return (
    <>
      <section className="flex flex-col gap-6">
        <SectionTitle title={`This week at ${home.studio.name}`} sub="Recommended by your Open Seats agent"
          action={<button onClick={() => reload(true)} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-secondary px-5 text-[16px] text-ink hover:bg-secondary-hover"><IconSpark size={18} />Re-run forecast</button>} />

        <div className={`mo-slide-up flex items-stretch overflow-hidden ${card}`}>
          <div className="flex flex-1 flex-col gap-2 p-7">
            <span className="text-ink"><IconBell size={24} /></span>
            <p className="mt-2 text-[20px] font-[460] leading-[1.3] tracking-[-0.3px] text-ink">
              <span className="tabular-nums">{usd(home.expiringBiltCashUsd)}</span> of Bilt Cash expires within a mile of you in the next 30 days.
            </p>
            <p className="t-body text-muted">Aggregated member signals only, each group 10+ members. No member identities.</p>
            <div className="mt-1"><Simulated what="Simulated demand signals" /></div>
          </div>
          <ClassTile category={category} label={false} className="hidden w-[200px] shrink-0 sm:block" />
        </div>

        <p className="t-small text-muted">Forecasts and rules run in code; {home.claudeEnabled ? "Claude writes the wording." : "template wording (no ANTHROPIC_API_KEY set)."}</p>
        {recs.length === 0 && <p className={`${card} p-6 t-body text-muted`}>No recommendations right now. Everything is on pace.</p>}
        {recs.map((r, i) => <div key={r.id} className="mo-slide-up" style={{ "--i": i } as React.CSSProperties}><RecCard rec={r} onDone={() => reload()} /></div>)}
      </section>

      <section className="flex flex-col gap-5">
        <SectionTitle title="Live on Open Seats" sub="Seats members can book now, at the price you locked" />
        {home.listings.length === 0 ? (
          <p className="t-body text-muted">Nothing posted yet. Approve a recommendation to post seats.</p>
        ) : (
          <div className="flex flex-col">
            {home.listings.map((l) => (
              <div key={l.id} className="flex items-center gap-5 border-b border-hairline py-5 last:border-b-0">
                <ClassTile category={category} label={false} className="h-[72px] w-[96px] shrink-0 rounded-2xl" />
                <div className="min-w-0 flex-1">
                  <p className="text-[18px] font-[460] tracking-[-0.2px] text-ink">{l.session.title}</p>
                  <p className="t-body text-muted">{whenLabel(l.session.startsAt)} · {l.seatsPosted - l.seats} of {l.seatsPosted} filled · {l.status}</p>
                </div>
                <span className="inline-flex h-10 items-center rounded-full bg-secondary px-4 text-[15px] tabular-nums text-ink">{pts(l.pointsPrice)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function RecCard({ rec, onDone }: { rec: Rec; onDone: () => void }) {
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
    <article className={`lift ${card} p-7`}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className={`inline-flex h-8 items-center rounded-full px-3.5 text-[14px] font-[460] ${rec.type === "fill" ? "bg-primary text-on-primary" : "bg-secondary text-ink"}`}>{TYPE_LABEL[rec.type]}</span>
        <span className="t-small text-muted">Est. +{usd(rec.estimatedImpactUsd)}{rec.phrasedBy === "claude" ? " · worded by Claude" : ""}</span>
        {!pending && <span className="ml-auto"><Badge tone="positive">{rec.status}{rec.decidedVia === "sms" ? " by text" : ""}</Badge></span>}
      </div>
      <h3 className="text-[20px] font-[460] leading-[1.35] tracking-[-0.3px] text-ink">{rec.reasoning}</h3>
      <p className="t-blurb mt-3 text-muted">Why: {rec.topReason}.</p>

      {editing && pending && (
        <div className="mt-5 grid grid-cols-2 gap-4 rounded-[24px] bg-secondary p-5">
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
              <Button size="lg" variant="secondary" disabled={busy} onClick={() => setEditing(true)}>Edit</Button>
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

// ---------------- Results ----------------

type ResultsData = {
  week: { seatsFilled: number; revenueUsd: number; newCustomers: number; returningCustomers: number; repeatVisitors: number };
  latest: { pricePaid: number; isNewCustomer: boolean; paidWith: string; createdAt: string; mode: string } | null;
  fillBefore: { weekStart: string; fillPct: number }[];
  listings: { title: string; startsAt: string; fillPct: number; seatsFilled: number; seatsPosted: number }[];
  slot: { title: string; weeks: { label: string; fillPct: number }[]; currentPct: number; projectedPct: number } | null;
};

function Results({ studioId }: { studioId: string }) {
  const [d, setD] = useState<ResultsData | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch(`/api/partner/${studioId}/results`).then((r) => r.json()).then((x) => alive && setD(x));
    load();
    const t = setInterval(load, 8000); // local db only, cheap
    return () => { alive = false; clearInterval(t); };
  }, [studioId]);
  if (!d) return <p className="t-body text-muted">Loading results…</p>;
  const w = d.week;
  const avgBefore = d.fillBefore.length ? Math.round(d.fillBefore.reduce((a, x) => a + x.fillPct, 0) / d.fillBefore.length) : 0;

  const when = d.latest && new Date(d.latest.createdAt).toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", month: "short", day: "numeric" });

  return (
    <section className="flex flex-col gap-6">
      <SectionTitle title="Results" sub="What Open Seats brought in over the last 7 days" />
      {d.latest && (
        <div className={`mo-slide-up ${card} flex flex-col gap-3 p-7`}>
          <p className="flex items-center gap-2 t-small text-muted"><IconBell size={16} />Latest Open Seats booking · {when}</p>
          <p className="t-h2">1 seat filled, <span className="tabular-nums">{usd(d.latest.pricePaid)}</span>, {d.latest.isNewCustomer ? "new customer" : "returning customer"}.</p>
          <p className="t-body text-muted">
            Paid through Bilt Checkout{d.latest.mode === "bilt-staging" ? " (staging)" : d.latest.mode === "simulated" ? " (simulated: no staging credentials)" : " (seeded)"}. Member identity stays hashed.
          </p>
        </div>
      )}

      <div className={`${card} grid grid-cols-2 gap-6 p-7 md:grid-cols-5`}>
        <Stat label="Seats filled (7 days)" value={w.seatsFilled} />
        <Stat label="Revenue recovered" value={usd(w.revenueUsd)} />
        <Stat label="New customers" value={w.newCustomers} />
        <Stat label="Returning" value={w.returningCustomers} />
        <Stat label="Repeat visitors" value={w.repeatVisitors} sub="2+ Open Seats bookings" />
      </div>

      <div className={`${card} p-7`}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="text-[20px] font-[460] tracking-[-0.3px] text-ink">Fill rate, before and after Open Seats</h3>
          <Simulated what="Seeded history" />
        </div>
        {d.slot ? <FillChart slot={d.slot} /> : <p className="t-body text-muted">Post seats to see before and after for that class. Studio-wide weekly fill averaged {avgBefore}% over the last 6 weeks.</p>}
      </div>
    </section>
  );
}

function FillChart({ slot }: { slot: NonNullable<ResultsData["slot"]> }) {
  const bars = [
    ...slot.weeks.map((w) => ({ label: w.label, pct: w.fillPct, kind: "before" as const })),
    { label: "This week", pct: slot.currentPct, kind: "after" as const },
  ];
  const avg = slot.weeks.length ? Math.round(slot.weeks.reduce((a, w) => a + w.fillPct, 0) / slot.weeks.length) : 0;
  const H = 180, W = 72;
  const y = (p: number) => H - (p / 100) * H + 8;
  return (
    <div>
      <p className="mb-3 t-small text-muted">{slot.title}: same weekly class, before Open Seats and this week with Open Seats seats posted.</p>
      <svg viewBox={`0 0 ${bars.length * W + 48} ${H + 40}`} className="w-full max-w-3xl" role="img" aria-label={`${slot.title} fill rate by week`}>
        {[0, 50, 100].map((g) => (
          <g key={g}>
            <line x1={32} x2={bars.length * W + 48} y1={y(g)} y2={y(g)} stroke="#e2e4e6" />
            <text x={0} y={y(g) + 4} fontSize={11} fill="#717171">{g}%</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = 40 + i * W, w = W - 24;
          const last = b.kind === "after";
          return (
            <g key={i}>
              {last && slot.projectedPct > b.pct && (
                <rect x={x} y={y(slot.projectedPct)} width={w} height={y(b.pct) - y(slot.projectedPct)} rx={8} fill="none" stroke="#202223" strokeDasharray="4 3" />
              )}
              <rect x={x} y={y(b.pct)} width={w} height={H + 8 - y(b.pct)} rx={8} fill={last ? "#202223" : "#ced0d2"} />
              <text x={x + w / 2} y={(last ? Math.min(y(b.pct), y(slot.projectedPct)) : y(b.pct)) - 6} fontSize={11} textAnchor="middle" fill="#202223">
                {last && slot.projectedPct > b.pct ? `${b.pct}% → ${slot.projectedPct}%` : `${b.pct}%`}
              </text>
              <text x={x + w / 2} y={H + 26} fontSize={10} textAnchor="middle" fill="#717171">{b.label}</text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 t-label text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-secondary-active" />Before (avg {avg}%)</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" />Booked now</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-primary" />If all posted seats fill</span>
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
