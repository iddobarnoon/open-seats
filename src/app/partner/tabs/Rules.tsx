"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconClose, IconPlus } from "@/components/icons";
import { DAY_NAMES, hourLabel, usd, whenLabel } from "@/lib/time";
import { card, CardTitle, INK, Legend, SectionTitle, SOFT } from "../kit";
import type { RulesView, PreviewClass } from "@/lib/offering";
import type { Rules } from "@/lib/pricing";

const OLIVE = "#6e7024", RUST = "#a65b2a", BLUE = "#3f6b8a";
const WINDOWS = [6, 12, 24, 48, 72];
const BONUSES = [0, 0.05, 0.1, 0.15, 0.2];
const VERDICT = {
  competitive: { label: "In range", color: OLIVE },
  above: { label: "Above ClassPass", color: RUST },
  below: { label: "Below ClassPass", color: BLUE },
} as const;

export default function OfferingRules({ studioId }: { studioId: string }) {
  const [view, setView] = useState<RulesView | null>(null);
  const [saved, setSaved] = useState<Rules | null>(null);
  const [draft, setDraft] = useState<Rules | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetch(`/api/partner/${studioId}/rules`).then((r) => r.json()).then((v: RulesView) => { setView(v); setSaved(v.rules); setDraft(v.rules); });
  }, [studioId]);

  // Preview draft rules as they change (not saved).
  function change(next: Rules) {
    setDraft(next); setState("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/partner/${studioId}/rules`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
      const j = await r.json();
      if (r.ok) { setView(j); setErr(null); } else setErr(j.error);
    }, 250);
  }
  async function save() {
    if (!draft) return;
    setState("saving");
    const r = await fetch(`/api/partner/${studioId}/rules`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error); setState("idle"); return; }
    setView(j); setSaved(j.rules); setDraft(j.rules); setErr(null); setState("saved");
  }

  if (!view || !draft || !saved) return <p className="t-body text-muted">Loading your rules…</p>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const pv = view.pointValueUsd;

  return (
    <section className="flex flex-col gap-8">
      <SectionTitle
        title="Offering rules"
        sub="Set once. Empty seats are priced inside these limits: cheaper as class gets close, never below your floor."
        action={
          <div className="flex items-center gap-3">
            {state === "saved" && !dirty && <Badge tone="positive">Saved</Badge>}
            {dirty && <Button size="lg" variant="secondary" onClick={() => change(saved)}>Reset</Button>}
            <Button size="lg" disabled={!dirty || state === "saving"} onClick={save}>{state === "saving" ? "Saving…" : "Save rules"}</Button>
          </div>
        }
      />
      {err && <p className="t-body text-warning">{err}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <div className={`${card} flex flex-col p-7`}>
          <Rule label="Floor price" hint="Lowest a seat can go">
            <div className="flex items-center gap-3">
              <label className="flex h-11 items-center gap-1 rounded-full border border-hairline px-4">
                <span className="text-muted">$</span>
                <input aria-label="Floor price in dollars" type="number" min={5} step={1} value={Math.round(draft.floorPoints * pv)}
                  onChange={(e) => change({ ...draft, floorPoints: Math.round(Number(e.target.value) / pv / 100) * 100 })}
                  className="w-16 bg-transparent text-[16px] tabular-nums text-ink outline-none" />
              </label>
              <span className="t-small text-muted">{draft.floorPoints.toLocaleString()} pts</span>
            </div>
          </Rule>
          <Rule label="Release window" hint="Seats go on sale this long before class">
            <Pills options={WINDOWS} value={draft.releaseWindowHours} format={(h) => `${h}h`} onPick={(h) => change({ ...draft, releaseWindowHours: h })} />
          </Rule>
          <Rule label="Max seats per class" hint="Never more than this at the Open Seats price">
            <div className="flex items-center gap-2">
              <StepBtn label="Fewer seats" onClick={() => change({ ...draft, maxSeats: Math.max(1, draft.maxSeats - 1) })}>−</StepBtn>
              <span className="w-8 text-center t-mono text-[20px] text-ink">{draft.maxSeats}</span>
              <StepBtn label="More seats" onClick={() => change({ ...draft, maxSeats: Math.min(20, draft.maxSeats + 1) })}>+</StepBtn>
            </div>
          </Rule>
          <Rule label="Bilt Cash bonus on slow slots" hint="Back to the member when a class is under half full or weekday daytime">
            <Pills options={BONUSES} value={draft.slowSlotBonusPct} format={(b) => (b ? `${Math.round(b * 100)}%` : "Off")} onPick={(b) => change({ ...draft, slowSlotBonusPct: b })} />
          </Rule>
          <Rule label="Never release" hint="Times you never discount" last>
            <NeverRelease value={draft.neverRelease} onChange={(nr) => change({ ...draft, neverRelease: nr })} />
          </Rule>
        </div>

        <div className="flex flex-col gap-6">
          {view.curve && <CurveCard curve={view.curve} rules={draft} />}
          <div className={`${card} grid grid-cols-3 gap-4 p-6`}>
            <Count n={view.summary.onSale} label="on sale now" />
            <Count n={view.summary.competitive} label="priced in ClassPass range" color={OLIVE} />
            <Count n={view.summary.bonusClasses} label="with a Bilt Cash bonus" />
          </div>
        </div>
      </div>

      <div className={`${card} p-7`}>
        <CardTitle right={<Simulated what="ClassPass rates simulated · String search not connected" />}>Your next classes under these rules</CardTitle>
        <div className="flex flex-col">
          {view.classes.map((c) => <ClassRow key={c.id} c={c} />)}
        </div>
      </div>
    </section>
  );
}

function Rule({ label, hint, children, last }: { label: string; hint: string; children: ReactNode; last?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-4 py-5 first:pt-0 ${last ? "pb-0" : "border-b border-hairline"}`}>
      <div className="min-w-[180px] flex-1">
        <p className="text-[17px] font-[460] text-ink">{label}</p>
        <p className="t-small text-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function Pills<T extends number>({ options, value, format, onPick }: { options: T[]; value: number; format: (v: T) => string; onPick: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o} onClick={() => onPick(o)} aria-pressed={o === value}
          className={`h-9 min-w-12 rounded-full px-3 text-[15px] tabular-nums ${o === value ? "bg-primary text-on-primary" : "bg-secondary text-ink hover:bg-secondary-hover"}`}>
          {format(o)}
        </button>
      ))}
    </div>
  );
}

function StepBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button aria-label={label} onClick={onClick} className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-[20px] text-ink hover:bg-secondary-hover">{children}</button>;
}

const SHORT_DAY = DAY_NAMES.map((d) => d.slice(0, 3));
function NeverRelease({ value, onChange }: { value: Rules["neverRelease"]; onChange: (v: Rules["neverRelease"]) => void }) {
  const [adding, setAdding] = useState(false);
  const [row, setRow] = useState({ dow: 6, startHour: 9, endHour: 12 });
  const sel = "h-9 rounded-full border border-hairline bg-surface px-3 text-[15px] text-ink";
  return (
    <div className="flex w-full flex-col items-start gap-2">
      <div className="flex flex-wrap gap-1.5">
        {value.length === 0 && !adding && <span className="t-small text-muted">None</span>}
        {value.map((b, i) => (
          <span key={i} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-secondary pl-3.5 pr-1.5 text-[15px] text-ink">
            {SHORT_DAY[b.dow]} {hourLabel(b.startHour)}–{hourLabel(b.endHour)}
            <button aria-label={`Remove ${DAY_NAMES[b.dow]} ${hourLabel(b.startHour)}`} onClick={() => onChange(value.filter((_, k) => k !== i))}
              className="grid h-6 w-6 place-items-center rounded-full hover:bg-secondary-hover"><IconClose size={14} /></button>
          </span>
        ))}
        {!adding && (
          <button onClick={() => setAdding(true)} className="inline-flex h-9 items-center gap-1 rounded-full border border-hairline px-3 text-[15px] text-ink hover:bg-secondary">
            <IconPlus size={14} />Add
          </button>
        )}
      </div>
      {adding && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Day" className={sel} value={row.dow} onChange={(e) => setRow({ ...row, dow: Number(e.target.value) })}>
            {SHORT_DAY.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
          <select aria-label="From" className={sel} value={row.startHour} onChange={(e) => setRow({ ...row, startHour: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select>
          <span className="t-small text-muted">to</span>
          <select aria-label="To" className={sel} value={row.endHour} onChange={(e) => setRow({ ...row, endHour: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => <option key={h} value={h}>{h === 24 ? "midnight" : hourLabel(h)}</option>)}
          </select>
          <Button disabled={row.startHour >= row.endHour} onClick={() => { onChange([...value, row]); setAdding(false); }}>Add</Button>
          <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
        </div>
      )}
    </div>
  );
}

function Count({ n, label, color = INK }: { n: number; label: string; color?: string }) {
  return (
    <div>
      <p className="t-mono text-[32px] leading-none" style={{ color }}>{n}</p>
      <p className="mt-1 t-small text-muted">{label}</p>
    </div>
  );
}

function CurveCard({ curve, rules }: { curve: NonNullable<RulesView["curve"]>; rules: Rules }) {
  const W = 520, H = 210, padL = 44, padR = 12, padT = 16, padB = 34;
  const ys = [curve.cashPrice, curve.market.lowUsd, curve.market.highUsd, ...curve.points.map((p) => p.usd)];
  const lo = Math.floor((Math.min(...ys) - 4) / 5) * 5, hi = Math.ceil((Math.max(...ys) + 2) / 5) * 5;
  const x = (h: number) => padL + (1 - h / rules.releaseWindowHours) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = curve.points.map((p, i) => `${i ? "L" : "M"}${x(p.hoursLeft).toFixed(1)},${y(p.usd).toFixed(1)}`).join("");
  const floorUsd = curve.points[curve.points.length - 1].usd;
  const ticks = [hi, Math.round((hi + lo) / 2), lo];
  return (
    <div className={`${card} p-6`}>
      <CardTitle right={<span className="t-small text-muted">{curve.title}, drop-in {usd(curve.cashPrice)}</span>}>How a seat is priced</CardTitle>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Price falls from ${usd(curve.points[0].usd)} at release to ${usd(floorUsd)} at class time`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#e2e4e6" />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#717171">${t}</text>
          </g>
        ))}
        <rect x={padL} width={W - padL - padR} y={y(curve.market.highUsd)} height={Math.max(2, y(curve.market.lowUsd) - y(curve.market.highUsd))} fill={OLIVE} opacity="0.14" />
        <line x1={padL} x2={W - padR} y1={y(curve.cashPrice)} y2={y(curve.cashPrice)} stroke={SOFT} strokeWidth="2" strokeDasharray="5 5" />
        <path d={path} fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <circle cx={x(curve.points[0].hoursLeft)} cy={y(curve.points[0].usd)} r="5" fill={INK} />
        <circle cx={x(0)} cy={y(floorUsd)} r="5" fill={INK} />
        <text x={x(curve.points[0].hoursLeft) + 8} y={y(curve.points[0].usd) - 10} fontSize="13" fill={INK}>{usd(curve.points[0].usd)}</text>
        <text x={x(0) - 4} y={y(floorUsd) - 10} fontSize="13" fill={INK} textAnchor="end">{usd(floorUsd)}</text>
        <text x={padL} y={H - 10} fontSize="12" fill="#717171">Goes on sale · {rules.releaseWindowHours}h before</text>
        <text x={W - padR} y={H - 10} fontSize="12" fill="#717171" textAnchor="end">Class starts</text>
      </svg>
      <div className="mt-3">
        <Legend items={[
          { label: "Open Seats price", color: INK },
          { label: `ClassPass ${usd(curve.market.lowUsd)}–${usd(curve.market.highUsd)}`, color: "#c8cba0" },
          { label: "Drop-in", color: SOFT, dashed: true },
        ]} />
      </div>
    </div>
  );
}

function ClassRow({ c }: { c: PreviewClass }) {
  const q = c.quote;
  const status = c.live ? <Badge tone="positive">Live</Badge>
    : q.state === "on-sale" ? <Badge tone="dark">On sale now</Badge>
    : q.state === "never" ? <Badge>Never released</Badge>
    : <Badge>Opens in {q.opensInHours! >= 48 ? `${Math.round(q.opensInHours! / 24)}d` : `${q.opensInHours}h`}</Badge>;
  const v = c.verdict ? VERDICT[c.verdict] : null;
  const span = Math.max(q.usd, c.market.highUsd) * 1.1;
  return (
    <div className="grid grid-cols-[1.5fr_1fr_1.2fr_1.4fr] items-center gap-4 border-t border-hairline py-4 first:border-t-0">
      <div className="min-w-0">
        <p className="truncate text-[16px] text-ink">{c.title}</p>
        <p className="t-small text-muted">{whenLabel(c.startsAt)} · {c.booked}/{c.capacity} booked</p>
      </div>
      <div>{status}</div>
      <div>
        {q.state === "never" ? <span className="t-small text-muted">Full price only</span> : (
          <>
            <p className="t-mono text-[17px] text-ink">{usd(Math.round(q.usd))} <span className="t-small text-muted">· {q.points.toLocaleString()} pts</span></p>
            <p className="t-small text-muted">{q.offPct}% off · up to {c.seats} seats</p>
            {q.bonusPct > 0 && <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-[#e8f5ee] px-2 py-0.5 t-small text-positive">+{Math.round(q.bonusPct * 100)}% Bilt Cash back</span>}
          </>
        )}
      </div>
      <div>
        {v ? (
          <>
            <div className="relative h-2.5 rounded-full bg-secondary" aria-hidden>
              <span className="absolute top-0 h-2.5 rounded-full" style={{ left: `${(c.market.lowUsd / span) * 100}%`, width: `${((c.market.highUsd - c.market.lowUsd) / span) * 100}%`, background: "#c8cba0" }} />
              <span className="absolute -top-1 h-[18px] w-[3px] rounded-full" style={{ left: `${(q.usd / span) * 100}%`, background: INK }} />
            </div>
            <p className="mt-1.5 t-small"><span style={{ color: v.color }}>{v.label}</span> <span className="text-muted">· ClassPass {usd(c.market.lowUsd)}–{usd(c.market.highUsd)}</span></p>
          </>
        ) : <span className="t-small text-muted">—</span>}
      </div>
    </div>
  );
}
