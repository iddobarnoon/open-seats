"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconChevron, IconClose, IconPlus, IconSpark } from "@/components/icons";
import { DAY_NAMES, hourLabel, usd } from "@/lib/time";
import { card, CardTitle, INK, Legend, SectionTitle, SOFT } from "../kit";
import type { RulesView, Suggestion } from "@/lib/offering";
import type { Rules, WeeklySlot } from "@/lib/pricing";

const OLIVE = "#6e7024";
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const SHORT_DAY = DAY_NAMES.map((d) => d.slice(0, 3));

type Draft = { rules: Rules; slots: string[] };
const same = (a: Draft, b: Draft) =>
  JSON.stringify(a.rules) === JSON.stringify(b.rules) && [...a.slots].sort().join() === [...b.slots].sort().join();

/** Where the owner manages Open Seats: which weekly classes are on it, and the rules that price them. */
export default function OpenSeats({ studioId }: { studioId: string }) {
  const [view, setView] = useState<RulesView | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetch(`/api/partner/${studioId}/open-seats`).then((r) => r.json()).then((v: RulesView) => {
      const d = { rules: v.rules, slots: v.offered };
      setView(v); setSaved(d); setDraft(d);
    });
  }, [studioId]);

  // Preview the draft as it changes (not saved).
  function change(next: Draft) {
    setDraft(next); setState("idle");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/partner/${studioId}/open-seats`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
      const j = await r.json();
      if (r.ok) { setView(j); setErr(null); } else setErr(j.error);
    }, 250);
  }
  async function save() {
    if (!draft) return;
    setState("saving");
    const r = await fetch(`/api/partner/${studioId}/open-seats`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error); setState("idle"); return; }
    const d = { rules: j.rules, slots: j.offered };
    setView(j); setSaved(d); setDraft(d); setErr(null); setState("saved");
  }

  if (!view || !draft || !saved) return <p className="t-body text-muted">Loading Open Seats…</p>;
  const dirty = !same(draft, saved);
  const setRules = (rules: Rules) => change({ ...draft, rules });

  return (
    <section className="flex flex-col gap-8">
      <SectionTitle
        eyebrow="Open Seats"
        title="Manage Open Seats"
        sub="Pick the classes you want filled and set your rules once. Open Seats prices every empty seat inside them, every week."
        action={
          <div className="flex items-center gap-3">
            {state === "saved" && !dirty && <Badge tone="positive">Saved</Badge>}
            {dirty && <Button size="lg" variant="secondary" onClick={() => change(saved)}>Reset</Button>}
            <Button size="lg" disabled={!dirty || state === "saving"} onClick={save}>{state === "saving" ? "Saving…" : "Save changes"}</Button>
          </div>
        }
      />
      {err && <p className="t-body text-warning">{err}</p>}

      <WeekCard week={view.week} draft={draft} onChange={change} />

      <div className={`${card} @container p-5 sm:p-7`}>
        <CardTitle right={<span className="t-small text-muted">Set once. Applies to every class you pick.</span>}>Your rules</CardTitle>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col">
            <Rule label="Floor price" hint="Lowest a seat can go">
              <label className="flex h-11 items-center gap-1 rounded-full border border-hairline px-4">
                <span className="t-body text-muted">$</span>
                <input aria-label="Floor price in dollars" type="number" min={5} step={1} value={Math.round(draft.rules.floorPoints * view.pointValueUsd)}
                  onChange={(e) => setRules({ ...draft.rules, floorPoints: Math.round(Number(e.target.value) / view.pointValueUsd / 100) * 100 })}
                  className="w-16 bg-transparent t-body tabular-nums text-ink outline-none" />
              </label>
            </Rule>
            <Rule label="Release window" hint="Seats go on sale this long before class"
              suggestion={<Suggest s={view.suggest.releaseWindowHours} current={draft.rules.releaseWindowHours} format={(h) => `${h}h`}
                onApply={(h) => setRules({ ...draft.rules, releaseWindowHours: h })} />}>
              <NumberField label="Release window in hours" unit="h" min={2} max={168} value={draft.rules.releaseWindowHours}
                onCommit={(h) => setRules({ ...draft.rules, releaseWindowHours: h })} />
            </Rule>
            <Rule label="Release below" hint="Only offer seats while a class is less full than this"
              suggestion={<Suggest s={view.suggest.releaseBelowPct} current={draft.rules.releaseBelowPct} format={(p) => `${Math.round(p * 100)}%`}
                onApply={(p) => setRules({ ...draft.rules, releaseBelowPct: p })} />}>
              <NumberField label="Release below, percent full" unit="%" min={30} max={100} value={Math.round(draft.rules.releaseBelowPct * 100)}
                onCommit={(p) => setRules({ ...draft.rules, releaseBelowPct: p / 100 })} />
            </Rule>
            <Rule label="Max seats per class" hint="Never more than this at the Open Seats price">
              <div className="flex items-center gap-2">
                <StepBtn label="Fewer seats" onClick={() => setRules({ ...draft.rules, maxSeats: Math.max(1, draft.rules.maxSeats - 1) })}>−</StepBtn>
                <span className="w-8 text-center t-mono t-h3 text-ink">{draft.rules.maxSeats}</span>
                <StepBtn label="More seats" onClick={() => setRules({ ...draft.rules, maxSeats: Math.min(20, draft.rules.maxSeats + 1) })}>+</StepBtn>
              </div>
            </Rule>
            <Rule label="Never release" hint="Times you never discount" last>
              <NeverRelease value={draft.rules.neverRelease} onChange={(nr) => setRules({ ...draft.rules, neverRelease: nr })} />
            </Rule>
          </div>
          {view.curve && <Curve curve={view.curve} rules={draft.rules} />}
        </div>
      </div>
    </section>
  );
}

// ---- Your week: off-peak days and the classes on Open Seats -------------------------------

function blocked(rules: Rules, s: WeeklySlot) {
  return rules.neverRelease.some((b) => b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour);
}

function WeekCard({ week, draft, onChange }: { week: WeeklySlot[]; draft: Draft; onChange: (d: Draft) => void }) {
  const picked = new Set(draft.slots);
  const days = WEEK.map((dow) => ({ dow, list: week.filter((s) => s.dow === dow) }));
  const offPeak = week.filter((s) => s.offPeak);
  const bestBets = week.filter((s) => s.bestBet);
  const isOn = (s: WeeklySlot) => picked.has(s.key) && !blocked(draft.rules, s);
  const live = week.filter(isOn).length;

  // Picking a class inside a never-release time takes that time off the never-release list.
  function pick(keys: string[]) {
    const add = week.filter((s) => keys.includes(s.key));
    const neverRelease = draft.rules.neverRelease.filter((b) => !add.some((s) => b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour));
    onChange({ rules: { ...draft.rules, neverRelease }, slots: [...new Set([...draft.slots, ...keys])] });
  }
  const toggle = (s: WeeklySlot) => isOn(s) ? onChange({ ...draft, slots: draft.slots.filter((k) => k !== s.key) }) : pick([s.key]);

  return (
    <div className={`${card} @container p-5 sm:p-7`}>
      <CardTitle right={<Simulated what="Simulated studio data" />}>Your week</CardTitle>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="t-body text-muted">
          <span className="tabular-nums text-ink">{live} of {week.length}</span> classes on Open Seats. Tap a class to add or remove it.
        </p>
        <div className="flex flex-wrap gap-2">
          {bestBets.length > 0 && (
            <Button disabled={bestBets.every(isOn)} onClick={() => pick(bestBets.map((s) => s.key))}>Pick best bets</Button>
          )}
          <Button variant="secondary" disabled={offPeak.every(isOn)} onClick={() => pick(offPeak.map((s) => s.key))}>
            Pick all off-peak
          </Button>
        </div>
      </div>
      {bestBets.length > 0 && (
        <p className="-mt-3 mb-6 flex items-center gap-2 t-small text-muted">
          <IconSpark size={14} className="shrink-0 text-[#6e7024]" />
          <span><span className="tabular-nums text-ink">{bestBets.length}</span> best bets: off-peak classes that usually finish under 40% full.</span>
        </p>
      )}

      <div className="flex flex-col gap-4 @3xl:grid @3xl:grid-cols-7 @3xl:gap-2">
        {days.map((d) => (
          <div key={d.dow} className="flex min-w-0 flex-col gap-2">
            <p className="t-small font-[460] text-ink">{SHORT_DAY[d.dow]}</p>
            {d.list.length === 0
              ? <p className="t-label text-muted">No classes</p>
              : (
                <div className="grid grid-cols-2 gap-2 @sm:grid-cols-3 @3xl:grid-cols-1">
                  {d.list.map((s) => <SlotTile key={s.key} s={s} on={isOn(s)} isBlocked={blocked(draft.rules, s)} onToggle={() => toggle(s)} />)}
                </div>
              )}
          </div>
        ))}
      </div>

      <div className="mt-6">
        <Legend items={[
          { label: "On Open Seats", color: INK },
          { label: "Off-peak", color: "#c9cc8f" },
          { label: "Best bet", color: OLIVE },
          { label: "Not on Open Seats", color: SOFT, dashed: true },
        ]} />
      </div>
    </div>
  );
}

/** One weekly class: time, title, how full the next one is. Same size everywhere. */
function SlotTile({ s, on, isBlocked, onToggle }: { s: WeeklySlot; on: boolean; isBlocked: boolean; onToggle: () => void }) {
  // Off-peak shows in both states: an olive ring when picked, an olive tint when not.
  const look = on
    ? `bg-primary text-on-primary ${s.offPeak ? "border-[#a9ad4f] ring-2 ring-[#a9ad4f] ring-inset" : "border-primary"}`
    : s.bestBet
      ? "border-[#a9ad4f] bg-[#e3e7b9] text-ink hover:bg-[#d9deaa]"
      : s.offPeak
        ? "border-[#c9cc8f] bg-[#eef0d8] text-ink hover:bg-[#e4e7c4]"
        : "border-dashed border-hairline bg-surface text-ink hover:bg-secondary";
  return (
    <button onClick={onToggle} aria-pressed={on}
      aria-label={`${s.title}, ${DAY_NAMES[s.dow]} ${hourLabel(s.hour)}${s.bestBet ? ", best bet" : s.offPeak ? ", off-peak" : ""}`}
      title={isBlocked && !on ? "In a never-release time. Picking it removes that time." : undefined}
      className={`flex h-[6.75rem] flex-col rounded-2xl border p-3 text-left transition-colors ${look}`}>
      <span className="flex w-full items-center justify-between gap-1">
        <span className="flex items-center gap-1 t-label tabular-nums">
          {hourLabel(s.hour)}
          {s.bestBet && <IconSpark size={12} className={on ? "text-[#c9cc8f]" : "text-[#6e7024]"} />}
        </span>
        <span aria-hidden className={`grid h-4 w-4 shrink-0 place-items-center rounded-full t-label ${on ? "bg-on-primary text-ink" : "border border-current opacity-40"}`}>{on ? "✓" : ""}</span>
      </span>
      <span className="mt-1 line-clamp-2 t-small font-[460] [overflow-wrap:break-word]">{s.title}</span>
      <span className={`mt-auto t-label tabular-nums ${on ? "opacity-80" : "text-muted"}`}>
        {s.currentFillPct == null ? "Not scheduled" : `${s.currentFillPct}% full`}
      </span>
    </button>
  );
}

// ---- Rules ---------------------------------------------------------------------------------

function Rule({ label, hint, children, suggestion, last }: { label: string; hint: string; children: ReactNode; suggestion?: ReactNode; last?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-5 first:pt-0 ${last ? "pb-0" : "border-b border-hairline"}`}>
      <div className="min-w-[180px] flex-1">
        <p className="t-body font-[460] text-ink">{label}</p>
        <p className="t-small text-muted">{hint}</p>
      </div>
      {children}
      {suggestion && <div className="basis-full">{suggestion}</div>}
    </div>
  );
}

/** A typed number with a unit. Keeps what the owner types; commits only values inside the limits. */
function NumberField({ label, unit, min, max, value, onCommit }: { label: string; unit: string; min: number; max: number; value: number; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : String(value);
  const n = Number(shown);
  const bad = shown.trim() === "" || !Number.isFinite(n) || n < min || n > max;
  return (
    <div className="flex flex-col items-end gap-1">
      <label className={`flex h-11 items-center gap-1 rounded-full border px-4 ${bad ? "border-warning" : "border-hairline"}`}>
        <input aria-label={label} aria-invalid={bad} inputMode="numeric" type="number" min={min} max={max} step={1} value={shown}
          onFocus={() => { setText(String(value)); setFocused(true); }} onBlur={() => setFocused(false)}
          onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() !== "" && v >= min && v <= max) onCommit(Math.round(v)); }}
          className="w-14 bg-transparent text-end t-body tabular-nums text-ink outline-none" />
        <span className="t-body text-muted">{unit}</span>
      </label>
      {bad && <span className="t-label text-warning">{min}–{max}{unit}</span>}
    </div>
  );
}

/** A suggestion drawn from the studio's own data, one tap to use. */
function Suggest({ s, current, format, onApply }: { s: Suggestion; current: number; format: (v: number) => string; onApply: (v: number) => void }) {
  const using = Math.abs(current - s.value) < 1e-6;
  return (
    <div className="rounded-2xl bg-secondary/60 px-4 py-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p className="flex items-center gap-2 t-small font-[460] text-ink">
          <IconSpark size={14} className="shrink-0 text-muted" />Suggested: {format(s.value)}
        </p>
        {using
          ? <Badge tone="positive">In use</Badge>
          : <Button variant="secondary" onClick={() => onApply(s.value)}>Use {format(s.value)}</Button>}
      </div>
      <p className="mt-1 max-w-[60ch] ps-[22px] t-small text-muted [text-wrap:pretty]">{s.why}</p>
    </div>
  );
}

function StepBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button aria-label={label} onClick={onClick} className="grid h-10 w-10 place-items-center rounded-full bg-secondary t-h3 text-ink hover:bg-secondary-hover">{children}</button>;
}

/** A select with its arrow drawn inset from the rounded edge. */
function Chevron({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-flex items-center">
      {children}
      <IconChevron size={14} className="pointer-events-none absolute end-3.5 rotate-90 text-muted" />
    </span>
  );
}

function NeverRelease({ value, onChange }: { value: Rules["neverRelease"]; onChange: (v: Rules["neverRelease"]) => void }) {
  const [adding, setAdding] = useState(false);
  const [row, setRow] = useState({ dow: 6, startHour: 9, endHour: 12 });
  const sel = "h-9 appearance-none rounded-full border border-hairline bg-surface pl-3.5 pr-9 text-base text-ink";
  return (
    <div className="flex w-full flex-col items-start gap-2">
      <div className="flex flex-wrap gap-1.5">
        {value.length === 0 && !adding && <span className="t-small text-muted">None</span>}
        {value.map((b, i) => (
          <span key={i} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary pl-3.5 pr-1.5 t-small tabular-nums text-ink">
            {SHORT_DAY[b.dow]} {hourLabel(b.startHour)}–{hourLabel(b.endHour)}
            <button aria-label={`Remove ${DAY_NAMES[b.dow]} ${hourLabel(b.startHour)}`} onClick={() => onChange(value.filter((_, k) => k !== i))}
              className="grid h-6 w-6 place-items-center rounded-full hover:bg-secondary-hover"><IconClose size={14} /></button>
          </span>
        ))}
        {!adding && (
          <button onClick={() => setAdding(true)} className="inline-flex h-9 items-center gap-1 rounded-full border border-hairline px-3 t-small text-ink hover:bg-secondary">
            <IconPlus size={14} />Add
          </button>
        )}
      </div>
      {adding && (
        <div className="flex flex-wrap items-center gap-2">
          <Chevron><select aria-label="Day" className={sel} value={row.dow} onChange={(e) => setRow({ ...row, dow: Number(e.target.value) })}>
            {SHORT_DAY.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select></Chevron>
          <Chevron><select aria-label="From" className={sel} value={row.startHour} onChange={(e) => setRow({ ...row, startHour: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select></Chevron>
          <span className="t-small text-muted">to</span>
          <Chevron><select aria-label="To" className={sel} value={row.endHour} onChange={(e) => setRow({ ...row, endHour: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => <option key={h} value={h}>{h === 24 ? "midnight" : hourLabel(h)}</option>)}
          </select></Chevron>
          <Button disabled={row.startHour >= row.endHour} onClick={() => { onChange([...value, row]); setAdding(false); }}>Add</Button>
          <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
        </div>
      )}
    </div>
  );
}

/** How one seat is priced under the rules: falls from release to the floor as class gets close. */
function Curve({ curve, rules }: { curve: NonNullable<RulesView["curve"]>; rules: Rules }) {
  const W = 520, H = 230, padL = 44, padR = 12, padT = 16, padB = 34;
  const ys = [curve.cashPrice, curve.market.lowUsd, curve.market.highUsd, ...curve.points.map((p) => p.usd)];
  const lo = Math.floor((Math.min(...ys) - 4) / 5) * 5, hi = Math.ceil((Math.max(...ys) + 2) / 5) * 5;
  const x = (h: number) => padL + (1 - h / rules.releaseWindowHours) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = curve.points.map((p, i) => `${i ? "L" : "M"}${x(p.hoursLeft).toFixed(1)},${y(p.usd).toFixed(1)}`).join("");
  const start = curve.points[0], floorUsd = curve.points[curve.points.length - 1].usd;
  const ticks = [hi, Math.round((hi + lo) / 2), lo];
  return (
    <div className="flex flex-col rounded-3xl bg-secondary/50 p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="t-body font-[460] text-ink">How a seat is priced</p>
        <span className="t-small tabular-nums text-muted">{curve.title}, drop-in {usd(curve.cashPrice)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Price falls from ${usd(start.usd)} at release to ${usd(floorUsd)} at class time`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#e2e4e6" />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#717171">${t}</text>
          </g>
        ))}
        <rect x={padL} width={W - padL - padR} y={y(curve.market.highUsd)} height={Math.max(2, y(curve.market.lowUsd) - y(curve.market.highUsd))} fill={OLIVE} opacity="0.14" />
        <line x1={padL} x2={W - padR} y1={y(curve.cashPrice)} y2={y(curve.cashPrice)} stroke={SOFT} strokeWidth="2" strokeDasharray="5 5" />
        <path d={path} fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <circle cx={x(start.hoursLeft)} cy={y(start.usd)} r="5" fill={INK} />
        <circle cx={x(0)} cy={y(floorUsd)} r="5" fill={INK} />
        <text x={x(start.hoursLeft) + 8} y={y(start.usd) - 10} fontSize="13" fill={INK}>{usd(start.usd)}</text>
        <text x={x(0) - 4} y={y(floorUsd) - 10} fontSize="13" fill={INK} textAnchor="end">{usd(floorUsd)} floor</text>
        <text x={padL} y={H - 10} fontSize="12" fill="#717171">On sale · {rules.releaseWindowHours}h before</text>
        <text x={W - padR} y={H - 10} fontSize="12" fill="#717171" textAnchor="end">Class starts</text>
      </svg>
      <div className="mt-3">
        <Legend items={[
          { label: "Open Seats price", color: INK },
          { label: `ClassPass ${usd(curve.market.lowUsd)}–${usd(curve.market.highUsd)}`, color: "#c8cba0" },
          { label: "Drop-in", color: SOFT, dashed: true },
        ]} />
      </div>
      <p className="mt-3 t-small text-muted">Up to <span className="tabular-nums">{rules.maxSeats}</span> seats per class at the Open Seats price.</p>
    </div>
  );
}
