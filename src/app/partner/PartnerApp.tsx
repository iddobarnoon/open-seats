"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Phone, Simulated, Stat, TopNav } from "@/components/ui";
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
  const current = studios.find((s) => s.id === studioId);

  useEffect(() => {
    fetch("/api/partner/studios").then((r) => r.json()).then((d) => setStudios(d.studios));
  }, []);

  const go = (id: string, t = tab) => router.push(`/partner${t === "results" ? "/results" : ""}?studio=${id}`);

  return (
    <>
      <TopNav app="Partner" links={[
        { href: `/partner?studio=${studioId}`, label: "This week", active: tab === "week" },
        { href: `/partner/results?studio=${studioId}`, label: "Results", active: tab === "results" },
      ]} cta={{ href: "/member", label: "Member app" }} />
      <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-10">
        <div className="mb-10 flex flex-wrap items-center gap-3">
          <label className="t-label text-muted" htmlFor="studio">Studio</label>
          <select id="studio" value={studioId} onChange={(e) => go(e.target.value)}
            className="h-[42px] rounded-full bg-surface px-5 t-body text-ink-body shadow-nav outline-none">
            {studios.map((s) => (
              <option key={s.id} value={s.id}>{s.name}{s.isBiltPartner ? "" : " (not a partner)"}</option>
            ))}
          </select>
          {current && (current.isBiltPartner ? <Badge tone="dark">Bilt partner</Badge> : <Badge>Not a partner yet</Badge>)}
          <Simulated what="Simulated studio data" />
        </div>
        {current && !current.isBiltPartner ? (
          <AcquisitionPreview studioId={studioId} />
        ) : tab === "week" ? (
          <ThisWeek studioId={studioId} />
        ) : (
          <Results studioId={studioId} />
        )}
      </main>
    </>
  );
}

// ---------------- This week ----------------

function ThisWeek({ studioId }: { studioId: string }) {
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async (regenerate = false) => {
    const r = await fetch(`/api/partner/${studioId}${regenerate ? "?regenerate=1" : ""}`);
    if (!r.ok) { setError("Could not load this studio"); return; }
    setHome(await r.json());
  }, [studioId]);
  useEffect(() => { setHome(null); load(); }, [load]);

  if (error) return <p className="t-body text-warning">{error}</p>;
  if (!home) return <p className="t-body text-muted">Running the forecast…</p>;

  const order = { fill: 0, create: 1, shift: 2 };
  const recs = [...home.recommendations].sort((a, b) => order[a.type] - order[b.type]);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-8">
        <section className="mo-slide-up relative isolate overflow-hidden rounded-[var(--radius-hero)] bg-primary p-10 text-on-primary shadow-float">
          <div aria-hidden className="sheen pointer-events-none absolute inset-0 -z-10" />
          <p className="t-label opacity-70">Demand near {home.studio.name}</p>
          <p className="t-h1 mt-3 max-w-xl">
            <span className="t-mono">{usd(home.expiringBiltCashUsd)}</span> of Bilt Cash expires within a mile of you in the next 30 days.
          </p>
          <p className="t-small mt-4 opacity-70">
            Aggregated member signals only, each group 10+ members. No member identities.
          </p>
          <div className="mt-3"><Simulated what="Simulated demand signals" /></div>
        </section>

        <div className="flex items-end justify-between">
          <div>
            <h2 className="t-h1">This week</h2>
            <p className="t-small text-muted">Forecasts and rules run in code; {home.claudeEnabled ? "Claude writes the wording." : "template wording (no ANTHROPIC_API_KEY set)."}</p>
          </div>
          <Button variant="ghost" onClick={() => load(true)}>Re-run forecast</Button>
        </div>

        {recs.length === 0 && <Card className="p-6 t-body text-muted">No recommendations right now. Everything is on pace.</Card>}
        {recs.map((r, i) => <div key={r.id} className="mo-slide-up" style={{ "--i": i } as React.CSSProperties}><RecCard rec={r} onDone={() => load()} /></div>)}

        <section>
          <h3 className="t-h3 mb-3">Live Open Seats listings</h3>
          {home.listings.length === 0 ? (
            <p className="t-small text-muted">Nothing posted yet. Approve a recommendation to post seats.</p>
          ) : (
            <Card className="divide-y divide-hairline">
              {home.listings.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div>
                    <p className="t-body">{l.session.title}</p>
                    <p className="t-label text-muted">{whenLabel(l.session.startsAt)} · price locked until class</p>
                  </div>
                  <div className="text-right">
                    <p className="t-mono t-small">{pts(l.pointsPrice)}</p>
                    <p className="t-label text-muted">{l.seatsPosted - l.seats} of {l.seatsPosted} filled · {l.status}</p>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="t-h3">Approve by text</h3>
          <Simulated what="Simulated SMS" />
        </div>
        <SmsPanel studioId={studioId} initial={home.sms} onChange={() => load()} />
        <p className="t-label text-muted">
          Reply YES, EDIT &lt;seats&gt; &lt;pts&gt;, or SKIP. The same handler would take a String or Twilio webhook.
        </p>
      </aside>
    </div>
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

  return (
    <Card className="p-8">
      <div className="mb-3 flex items-center gap-2">
        <Badge tone={rec.type === "fill" ? "dark" : "neutral"}>{TYPE_LABEL[rec.type]}</Badge>
        <span className="t-label text-muted">Est. +{usd(rec.estimatedImpactUsd)}</span>
        {rec.phrasedBy === "claude" && <span className="t-label text-muted">· worded by Claude</span>}
        {!pending && (
          <span className="ml-auto"><Badge tone="positive">{rec.status}{rec.decidedVia === "sms" ? " by text" : ""}</Badge></span>
        )}
      </div>
      <p className="t-h2">{rec.reasoning}</p>
      <p className="t-small mt-2 text-muted">Why: {rec.topReason}.</p>

      {editing && pending && (
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-[var(--radius-inset)] bg-page border border-hairline p-5">
          <label className="flex flex-col gap-1 t-label">
            Seats (max {p.maxSeats})
            <input type="number" min={1} max={Number(p.maxSeats)} value={seats} onChange={(e) => setSeats(Number(e.target.value))}
              className="h-[42px] rounded-full border border-hairline bg-surface px-4 t-mono t-small" />
          </label>
          <label className="flex flex-col gap-1 t-label">
            Points price ({Number(p.minPointsPrice).toLocaleString()}–{Number(p.maxPointsPrice).toLocaleString()})
            <input type="number" step={100} min={Number(p.minPointsPrice)} max={Number(p.maxPointsPrice)} value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="h-[42px] rounded-full border border-hairline bg-surface px-4 t-mono t-small" />
          </label>
          <p className="col-span-2 t-label text-muted">Guardrails: your max discounted seats per class and your points floor.</p>
        </div>
      )}
      {err && <p className="mt-3 t-small text-warning">{err}</p>}

      {pending && (
        <div className="mt-5 flex flex-wrap gap-2">
          {editing ? (
            <>
              <Button disabled={busy} onClick={() => decide("approve", true)}>Save and post</Button>
              <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
            </>
          ) : (
            <>
              <Button disabled={busy} onClick={() => decide("approve")}>Approve</Button>
              <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>Edit</Button>
              <Button variant="ghost" disabled={busy} onClick={() => decide("skip")}>Skip</Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function SmsPanel({ studioId, initial, onChange }: { studioId: string; initial: Sms[]; onChange: () => void }) {
  const [sms, setSms] = useState(initial);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { setSms(initial); }, [initial]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [sms]);

  async function send() {
    if (!text.trim()) return;
    const body = text;
    setText("");
    setSms((s) => [...s, { id: "tmp", direction: "in", body, createdAt: new Date().toISOString() }]);
    const r = await fetch("/api/sms/inbound", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ studioId, body }) });
    const d = await r.json();
    setSms(d.sms);
    onChange();
  }

  return (
    <Phone title="Open Seats">
      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {sms.length === 0 && <p className="pt-10 text-center t-label text-muted">No texts yet.</p>}
        {sms.map((m) => (
          <div key={m.id} className={`flex ${m.direction === "in" ? "justify-end" : "justify-start"}`}>
            <p className={`max-w-[85%] rounded-2xl px-3 py-2 t-small ${m.direction === "in" ? "bg-primary text-on-primary" : "bg-secondary"}`}>{m.body}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="flex gap-2 border-t border-hairline p-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Text message"
          className="h-9 flex-1 rounded-full bg-secondary px-4 t-small outline-none" aria-label="Reply" />
        <Button type="submit" className="h-9">Send</Button>
      </form>
    </Phone>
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

  return (
    <div className="flex flex-col gap-8">
      {d.latest && (
        <section className="mo-slide-up relative isolate overflow-hidden rounded-[var(--radius-hero)] bg-primary p-10 text-on-primary shadow-float">
          <div aria-hidden className="sheen pointer-events-none absolute inset-0 -z-10" />
          <p className="t-label opacity-70">Latest Open Seats booking · {new Date(d.latest.createdAt).toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", month: "short", day: "numeric" })}</p>
          <p className="t-h1 mt-3">
            1 seat filled, <span className="t-mono">{usd(d.latest.pricePaid)}</span>, {d.latest.isNewCustomer ? "new customer" : "returning customer"}.
          </p>
          <p className="t-small mt-3 opacity-70">
            Paid through Bilt Checkout{d.latest.mode === "bilt-staging" ? " (staging)" : d.latest.mode === "simulated" ? " (simulated: no staging credentials)" : " (seeded)"}. Member identity stays hashed.
          </p>
        </section>
      )}

      <Card className="grid grid-cols-2 gap-6 p-6 md:grid-cols-5">
        <Stat label="Seats filled (7 days)" value={w.seatsFilled} />
        <Stat label="Revenue recovered" value={usd(w.revenueUsd)} />
        <Stat label="New customers" value={w.newCustomers} />
        <Stat label="Returning" value={w.returningCustomers} />
        <Stat label="Repeat visitors" value={w.repeatVisitors} sub="2+ Open Seats bookings" />
      </Card>

      <Card className="p-8">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="t-h3">Fill rate, before and after Open Seats</h3>
          <Simulated what="Seeded history" />
        </div>
        {d.slot ? <FillChart slot={d.slot} /> : <p className="t-small text-muted">Post seats to see before and after for that class. Studio-wide weekly fill averaged {avgBefore}% over the last 6 weeks.</p>}
      </Card>
    </div>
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

function AcquisitionPreview({ studioId }: { studioId: string }) {
  const [d, setD] = useState<Preview | null>(null);
  useEffect(() => { fetch(`/api/partner/${studioId}/preview`).then((r) => r.json()).then(setD); }, [studioId]);
  if (!d) return <p className="t-body text-muted">Loading…</p>;
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-8">
        <p className="t-small text-muted">Outreach preview: what {d.studio.name} would see before joining. Aggregated counts only.</p>
        <section className="mo-slide-up relative isolate overflow-hidden rounded-[var(--radius-hero)] bg-primary p-10 text-on-primary shadow-float">
          <div aria-hidden className="sheen pointer-events-none absolute inset-0 -z-10" />
          <p className="t-label opacity-70">For {d.studio.name}</p>
          {d.aggregate ? (
            <p className="t-h1 mt-3"><span className="t-mono">{d.aggregate.memberCount}</span> Bilt members booked you this quarter.</p>
          ) : (
            <p className="t-h1 mt-3">Bilt members are booking studios like yours nearby.</p>
          )}
          <p className="t-body mt-4 opacity-80">As a partner you&apos;d get demand insights and fill tools: post open seats at a locked points price, approve by text, and see who came back.</p>
        </section>
        <Card className="grid grid-cols-2 gap-6 p-6 md:grid-cols-4">
          <Stat label={`Member visits (${d.aggregate?.quarter ?? "quarter"})`} value={d.aggregate?.visitCount ?? "—"} />
          <Stat label="Card spend at your studio" value={d.aggregate ? usd(d.aggregate.spendUsd) : "—"} />
          <Stat label="Bilt Cash expiring within 1 mi" value={usd(d.expiringBiltCashUsd)} sub="next 30 days" />
          <Stat label="Unsold seats, next 2 weeks" value={d.openSeatsNext2Weeks} sub={`~${usd(d.potentialUsd)} if 1 in 4 fill`} />
        </Card>
        <div className="flex gap-2"><Simulated what="Simulated card-spend aggregate" /><Simulated what="Simulated schedule" /></div>
      </div>
      <aside>
        <Phone title="Bilt for Business">
          <div className="space-y-2 px-3 py-3">
            <p className="max-w-[85%] rounded-2xl bg-secondary px-3 py-2 t-small">
              Hi from Bilt. {d.aggregate ? `${d.aggregate.memberCount} Bilt members` : "Bilt members"} visited {d.studio.name} this quarter.
              Want to fill your open seats with them at about {d.samplePointsPrice.toLocaleString()} pts ({usd(d.samplePriceUsd)}) a seat? Works with {d.studio.bookingTool}. Reply JOIN to learn more.
            </p>
          </div>
        </Phone>
      </aside>
    </div>
  );
}
