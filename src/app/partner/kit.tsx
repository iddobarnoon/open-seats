"use client";

import { useEffect, useState, type ReactNode } from "react";
import { IconCamera, IconCard, IconMail, IconMessage } from "@/components/icons";

/** Shared pieces for the partner tabs: cards, titles, and small SVG charts. */

export const card = "rounded-[32px] border border-hairline bg-surface";
export const INK = "#202223", MUTED = "#717171", GRID = "#e2e4e6", SOFT = "#ced0d2";

export function SectionTitle({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div><h2 className="t-h2">{title}</h2>{sub && <p className="mt-1 t-lead">{sub}</p>}</div>
      {action}
    </div>
  );
}

export function CardTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-[20px] font-[460] tracking-[-0.3px] text-ink">{children}</h3>
      {right}
    </div>
  );
}

/** Fetch one insights view for a studio. */
export function useInsights<T>(studioId: string, view: string) {
  const [d, setD] = useState<{ key: string; data: T } | null>(null);
  const key = `${studioId}:${view}`;
  useEffect(() => {
    let alive = true;
    fetch(`/api/partner/${studioId}/insights?view=${view}`).then((r) => r.json()).then((x) => alive && setD({ key, data: x }));
    return () => { alive = false; };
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
