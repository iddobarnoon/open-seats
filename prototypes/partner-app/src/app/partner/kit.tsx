"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconCalendar, IconCamera, IconCard, IconChevron, IconMail, IconMessage } from "@/components/icons";
import { AskConcierge } from "./concierge-context";

/** Shared pieces for the partner tabs: cards, titles, and small SVG charts. */

export const card = "rounded-[24px] border border-hairline bg-surface";
export const INK = "#000a14", MUTED = "#6b6b6b", GRID = "#e1e4e6", SOFT = "#d0d3d6", SKY = "#99d5ff";

export function SectionTitle({ title, sub, action, eyebrow, ask }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; eyebrow?: ReactNode; ask?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-[1_1_22rem]">{eyebrow && <p className="mb-2 t-label uppercase tracking-[0.08em] text-muted">{eyebrow}</p>}<h2 className="t-h2">{title}</h2>{sub && <p className="mt-1 t-lead">{sub}</p>}</div>
      {(action || ask) && <div className="flex flex-wrap items-center gap-3">{ask && <AskConcierge prompt={ask} />}{action}</div>}
    </div>
  );
}

/** Card heading. `ask` puts a concierge button beside the title that asks about this card. */
export function CardTitle({ children, right, ask, sub }: { children: ReactNode; right?: ReactNode; ask?: string; sub?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="flex items-center gap-1 text-[18px] font-medium tracking-[-0.2px] text-ink">{children}{ask && <AskConcierge prompt={ask} variant="icon" />}</h3>
        {sub && <p className="t-small text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

/** The small card header used across the partner tabs: a title, an optional line under it, and an optional concierge question. */
export function CardHead({ title, sub, ask, right }: { title: ReactNode; sub?: ReactNode; ask?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-1 text-[17px] font-[460] tracking-[-0.2px] text-ink">{title}{ask && <AskConcierge prompt={ask} variant="icon" />}</span>
        {sub && <span className="t-small text-muted">{sub}</span>}
      </div>
      {right}
    </div>
  );
}

/** Fired after the owner changes their schedule or packs, so every view on screen reloads. */
export const DATA_CHANGED = "partner:data-changed";
export const dataChanged = () => window.dispatchEvent(new Event(DATA_CHANGED));

/** Fetch one insights view for a studio. */
export function useInsights<T>(studioId: string, view: string) {
  const [d, setD] = useState<{ key: string; data: T } | null>(null);
  const key = `${studioId}:${view}`;
  useEffect(() => {
    let alive = true;
    const load = () => fetch(`/api/partner/${studioId}/insights?view=${view}`).then((r) => r.json()).then((x) => alive && setD({ key, data: x }));
    void load();
    // Schedule changes and new packs change what the insights say; refetch when one is saved.
    window.addEventListener(DATA_CHANGED, load);
    return () => { alive = false; window.removeEventListener(DATA_CHANGED, load); };
  }, [studioId, view, key]);
  return d?.key === key ? d.data : null;
}

export const CHANNEL = {
  bilt: { label: "Bilt app", color: "#202223", Icon: IconCard },
  sms: { label: "SMS", color: "#3f6b8a", Icon: IconMessage },
  email: { label: "Email", color: "#a65b2a", Icon: IconMail },
  instagram: { label: "Instagram", color: "#c4475a", Icon: IconCamera },
} as const;
export type ChannelKey = keyof typeof CHANNEL;

export function ChannelChip({ channel }: { channel: string }) {
  const c = CHANNEL[channel as ChannelKey] ?? CHANNEL.bilt;
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-secondary pl-2 pr-3 text-[14px] text-ink">
      <span className="grid h-5 w-5 place-items-center rounded-full text-white" style={{ background: c.color }}><c.Icon size={12} /></span>
      {c.label}
    </span>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-4 t-label text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={i.dashed ? { border: `1px dashed ${i.color}` } : { background: i.color }} />{i.label}
        </span>
      ))}
    </div>
  );
}

/** Area sparkline. */
export function Spark({ values, height = 64, color = INK, label }: { values: number[]; height?: number; color?: string; label: string }) {
  const W = 300, H = height, max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * W, H - 4 - (v / max) * (H - 8)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label={label}>
      <path d={`${line} L${W},${H} L0,${H} Z`} fill={color} opacity={0.08} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Vertical bars with value labels. */
export function Bars({ data, format, label, highlightLast }: { data: { label: string; value: number }[]; format: (n: number) => string; label: string; highlightLast?: boolean }) {
  const H = 160, BW = 64, max = Math.max(1, ...data.map((d) => d.value));
  const W = data.length * BW + 8;
  return (
    <svg viewBox={`0 -20 ${W} ${H + 56}`} className="w-full" role="img" aria-label={label}>
      <line x1={0} x2={W} y1={H + 8} y2={H + 8} stroke={GRID} />
      {data.map((d, i) => {
        const h = (d.value / max) * H, x = 8 + i * BW;
        const on = highlightLast ? i === data.length - 1 : true;
        return (
          <g key={i}>
            <rect x={x} y={H + 8 - h} width={BW - 20} height={Math.max(h, 1)} rx={8} fill={on ? INK : SOFT} />
            <text x={x + (BW - 20) / 2} y={H + 2 - h} fontSize={11} textAnchor="middle" fill={INK}>{format(d.value)}</text>
            <text x={x + (BW - 20) / 2} y={H + 26} fontSize={10} textAnchor="middle" fill={MUTED}>{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** One horizontal bar split into parts. */
export function StackBar({ parts, height = 14 }: { parts: { label: string; value: number; color: string }[]; height?: number }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className="flex w-full overflow-hidden rounded-full bg-secondary" style={{ height }}>
      {parts.map((p) => p.value > 0 && (
        <div key={p.label} title={`${p.label}: ${Math.round((p.value / total) * 100)}%`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
      ))}
    </div>
  );
}

/** A thin meter with an optional marker. */
export function Meter({ pct, marker, color = INK }: { pct: number; marker?: number; color?: string }) {
  return (
    <div className="relative h-2.5 w-full rounded-full bg-secondary">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: color }} />
      {marker != null && <div className="absolute -top-1 h-[18px] w-0.5 rounded bg-[#9a9c9e]" style={{ left: `${Math.min(100, marker)}%` }} />}
    </div>
  );
}

/** Before/after fill for one weekly class slot. */
export type Slot = { title: string; weeks: { label: string; fillPct: number }[]; currentPct: number; projectedPct: number };
export function FillChart({ slot }: { slot: Slot }) {
  const bars = [...slot.weeks.map((w) => ({ label: w.label, pct: w.fillPct, after: false })), { label: "Open Seats", pct: slot.currentPct, after: true }];
  const avg = slot.weeks.length ? Math.round(slot.weeks.reduce((a, w) => a + w.fillPct, 0) / slot.weeks.length) : 0;
  const H = 160, W = 64;
  const y = (p: number) => H - (p / 100) * H + 8;
  return (
    <div>
      <p className="mb-3 t-small text-muted">{slot.title}: the same weekly class, before Open Seats and with seats posted.</p>
      <svg viewBox={`0 0 ${bars.length * W + 48} ${H + 40}`} className="w-full" role="img" aria-label={`${slot.title} fill rate by week`}>
        {[0, 50, 100].map((g) => (
          <g key={g}><line x1={32} x2={bars.length * W + 48} y1={y(g)} y2={y(g)} stroke={GRID} /><text x={0} y={y(g) + 4} fontSize={11} fill={MUTED}>{g}%</text></g>
        ))}
        {bars.map((b, i) => {
          const x = 40 + i * W, w = W - 22;
          const grow = b.after && slot.projectedPct > b.pct;
          return (
            <g key={i}>
              {grow && <rect x={x} y={y(slot.projectedPct)} width={w} height={y(b.pct) - y(slot.projectedPct)} rx={8} fill="none" stroke={INK} strokeDasharray="4 3" />}
              <rect x={x} y={y(b.pct)} width={w} height={H + 8 - y(b.pct)} rx={8} fill={b.after ? INK : SOFT} />
              <text x={x + w / 2} y={(grow ? y(slot.projectedPct) : y(b.pct)) - 6} fontSize={11} textAnchor="middle" fill={INK}>{grow ? `${b.pct}→${slot.projectedPct}%` : `${b.pct}%`}</text>
              <text x={x + w / 2} y={H + 26} fontSize={10} textAnchor="middle" fill={MUTED}>{b.label}</text>
            </g>
          );
        })}
      </svg>
      <Legend items={[{ label: `Before (avg ${avg}%)`, color: SOFT }, { label: "Booked now", color: INK }, { label: "If all posted seats fill", color: INK, dashed: true }]} />
    </div>
  );
}

// ---------------- Home widgets ----------------

/** Counts from 0 up to `to` over `ms`, easing out, once on mount and again whenever `to` changes. */
export function useCountUp(to: number, ms = 1400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const dur = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = dur ? Math.min(1, (now - start) / dur) : 1;
      setV(to * (1 - Math.pow(1 - t, 4)));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

/** Dollar figure with cents, e.g. $345.00. With `countUp`, it climbs from $0 to the value. */
export function Money({ value, className = "", countUp = false }: { value: number; className?: string; countUp?: boolean }) {
  const counted = useCountUp(value);
  const shown = countUp ? counted : value;
  const [d, c] = Math.abs(shown).toFixed(2).split(".");
  return (
    <span className={`t-mono leading-none text-ink ${className}`} {...(countUp ? { "aria-label": `${value < 0 ? "-" : ""}$${Math.abs(value).toFixed(2)}` } : {})}>
      {value < 0 ? "-" : ""}${Number(d).toLocaleString("en-US")}.{c}
    </span>
  );
}

/** Change against the prior period. Renders nothing when there's no prior period to compare with. */
export function Delta({ now, prev, label = "vs last 30 days" }: { now: number; prev: number; label?: string }) {
  if (!prev) return null;
  const pct = Math.round(((now - prev) / prev) * 100);
  return (
    <span className="t-small text-muted">
      <span className={pct >= 0 ? "text-positive" : "text-warning"}>{pct >= 0 ? "↑" : "↓"} {Math.abs(pct)}%</span> {label}
    </span>
  );
}

/** Small metric widget: a title, a big figure, one line of context. */
export function MetricWidget({ title, value, sub, children, href, ask }: {
  title: string; value: ReactNode; sub?: ReactNode; children?: ReactNode; href?: string; ask?: string;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-[17px] font-[460] tracking-[-0.2px] text-ink">{title}{ask && !href && <AskConcierge prompt={ask} variant="icon" className="-my-1 -mr-2" />}</span>
      <div className="mt-auto flex flex-col gap-2 pt-8">
        <span className="t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{value}</span>
        {sub && <span className="t-small text-muted">{sub}</span>}
        {children}
      </div>
    </>
  );
  const cls = `${card} flex min-h-[200px] flex-col p-6`;
  return href ? <a href={href} className={`lift ${cls}`}>{body}</a> : <div className={cls}>{body}</div>;
}

/** Thin daily bars with a dark tooltip on the hovered (or best) day. */
export function DailyBars({ values, endDate, format, label }: { values: number[]; endDate: Date; format: (n: number) => string; label: string }) {
  const best = values.reduce((bi, v, i) => (v > values[bi] ? i : bi), 0);
  const [hover, setHover] = useState<number | null>(null);
  const at = hover ?? best;
  const max = Math.max(1, ...values);
  const day = (i: number) => {
    const d = new Date(endDate.getTime() - (values.length - 1 - i) * 86400000);
    return d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="relative mt-14 flex h-[170px] items-end gap-[3px]" role="img" aria-label={label} onMouseLeave={() => setHover(null)}>
        {values.map((v, i) => (
          <div key={i} className="relative flex h-full min-w-0 flex-1 items-end justify-center" onMouseEnter={() => setHover(i)}>
            {i === at && (
              <div className="pointer-events-none absolute left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-primary px-3.5 py-2 text-on-primary"
                style={{ bottom: `${Math.max(6, (v / max) * 100)}%` }}>
                <span className="block t-mono text-[17px]">{format(v)}</span>
                <span className="block t-label opacity-70">{day(i)}</span>
              </div>
            )}
            <div className="w-full max-w-[14px] rounded-full transition-colors" style={{ height: `${Math.max(3, (v / max) * 100)}%`, background: i === at ? INK : v ? SOFT : GRID }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between t-label text-muted">
        {[0, 1, 2, 3, 4].map((k) => Math.round((k * (values.length - 1)) / 4)).map((i) => <span key={i}>{day(i)}</span>)}
      </div>
    </div>
  );
}

// ---------------- Hover-intent rows ----------------

/**
 * The Home "Seats to fill" behavior, shared: resting on a row opens it after a brief pause, leaving the list
 * closes it, and a click pins it open until clicked again.
 */
export function useHoverIntent() {
  const [open, setOpen] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = (fn: () => void, ms: number) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(fn, ms); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return {
    open,
    enter: (id: string) => { if (!pinned) later(() => setOpen(id), 50); },
    leave: () => { if (!pinned) later(() => setOpen(null), 150); },
    toggle: (id: string) => {
      if (timer.current) clearTimeout(timer.current);
      if (open === id && pinned) { setPinned(false); setOpen(null); } else { setOpen(id); setPinned(true); }
    },
    close: () => { setPinned(false); setOpen(null); },
  };
}

/** One row that slides a panel open underneath it; rows below move down instead of being covered. */
export function ExpandRow({ id, hover, head, children, onClick }: {
  id: string; hover: ReturnType<typeof useHoverIntent>; head: ReactNode; children: ReactNode; onClick?: () => void;
}) {
  const isOpen = hover.open === id;
  return (
    <div onMouseEnter={() => hover.enter(id)} className={`rounded-[24px] transition-colors duration-300 ${isOpen ? "bg-secondary" : "bg-[#f7f8f9]"}`}>
      <button type="button" aria-expanded={isOpen} aria-controls={`x-${id}`} onClick={onClick ?? (() => hover.toggle(id))}
        className="flex w-full items-center gap-4 rounded-[24px] p-4 text-left">
        {head}
      </button>
      <div id={`x-${id}`} inert={!isOpen}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="mx-4 mb-4 rounded-[20px] bg-surface p-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Pill toggle group, as the Home timescale. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-[22px] bg-secondary p-1">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={`h-8 rounded-full px-3.5 text-[14px] transition-colors duration-200 ${o.value === value ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-muted hover:text-ink"}`}>
          {o.label}{o.count != null && <span className="ml-1.5 tabular-nums text-muted">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------------- Pastel tiles (Neighborhood OS) ----------------

export const PASTEL = { lilac: "#e6dcef", blue: "#d6e2ec", yellow: "#f5d77a", sand: "#efe6d6" } as const;

/** Soft colored KPI tile. With onAction the whole tile is the control: it lifts and brightens on hover, and stays raised while active. */
export function Tile({ label, value, tone, onAction, active }: {
  label: string; value: ReactNode; tone: keyof typeof PASTEL; onAction?: () => void; active?: boolean;
}) {
  const body = (
    <>
      <span className="t-small text-ink/70">{label}</span>
      <span className="t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{value}</span>
    </>
  );
  const shape = "flex min-h-[124px] flex-col justify-between gap-4 rounded-[28px] p-5 text-left";
  if (!onAction) return <div className={shape} style={{ background: PASTEL[tone] }}>{body}</div>;
  return (
    <button onClick={onAction} aria-pressed={Boolean(active)}
      className={`${shape} cursor-pointer transition-[transform,box-shadow,filter] duration-200 ease-out-expo hover:-translate-y-1 hover:brightness-[1.04] hover:shadow-[0_10px_24px_rgba(32,34,35,0.12)] active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202223] ${active ? "-translate-y-1 shadow-[inset_0_0_0_2px_#202223,0_10px_24px_rgba(32,34,35,0.12)]" : "shadow-[0_1px_2px_rgba(32,34,35,0.06)]"}`}
      style={{ background: PASTEL[tone] }}>
      {body}
    </button>
  );
}

// ---------------- Date range chip (Home) ----------------

const DAY_MS = 86400000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const fmtDay = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * A chip that says the window ("Last 30 days") and opens a calendar: presets, or tap a start day and the window runs
 * from there to today (2026-12-13 review: "a clickable chip … pull up a calendar … adjust whatever time frame you want").
 */
export function DateRangeChip({ days, onChange, presets = [7, 30, 90] }: { days: number; onChange: (days: number) => void; presets?: number[] }) {
  const [open, setOpen] = useState(false);
  const today = startOfDay(new Date());
  const start = new Date(today.getTime() - (days - 1) * DAY_MS);
  const [month, setMonth] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off); window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); window.removeEventListener("keydown", esc); };
  }, [open]);
  const label = presets.includes(days) ? `Last ${days} days` : `${fmtDay(start)} – today`;
  const lead = (month.getDay() + 6) % 7;
  const inMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length: inMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const earliest = new Date(today.getTime() - 364 * DAY_MS);
  const pick = (d: Date) => { onChange(Math.round((today.getTime() - d.getTime()) / DAY_MS) + 1); setOpen(false); };
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setMonth(new Date(start.getFullYear(), start.getMonth(), 1)); setOpen(!open); }}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-hairline bg-surface pl-3.5 pr-3 text-[14px] font-medium text-ink transition-colors hover:border-[#b3b7bb]">
        <IconCalendar size={16} />{label}<span aria-hidden className="text-muted">▾</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Choose a date range" className="os-pop absolute left-0 top-12 z-40 w-[320px] rounded-[24px] border border-hairline bg-surface p-4 shadow-[0_16px_48px_rgba(0,10,20,0.14)]">
          <div className="mb-4 flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p} type="button" onClick={() => { onChange(p); setOpen(false); }}
                className={`h-9 rounded-full px-3.5 text-[13px] font-medium ${p === days ? "bg-primary text-on-primary" : "bg-secondary text-ink hover:bg-secondary-hover"}`}>{p} days</button>
            ))}
          </div>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} disabled={month <= earliest}
              className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-ink disabled:opacity-30"><IconChevron dir="left" size={14} /></button>
            <span className="text-[14px] font-medium text-ink">{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</span>
            <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} disabled={month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()}
              className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-ink disabled:opacity-30"><IconChevron dir="right" size={14} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="pb-1 t-label text-muted">{d}</span>)}
            {cells.map((d, i) => {
              if (!d) return <span key={`b${i}`} />;
              const future = d > today, tooOld = d < earliest;
              const inRange = d >= start && d <= today, isStart = d.getTime() === start.getTime(), isToday = d.getTime() === today.getTime();
              return (
                <button key={i} type="button" disabled={future || tooOld} onClick={() => pick(d)} aria-label={`From ${fmtDay(d)} to today`}
                  className={`h-9 rounded-[10px] text-[13px] tabular-nums transition-colors disabled:opacity-25 ${isStart || isToday ? "bg-primary text-on-primary" : inRange ? "bg-sky-tint text-ink" : "text-ink hover:bg-secondary"}`}>
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <p className="mt-3 t-label text-muted">Tap a start day. The range runs to today.</p>
        </div>
      )}
    </div>
  );
}

// ---------------- Occupancy grid (Home) ----------------

export type OccupancyDay = { date: string; pct: number | null; booked: number; capacity: number; future: boolean };

/**
 * Seats filled per day, one square per day and one column per week, like a contribution graph: the darker the square,
 * the fuller your classes were (2026-12-13 review: "the more filled in a box is opacity-wise, the more people are showing up").
 */
export function OccupancyGrid({ days }: { days: OccupancyDay[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, w) => days.slice(w * 7, w * 7 + 7));
  const past = days.filter((d) => d.capacity > 0);
  const booked = past.reduce((a, d) => a + d.booked, 0), cap = past.reduce((a, d) => a + d.capacity, 0);
  const avg = cap ? Math.round((booked / cap) * 100) : 0;
  const shown = hover != null ? days[hover] : null;
  const label = (d: OccupancyDay) => new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="flex items-baseline gap-2"><span className="t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{avg}%</span><span className="t-small text-muted">of seats filled, last {weeks.length} weeks</span></span>
        <span className="min-h-[20px] t-small text-muted">{shown ? (shown.capacity ? `${label(shown)}: ${shown.booked} of ${shown.capacity} seats (${shown.pct}%)` : `${label(shown)}: ${shown.future ? "still to come" : "no classes"}`) : `${booked.toLocaleString()} of ${cap.toLocaleString()} seats`}</span>
      </div>
      <div className="flex gap-3" onMouseLeave={() => setHover(null)}>
        <div className="grid grid-rows-7 gap-1.5 pr-1">
          {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => <span key={i} className="flex h-6 items-center t-label text-muted">{d}</span>)}
        </div>
        <div className="grid grid-flow-col grid-rows-7 auto-cols-[24px] gap-1.5" role="img" aria-label={`Seats filled per day, last ${weeks.length} weeks, ${avg}% on average`}>
          {days.map((d, i) => (
            <span key={d.date} onMouseEnter={() => setHover(i)}
              className={`h-6 w-6 rounded-[6px] transition-[outline-color] ${hover === i ? "outline-2 outline-offset-1 outline-ink" : "outline-transparent"}`}
              style={d.future ? { border: "1px dashed #e1e4e6" } : d.pct == null ? { background: "#f8f8f8" } : { background: `rgba(47,106,163,${0.12 + (d.pct / 100) * 0.88})` }} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 t-label text-muted">
        <span className="flex items-center gap-1.5">Emptier
          {[0.15, 0.4, 0.65, 1].map((o) => <span key={o} className="h-3 w-3 rounded-[3px]" style={{ background: `rgba(47,106,163,${o})` }} />)}
          Fuller</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-subtle-bg" />No classes</span>
      </div>
    </div>
  );
}
