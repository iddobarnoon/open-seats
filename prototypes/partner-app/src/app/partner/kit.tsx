"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconCalendar, IconCamera, IconCard, IconChevron, IconMail, IconMessage } from "@/components/icons";
import { AskConcierge } from "./concierge-context";
import { usd } from "@/lib/time";

/** Shared pieces for the partner tabs: cards, titles, and small SVG charts. */

export const card = "rounded-[24px] border border-hairline bg-surface";
export const INK = "#000a14", MUTED = "#6b6b6b", GRID = "#e1e4e6", SOFT = "#d0d3d6", SKY = "#99d5ff";

/**
 * Page or section header. With an `eyebrow` it's the page title (28px, the same size as the studio name on Home);
 * the eyebrow itself isn't shown (2026-12-13: the product line above titles was removed). Without one it's a 20px section title.
 * Actions sit on the title's baseline row, right-aligned, as Ramp's page headers do.
 */
export function SectionTitle({ title, sub, action, eyebrow, ask }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; eyebrow?: ReactNode; ask?: string }) {
  const page = eyebrow != null;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-[1_1_22rem] flex-col">
        {page ? <h1 className="t-h1 text-ink">{title}</h1> : <h2 className="t-h2 text-ink">{title}</h2>}
        {sub && <p className={`${page ? "mt-2" : "mt-1"} max-w-[640px] t-lead`}>{sub}</p>}
      </div>
      {(action || ask) && <div className="flex flex-wrap items-center gap-2">{ask && <AskConcierge prompt={ask} />}{action}</div>}
    </div>
  );
}

/** Card heading. `ask` puts a concierge button beside the title that asks about this card. */
export function CardTitle({ children, right, ask, sub }: { children: ReactNode; right?: ReactNode; ask?: string; sub?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="flex items-center gap-1 t-h3 text-ink">{children}{ask && <AskConcierge prompt={ask} variant="icon" />}</h3>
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
        <span className="flex items-center gap-1 t-h3 text-ink">{title}{ask && <AskConcierge prompt={ask} variant="icon" />}</span>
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
  bilt: { label: "Bilt app", color: "#000a14", Icon: IconCard },
  sms: { label: "SMS", color: "#2f6aa3", Icon: IconMessage },
  email: { label: "Email", color: "#6fa8d8", Icon: IconMail },
  instagram: { label: "Instagram", color: "#99d5ff", Icon: IconCamera },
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

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean; border?: string }[] }) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 t-label text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={i.dashed ? { border: `1px dashed ${i.color}` } : { background: i.color, ...(i.border ? { border: `1px solid ${i.border}` } : {}) }} />{i.label}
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

/** Vertical bars with value labels. HTML, not a scaled SVG, so labels stay at the type scale's 12px at any width. */
export function Bars({ data, format, label, highlightLast }: { data: { label: string; value: number }[]; format: (n: number) => string; label: string; highlightLast?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-2">
      <div className="flex h-[184px] items-end gap-3 border-b border-hairline">
        {data.map((d, i) => {
          const on = highlightLast ? i === data.length - 1 : true;
          return (
            <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
              <span className="t-label t-mono text-ink">{format(d.value)}</span>
              <div className="w-full max-w-[48px] rounded-t-[8px]" style={{ height: `${Math.max(0.5, (d.value / max) * 85)}%`, background: on ? INK : SOFT }} />
            </div>
          );
        })}
      </div>
      <div className="flex gap-3">{data.map((d, i) => <span key={i} className="min-w-0 flex-1 truncate text-center t-label text-muted">{d.label}</span>)}</div>
    </div>
  );
}

/** One horizontal bar split into parts. */
/**
 * A stacked bar. Hovering or focusing a part shows its label, amount and share, and fades the rest
 * (2026-12-13 review: "you should be able to hover and see the amount and category").
 */
export function StackBar({ parts, height = 14, format }: { parts: { label: string; value: number; color: string; detail?: string }[]; height?: number; format?: (n: number) => string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const [hot, setHot] = useState<number | null>(null);
  const shown = parts.map((p, i) => ({ ...p, i })).filter((p) => p.value > 0);
  const spans = shown.map((p, k) => ({ ...p, w: (p.value / total) * 100, left: shown.slice(0, k).reduce((a, x) => a + (x.value / total) * 100, 0) }));
  const h = hot != null ? spans.find((x) => x.i === hot) : undefined;
  return (
    <div className="relative w-full" onMouseLeave={() => setHot(null)}>
      <div className="flex w-full gap-[2px] overflow-hidden rounded-full bg-secondary" style={{ height }}>
        {spans.map((p) => (
          <button key={p.label} type="button" aria-label={`${p.label}: ${format ? format(p.value) : ""} ${Math.round((p.value / total) * 100)}%`}
            onMouseEnter={() => setHot(p.i)} onFocus={() => setHot(p.i)} onBlur={() => setHot(null)}
            className="h-full cursor-default outline-none transition-opacity duration-150"
            style={{ width: `${p.w}%`, background: p.color, opacity: hot == null || hot === p.i ? 1 : 0.35 }} />
        ))}
      </div>
      {h && (
        <div role="tooltip" className="pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-xl bg-[#0c2235] px-3 py-2 text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]"
          style={{ left: `${Math.min(85, Math.max(15, h.left + h.w / 2))}%` }}>
          <span className="flex items-center gap-1.5 t-label text-white/75"><span className="h-2 w-2 rounded-full" style={{ background: h.color }} />{h.label}</span>
          <span className="mt-0.5 block t-small font-medium tabular-nums">
            {format ? `${format(h.value)} · ` : ""}{Math.round((h.value / total) * 100)}%
          </span>
          {h.detail && <span className="mt-0.5 block t-label text-white/75">{h.detail}</span>}
        </div>
      )}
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
  return (
    <div className="flex flex-col gap-4">
      <p className="t-small text-muted">{slot.title}: the same weekly class, before Open Seats and with seats posted.</p>
      <div role="img" aria-label={`${slot.title} fill rate by week`} className="flex gap-3">
        <div className="relative w-8 shrink-0">
          {[100, 50, 0].map((g) => <span key={g} className="absolute right-0 -translate-y-1/2 t-label text-muted" style={{ top: `${100 - g}%` }}>{g}%</span>)}
        </div>
        <div className="relative flex h-[184px] flex-1 items-end gap-2">
          {[100, 50, 0].map((g) => <span key={g} aria-hidden className="absolute inset-x-0 border-t border-hairline" style={{ top: `${100 - g}%` }} />)}
          {bars.map((b, i) => {
            const grow = b.after && slot.projectedPct > b.pct;
            return (
              <div key={i} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                <span className="mb-1.5 whitespace-nowrap t-label t-mono text-ink">{grow ? `${b.pct}→${slot.projectedPct}%` : `${b.pct}%`}</span>
                <div className="relative w-full max-w-[40px]" style={{ height: `${Math.max(1, grow ? slot.projectedPct : b.pct)}%` }}>
                  {grow && <div className="absolute inset-0 rounded-t-[8px] border border-dashed border-ink" />}
                  <div className="absolute inset-x-0 bottom-0 rounded-t-[8px]" style={{ height: grow ? `${(b.pct / slot.projectedPct) * 100}%` : "100%", background: b.after ? INK : SOFT }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-3">
        <span className="w-8 shrink-0" />
        <div className="flex flex-1 gap-2">{bars.map((b, i) => <span key={i} className="min-w-0 flex-1 truncate text-center t-label text-muted">{b.label}</span>)}</div>
      </div>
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
      <span className="flex h-6 items-center justify-between gap-2 t-small text-muted">{title}{ask && !href && <AskConcierge prompt={ask} variant="icon" className="-my-1 -mr-2" />}</span>
      <span className="mt-2 t-metric text-ink">{value}</span>
      {(sub || children) && (
        <div className="mt-auto flex flex-col gap-2 pt-4">
          {sub && <span className="t-small text-muted">{sub}</span>}
          {children}
        </div>
      )}
    </>
  );
  // KPI card, Ramp-style: muted label, the figure right under it, context pinned to the bottom so rows line up.
  const cls = `${card} flex min-h-[168px] flex-col p-6`;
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
                <span className="block t-mono text-[16px]">{format(v)}</span>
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

/** Monotone cubic (Fritsch–Carlson) slopes: a smooth line that never overshoots its points, so flat stretches stay flat. */
function monoSlopes(p: [number, number][]) {
  const n = p.length, dx: number[] = [], m: number[] = [];
  for (let k = 0; k < n - 1; k++) { dx.push(p[k + 1]![0] - p[k]![0]); m.push((p[k + 1]![1] - p[k]![1]) / (dx[k] || 1)); }
  if (n < 2) return { dx, t: [0] };
  const t: number[] = [m[0]!];
  for (let k = 1; k < n - 1; k++) t.push(m[k - 1]! * m[k]! <= 0 ? 0 : (3 * (dx[k - 1]! + dx[k]!)) / ((2 * dx[k]! + dx[k - 1]!) / m[k - 1]! + (dx[k]! + 2 * dx[k - 1]!) / m[k]!));
  t.push(m[n - 2]!);
  return { dx, t };
}

function smoothPath(p: [number, number][]) {
  const n = p.length;
  if (n === 0) return "";
  if (n === 1) return `M${p[0]![0]},${p[0]![1]}`;
  const { dx, t } = monoSlopes(p);
  let d = `M${p[0]![0].toFixed(2)},${p[0]![1].toFixed(2)}`;
  for (let k = 0; k < n - 1; k++) {
    const [x0, y0] = p[k]!, [x1, y1] = p[k + 1]!, h = dx[k]! / 3;
    d += ` C${(x0 + h).toFixed(2)},${(y0 + t[k]! * h).toFixed(2)} ${(x1 - h).toFixed(2)},${(y1 - t[k + 1]! * h).toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }
  return d;
}

/** The y of that same smooth line at a fractional index, so a dot moving between days rides the line, not a shortcut under it. */
function yOnCurve(p: [number, number][], at: number) {
  const n = p.length;
  if (n === 0) return 0;
  const k = Math.max(0, Math.min(n - 2, Math.floor(at)));
  if (n === 1) return p[0]![1];
  const { dx, t } = monoSlopes(p);
  const u = Math.max(0, Math.min(1, at - k)), h = dx[k]!;
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p[k]![1] + (u3 - 2 * u2 + u) * h * t[k]! + (-2 * u3 + 3 * u2) * p[k + 1]![1] + (u3 - u2) * h * t[k + 1]!;
}

/**
 * Home's revenue card: the total on the left, a running-total chart filling the right. Hover, drag or use the arrow
 * keys on the chart and the figure on the left follows the day under the pointer. Flat fills only.
 */
export function RevenueHero({ daily, total, seats, endDate, delta }: { daily: number[]; total: number; seats: number; endDate: Date; delta?: ReactNode }) {
  const [at, setAt] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const n = daily.length;
  const cum = daily.reduce<number[]>((acc, v) => { acc.push((acc[acc.length - 1] ?? 0) + v); return acc; }, []);
  const max = Math.max(1, cum[n - 1] ?? 0);
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 0);
  const y = (v: number) => 100 - (v / max) * 92;
  const pts = cum.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = smoothPath(pts);
  const day = (i: number) => new Date(endDate.getTime() - (n - 1 - i) * 86400000).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
  const pick = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || n < 2) return;
    setAt(Math.max(0, Math.min(n - 1, Math.round(((clientX - r.left) / r.width) * (n - 1)))));
  };
  const i = at ?? n - 1;
  const shown = at == null ? total : (cum[i] ?? 0);
  const sold = daily[i] ?? 0;
  // The dot glides to the hovered day along the line itself: a fractional index eased toward the target each frame.
  const [pos, setPos] = useState(n - 1);
  const posRef = useRef(n - 1);
  useEffect(() => {
    const target = i;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { posRef.current = target; setPos(target); return; }
    let raf = 0;
    const step = () => {
      const d = target - posRef.current;
      posRef.current = Math.abs(d) < 0.01 ? target : posRef.current + d * 0.22;
      setPos(posRef.current);
      if (posRef.current !== target) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [i]);
  const dotX = n > 1 ? (pos / (n - 1)) * 100 : 0, dotY = yOnCurve(pts, pos);
  return (
    <div className="grid gap-8 rounded-[24px] bg-blue-100 p-6 lg:grid-cols-[minmax(240px,300px)_1fr]">
      <div className="flex flex-col">
        <span className="t-small font-medium text-blue-700">Open Seats revenue</span>
        <Money value={shown} className="mt-2 t-metric-xl" />
        <span className="mt-2 t-small text-blue-800">{at == null ? `${day(0)} – today` : `${day(0)} – ${day(i)}`}</span>
        {/* The hovered day's own sales, on a line of its own: arrow + amount, no pill. */}
        <span className={`mt-1 flex h-5 items-center gap-1 t-small transition-opacity duration-150 ${at == null ? "opacity-0" : "opacity-100"} ${sold > 0 ? "font-medium text-blue-700" : "text-blue-800/60"}`} aria-live="polite">
          {sold > 0 && <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>}
          {at != null && sold > 0 ? `${usd(Math.round(sold))} earned ${day(i)}` : "\u00a0"}
        </span>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
          <span className="inline-flex h-6 items-center rounded-full bg-surface px-2.5 t-label text-ink">{seats} empty seats sold</span>
          {delta}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div ref={ref} tabIndex={0} role="slider" aria-label="Open Seats revenue, running total by day" aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={i} aria-valuetext={`${day(i)}: ${usd(Math.round(cum[i] ?? 0))} so far`}
          onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, i + (e.key === "ArrowLeft" ? -1 : 1)))); } }}
          className="relative h-[176px] cursor-crosshair touch-none rounded-[12px] outline-offset-4">
          {[0, 50, 100].map((g) => <span key={g} aria-hidden className="absolute inset-x-0 border-t border-blue-200" style={{ top: `${g}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <path d={`${line} L100,100 L0,100 Z`} fill="#cfe6fb" />
            <path d={line} fill="none" stroke="#2f6aa3" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          <span aria-hidden className="absolute inset-y-0 w-px -translate-x-1/2 bg-blue-700/30 transition-opacity duration-200" style={{ left: `${dotX}%`, opacity: at == null ? 0 : 1 }} />
          <span aria-hidden className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-white bg-blue-700 shadow-[0_1px_3px_rgba(0,10,20,0.25)] transition-[width,height,border-width] duration-200 ${at != null && sold > 0 ? "h-[18px] w-[18px] border-[4px]" : "h-3.5 w-3.5 border-[3px]"}`} style={{ left: `${dotX}%`, top: `${dotY}%` }} />
          <span aria-hidden className="absolute right-0 top-0 -translate-y-1/2 bg-blue-100 pl-2 t-label text-blue-800">{usd(Math.round(max))}</span>
        </div>
        <div className="flex justify-between t-label text-blue-800">
          {[0, Math.round((n - 1) / 2), n - 1].map((k) => <span key={k}>{k === n - 1 ? "Today" : day(k)}</span>)}
        </div>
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

// Tones kept for callers; every tile is now the same flat white card (one hue, no pastels).
export const PASTEL = { lilac: "#ffffff", blue: "#ffffff", yellow: "#ffffff", sand: "#ffffff" } as const;

/** Soft colored KPI tile. With onAction the whole tile is the control: it lifts and brightens on hover, and stays raised while active. */
export function Tile({ label, value, tone, onAction, active }: {
  label: string; value: ReactNode; tone: keyof typeof PASTEL; onAction?: () => void; active?: boolean;
}) {
  const body = (
    <>
      <span className="t-small text-muted">{label}</span>
      <span className="mt-2 t-metric text-ink">{value}</span>
    </>
  );
  const shape = "flex flex-col rounded-[24px] border border-hairline p-6 text-left";
  if (!onAction) return <div className={shape} style={{ background: PASTEL[tone] }}>{body}</div>;
  return (
    <button onClick={onAction} aria-pressed={Boolean(active)}
      className={`${shape} cursor-pointer transition-[transform,box-shadow,filter] duration-200 ease-out-expo hover:border-[#b3b7bb] active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202223] ${active ? "shadow-[inset_0_0_0_2px_#000a14]" : ""}`}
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
                className={`h-9 rounded-full px-3.5 text-[12px] font-medium ${p === days ? "bg-primary text-on-primary" : "bg-secondary text-ink hover:bg-secondary-hover"}`}>{p} days</button>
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
                  className={`h-9 rounded-[10px] text-[12px] tabular-nums transition-colors disabled:opacity-25 ${isStart || isToday ? "bg-primary text-on-primary" : inRange ? "bg-sky-tint text-ink" : "text-ink hover:bg-secondary"}`}>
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
    <div className="flex flex-col gap-6 md:flex-row md:items-stretch md:justify-between md:gap-12">
      <div className="flex min-w-0 flex-col gap-2">
        <span className="flex items-baseline gap-2"><span className="t-metric text-ink">{avg}%</span><span className="t-small text-muted">of seats filled, last {weeks.length} weeks</span></span>
        <span className="min-h-[20px] t-small text-muted">{shown ? (shown.capacity ? `${label(shown)}: ${shown.booked} of ${shown.capacity} seats (${shown.pct}%)` : `${label(shown)}: ${shown.future ? "still to come" : "no classes"}`) : `${booked.toLocaleString()} of ${cap.toLocaleString()} seats booked`}</span>
        <div className="mt-auto flex flex-wrap items-center gap-4 pt-4 t-label text-muted">
          <span className="flex items-center gap-1.5">Emptier
            {[0.15, 0.4, 0.65, 1].map((o) => <span key={o} className="h-3 w-3 rounded-[3px]" style={{ background: `rgba(47,106,163,${o})` }} />)}
            Fuller</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px] bg-subtle-bg" />No classes</span>
        </div>
      </div>
      <div className="flex shrink-0 gap-3" onMouseLeave={() => setHover(null)}>
        <div className="grid grid-rows-7 gap-1.5 pr-1">
          {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => <span key={i} className="flex h-7 items-center t-label text-muted">{d}</span>)}
        </div>
        <div className="grid grid-flow-col grid-rows-7 auto-cols-[28px] gap-1.5" role="img" aria-label={`Seats filled per day, last ${weeks.length} weeks, ${avg}% on average`}>
          {days.map((d, i) => (
            <span key={d.date} onMouseEnter={() => setHover(i)}
              className={`h-7 w-7 rounded-[6px] transition-[outline-color] ${hover === i ? "outline-2 outline-offset-1 outline-ink" : "outline-transparent"}`}
              style={d.future ? { border: "1px dashed #e1e4e6" } : d.pct == null ? { background: "#f8f8f8" } : { background: `rgba(47,106,163,${0.12 + (d.pct / 100) * 0.88})` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
