"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AskConcierge } from "../concierge-context";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconClose, IconMail, IconMessage, IconPlus, IconSearch } from "@/components/icons";
import { usd, whenLabel } from "@/lib/time";
import { card, CHANNEL, Legend, SectionTitle, StackBar, useInsights, type ChannelKey } from "../kit";

/**
 * Neighborhood OS home: the CRM. Every guest in one table, a flow from where they came from to where they
 * are now, and a profile panel with everything about the selected guest, including the marketing aimed at them.
 */

type Visit = { at: string; title: string; via: string; paidUsd: number; tender: string };
type Segment = "new" | "regular" | "risk" | "vip" | "convert" | "occasional";
type Guest = {
  id: string; name: string; initials: string; isBiltMember: boolean; known: boolean; segment: Segment;
  visits: number; firstAt: string; lastAt: string; lastDays: number; spendUsd: number; records: number;
  sources: string[]; favoriteClass: string | null; usualTime: string | null;
  payments: { points: number; biltCash: number; card: number; studio: number };
  history: Visit[]; perk: { title: string; detail: string; why: string; costUsd: number } | null; next: string;
};
type GuestData = { studio: { name: string; bookingTool: string }; total: number; recordsMerged: number; returningPct: number; perksReady: number; guests: Guest[] };
type Campaign = { id: string; name: string; channel: ChannelKey; audience: string; status: "active" | "scheduled"; startedDaysAgo: number; sent: number; opened: number; clicked: number; booked: number };
type Automation = { id: string; name: string; channel: ChannelKey; trigger: string; waitHours: number; message: string; offerPoints: number | null; audience: string; status: "running" | "paused" };
type MarketingData = { campaigns: Campaign[]; automations: Automation[] };

/** One marketing motion as it touches one guest. */
type Motion = {
  id: string; kind: "Campaign" | "Automation" | "Perk" | "Note"; name: string; channel: ChannelKey;
  state: "active" | "scheduled" | "paused" | "suggested" | "queued"; stage: string; daysAgo: number | null; detail: string;
};

export const SEG: Record<Segment, { label: string; color: string; soft: string }> = {
  new: { label: "New", color: "#6f93b4", soft: "#dce6f0" },
  regular: { label: "Regular", color: "#d2a92c", soft: "#f6e6ae" },
  convert: { label: "Open Seats convert", color: "#8d9446", soft: "#e6e8cc" },
  vip: { label: "VIP", color: "#a587bb", soft: "#ebe1f2" },
  risk: { label: "At risk", color: "#c97f50", soft: "#f5ddcf" },
  occasional: { label: "Occasional", color: "#a9acaf", soft: "#eceef0" },
};
const SEG_ORDER: Segment[] = ["new", "regular", "convert", "vip", "risk", "occasional"];
const PAY = [
  { key: "studio", label: "Paid at the studio", color: "#ced0d2" }, { key: "points", label: "Bilt Points", color: "#202223" },
  { key: "biltCash", label: "Bilt Cash", color: "#6e7024" }, { key: "card", label: "Bilt Card", color: "#3f6b8a" },
] as const;
type Filter = "all" | Segment;

const DAY = 86400000;
const ago = (d: number) => (d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`);
const shortDate = (t: number) => new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
/** Stable 0..1 from a string, so simulated per-guest states don't change between renders. */
function h01(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

/** Who each campaign or automation audience reaches, in terms of a guest profile. */
function inAudience(audience: string, g: Guest) {
  switch (audience) {
    case "Bilt members within 1 mi": return g.isBiltMember;
    case "All contacts": return g.known;
    case "Opted-in regulars": return g.segment === "regular" || g.segment === "vip";
    case "Lapsed + at risk": return g.segment === "risk" || g.lastDays >= 30;
    case "New members": return g.segment === "new";
    case "At risk of churning": return g.segment === "risk";
    case "Everyone booked": return g.lastDays <= 7;
    default: return false; // e.g. Instagram followers: not tied to a guest profile
  }
}

/** An automation's message as this guest would read it. */
function fill(msg: string, g: Guest, studio: string, points: number | null) {
  const vars: Record<string, string> = {
    studio, class: g.favoriteClass ?? "your class", when: g.usualTime ?? "this week", seats: "3", points: (points ?? 1800).toLocaleString(),
  };
  return msg.replace(/\{(\w+)\}/g, (all, k: string) => vars[k] ?? all);
}

function motionsFor(g: Guest, m: MarketingData, studio: string): Motion[] {
  const out: Motion[] = [];
  for (const c of m.campaigns) {
    if (!inAudience(c.audience, g)) continue;
    if (c.status === "scheduled") {
      out.push({ id: c.id, kind: "Campaign", name: c.name, channel: c.channel, state: "scheduled", stage: `Sends in ${-c.startedDaysAgo} days`, daysAgo: null, detail: c.audience });
      continue;
    }
    const r = h01(g.id + c.id);
    const open = c.opened / Math.max(1, c.sent), click = c.clicked / Math.max(1, c.sent), book = c.booked / Math.max(1, c.sent);
    const stage = r < book * 3 ? "Booked" : r < click * 2 ? "Clicked" : r < open ? "Opened" : "Delivered";
    out.push({ id: c.id, kind: "Campaign", name: c.name, channel: c.channel, state: "active", stage, daysAgo: Math.floor(h01(c.id + g.id) * Math.max(1, c.startedDaysAgo)), detail: c.audience });
  }
  for (const a of m.automations) {
    if (!inAudience(a.audience, g)) continue;
    const offer = a.offerPoints != null ? ` · offer ${a.offerPoints.toLocaleString()} pts` : "";
    if (a.status === "paused") { out.push({ id: a.id, kind: "Automation", name: a.name, channel: a.channel, state: "paused", stage: "Paused", daysAgo: null, detail: fill(a.message, g, studio, a.offerPoints) }); continue; }
    const d = Math.floor(h01(a.id + g.id) * 6);
    out.push({ id: a.id, kind: "Automation", name: a.name, channel: a.channel, state: "active", stage: `Sent ${ago(d)}${offer}`, daysAgo: d, detail: fill(a.message, g, studio, a.offerPoints) });
  }
  if (g.perk) out.push({ id: `perk_${g.id}`, kind: "Perk", name: g.perk.title, channel: "bilt", state: "suggested", stage: "Ready to send", daysAgo: null, detail: g.perk.detail });
  return out;
}

export default function Guests({ studioId }: { studioId: string }) {
  const d = useInsights<GuestData>(studioId, "guests");
  const m = useInsights<MarketingData>(studioId, "marketing");
  if (!d || !m) return <p className="t-body text-muted">Merging guest records…</p>;
  return <CrmView key={studioId} d={d} m={m} />;
}

function CrmView({ d, m }: { d: GuestData; m: MarketingData }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(30);
  const [selId, setSelId] = useState<string | null>(null);
  // The last guest stays rendered while the panel slides shut.
  const [shownId, setShownId] = useState<string | null>(null);
  // Things the owner did in this session: perks sent or skipped, notes queued.
  const [perkState, setPerkState] = useState<Record<string, "sent" | "dismissed">>({});
  const [notes, setNotes] = useState<Record<string, Motion[]>>({});

  const motions = useMemo(() => new Map(d.guests.map((g) => [g.id, motionsFor(g, m, d.studio.name)])), [d, m]);
  const shown = useMemo(() => d.guests.filter((g) => (filter === "all" || g.segment === filter) && g.name.toLowerCase().includes(query.trim().toLowerCase())), [d, filter, query]);
  const sel = d.guests.find((g) => g.id === (selId ?? shownId)) ?? null;
  const open = selId != null;
  const count = (s: Segment) => d.guests.filter((g) => g.segment === s).length;
  const reached = d.guests.filter((g) => (motions.get(g.id) ?? []).some((x) => x.state === "active")).length;

  const pick = (id: string) => { const next = selId === id ? null : id; setSelId(next); if (next) setShownId(next); };
  const close = useCallback(() => setSelId(null), []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, close]);
  const focus = (f: Filter) => { setFilter(f); setLimit(30); };

  return (
    <section className="flex flex-col gap-6">
      {/* A directory first (2026-12-13 review): one search, one filter, then the list; ask the concierge about anyone. */}
      <SectionTitle eyebrow="Neighborhood OS" title="Your guests"
        sub={`${d.total} guests · ${count("new")} new this month · ${count("risk")} at risk. One profile each, from ${d.studio.bookingTool}, Open Seats and Bilt payments.`}
        ask={filter === "all" ? "Who's at risk of churning?" : `Tell me about my ${SEG[filter].label.toLowerCase()} guests and what I should do for them.`} />

      {/* All guests, with the profile sliding in beside it on wide screens (and over it on narrow ones). */}
      <div className="flex items-start">
        <div className={`${card} flex min-w-0 flex-1 flex-col p-6`}>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex min-w-0 flex-1 basis-60 items-center">
              <span className="pointer-events-none absolute left-4 text-muted"><IconSearch size={16} /></span>
              <input value={query} onChange={(e) => { setQuery(e.target.value); setLimit(30); }} placeholder="Search guests by name" aria-label="Search guests"
                className="h-10 w-full rounded-full border border-hairline bg-surface pl-10 pr-4 text-[14px] text-ink outline-none transition-colors duration-200 focus:border-primary" />
            </label>
            <span className="relative inline-flex items-center">
              <select aria-label="Show" value={filter} onChange={(e) => focus(e.target.value as Filter)}
                className="h-10 appearance-none rounded-full border border-hairline bg-surface pl-4 pr-9 text-[14px] font-medium text-ink outline-none hover:border-[#b3b7bb]">
                {(["all", ...SEG_ORDER] as Filter[]).map((s) => <option key={s} value={s}>{s === "all" ? `Everyone (${d.total})` : `${SEG[s].label} (${count(s)})`}</option>)}
              </select>
              <span aria-hidden className="pointer-events-none absolute right-3.5 text-[12px] text-muted">▾</span>
            </span>
          </div>
          <p className="mt-3 t-small text-muted">{open ? "Click the guest again to close" : `${shown.length} shown · click a guest for their profile`}</p>
          <GuestTable guests={shown.slice(0, limit)} motions={motions} selId={selId} onPick={pick} compact={open} />
          {shown.length === 0 && <p className="py-6 t-body text-muted">Nobody matches.</p>}
          {shown.length > limit && (
            <button onClick={() => setLimit((l) => l + 30)} className="mt-4 self-center rounded-full bg-secondary px-5 py-2 t-small text-ink hover:bg-secondary-hover">
              Show {Math.min(30, shown.length - limit)} more
            </button>
          )}
        </div>

        <div aria-hidden onClick={close}
          className={`fixed inset-0 z-40 bg-[rgba(22,22,22,0.18)] transition-opacity duration-300 lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
        <div inert={!open}
          className={`lg:sticky lg:top-6 lg:shrink-0 lg:overflow-x-clip lg:transition-[width] lg:duration-500 lg:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? "lg:w-[396px]" : "lg:w-0"}`}>
          <div className={`fixed inset-y-0 right-0 z-50 w-full max-w-[420px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:static lg:z-auto lg:ml-4 lg:w-[380px] lg:max-w-none lg:transition-opacity lg:duration-300 ${open ? "translate-x-0 lg:opacity-100" : "translate-x-full lg:translate-x-0 lg:opacity-0"}`}>
            {sel && (
              <Profile key={sel.id} g={sel} studioName={d.studio.name} motions={[...(notes[sel.id] ?? []), ...(motions.get(sel.id) ?? [])]}
                perk={perkState[sel.id]} onPerk={(v) => setPerkState((x) => ({ ...x, [sel.id]: v }))}
                onNote={(n) => setNotes((x) => ({ ...x, [sel.id]: [n, ...(x[sel.id] ?? [])] }))} onClose={close} />
            )}
          </div>
        </div>
      </div>

      <GuestFlow guests={d.guests} bookingTool={d.studio.bookingTool} returningPct={d.returningPct} reached={reached} filter={filter} onPick={focus} />
      <div className="flex flex-wrap gap-2">
        <Simulated what="Names and older visits simulated" />
        <Simulated what="Per-guest campaign stages simulated" />
      </div>
    </section>
  );
}

// ---------------- Flow: where guests came from → where they are now ----------------

function GuestFlow({ guests, bookingTool, returningPct, reached, filter, onPick }: {
  guests: Guest[]; bookingTool: string; returningPct: number; reached: number; filter: Filter; onPick: (f: Filter) => void;
}) {
  const [hover, setHover] = useState<Segment | null>(null);
  const primary = (g: Guest) => g.sources[0] ?? "Bilt Card";
  const SRC = [
    { key: bookingTool, label: bookingTool, color: "#202223" },
    { key: "Open Seats", label: "Open Seats", color: "#6e7024" },
    { key: "Bilt Card", label: "Bilt Card only", color: "#3f6b8a" },
  ].filter((s) => guests.some((g) => primary(g) === s.key));
  const flows = SRC.map((s) => SEG_ORDER.map((t) => guests.filter((g) => primary(g) === s.key && g.segment === t).length));
  const srcTotals = flows.map((row) => row.reduce((a, b) => a + b, 0));
  const segTotals = SEG_ORDER.map((_, j) => flows.reduce((a, row) => a + (row[j] ?? 0), 0));
  const total = Math.max(1, guests.length);

  // Geometry in a 1000×H box; bands stretch with the card.
  const H = 260, GAP = 12, W = 1000, NODE = 10;
  const scaleL = (H - GAP * (SRC.length - 1)) / total, scaleR = (H - GAP * (SEG_ORDER.length - 1)) / total;
  const srcY: number[] = [], segY: number[] = [];
  srcTotals.reduce((y, v, i) => { srcY[i] = y; return y + v * scaleL + GAP; }, 0);
  segTotals.reduce((y, v, i) => { segY[i] = y; return y + v * scaleR + GAP; }, 0);
  const segOff = SEG_ORDER.map((_, j) => segY[j] ?? 0);
  const bands: { d: string; seg: Segment; key: string }[] = [];
  flows.forEach((row, i) => {
    let yl = srcY[i] ?? 0;
    row.forEach((n, j) => {
      if (!n) return;
      const seg = SEG_ORDER[j] as Segment;
      const tl = n * scaleL, tr = n * scaleR, yr = segOff[j] ?? 0;
      const x0 = NODE, x1 = W - NODE, mx = W / 2;
      bands.push({ seg, key: `${i}-${j}`, d: `M${x0},${yl} C${mx},${yl} ${mx},${yr} ${x1},${yr} L${x1},${yr + tr} C${mx},${yr + tr} ${mx},${yl + tl} ${x0},${yl + tl} Z` });
      yl += tl; segOff[j] = yr + tr;
    });
  });
  const lit = hover ?? (filter === "all" ? null : filter);
  const srcLabelY = spread(SRC.map((_, i) => (srcY[i] ?? 0) + ((srcTotals[i] ?? 0) * scaleL) / 2), 44, H);
  const segLabelY = spread(SEG_ORDER.map((_, j) => (segY[j] ?? 0) + ((segTotals[j] ?? 0) * scaleR) / 2), 28, H);

  return (
    <div className={`${card} flex flex-col gap-5 p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1 text-[17px] font-[460] tracking-[-0.2px] text-ink">Guest flow</span>
          <span className="t-small text-muted">Where guests first came from, and where they are now</span>
        </div>
        <div className="flex gap-6">
          <div className="text-right"><p className="t-mono text-[28px] leading-none text-positive">{returningPct}%</p><p className="mt-1 t-label text-muted">came back</p></div>
          <div className="text-right"><p className="t-mono text-[28px] leading-none text-ink">{reached}</p><p className="mt-1 t-label text-muted">in a live campaign</p></div>
        </div>
      </div>
      <div className="grid grid-cols-[110px_minmax(0,1fr)_150px] gap-3 sm:grid-cols-[140px_minmax(0,1fr)_170px]" onMouseLeave={() => setHover(null)}>
        <div className="relative" style={{ height: H }}>
          {SRC.map((s, i) => (
            <div key={s.key} className="absolute left-0 right-0 flex flex-col" style={{ top: (srcLabelY[i] ?? 0) - 22 }}>
              <span className="truncate t-small text-muted">{s.label}</span>
              <span className="t-mono text-[17px] leading-tight text-ink">{srcTotals[i]}</span>
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height: H }} role="img"
          aria-label={`Guests by first source and current segment: ${SEG_ORDER.map((s, j) => `${SEG[s].label} ${segTotals[j]}`).join(", ")}`}>
          {SRC.map((s, i) => <rect key={s.key} x={0} y={srcY[i]} width={NODE} height={Math.max(1, (srcTotals[i] ?? 0) * scaleL)} rx={4} fill={s.color} />)}
          {SEG_ORDER.map((s, j) => <rect key={s} x={W - NODE} y={segY[j]} width={NODE} height={Math.max(1, (segTotals[j] ?? 0) * scaleR)} rx={4} fill={SEG[s].color} />)}
          {bands.map((b) => (
            <path key={b.key} d={b.d} fill={SEG[b.seg].color} onMouseEnter={() => setHover(b.seg)}
              className="transition-opacity duration-200" opacity={lit == null ? 0.45 : lit === b.seg ? 0.8 : 0.12} />
          ))}
        </svg>
        <div className="relative" style={{ height: H }}>
          {SEG_ORDER.map((s, j) => (
            <button key={s} onClick={() => onPick(filter === s ? "all" : s)} onMouseEnter={() => setHover(s)}
              className={`absolute left-0 right-0 flex items-center gap-2 rounded-full px-2 text-left transition-colors duration-200 ${filter === s ? "bg-secondary" : "hover:bg-[#f7f8f9]"}`}
              style={{ top: (segLabelY[j] ?? 0) - 13, height: 26 }}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SEG[s].color }} />
              <span className="min-w-0 flex-1 truncate t-small text-ink">{SEG[s].label}</span>
              <span className="t-mono text-[14px] text-ink">{segTotals[j]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Nudge label centers apart so none sit closer than `gap`, keeping them inside 0..height. */
function spread(centers: number[], gap: number, height: number) {
  const out = [...centers];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i] ?? 0, (out[i - 1] ?? 0) + gap);
  const over = (out[out.length - 1] ?? 0) - (height - gap / 2);
  if (over > 0) for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i] ?? 0, height - gap / 2 - (out.length - 1 - i) * gap);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i] ?? 0, gap / 2 + i * gap);
  return out;
}

// ---------------- Table ----------------

function SegChip({ s }: { s: Segment }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1.5 truncate rounded-full px-3 text-[13px] text-ink" style={{ background: SEG[s].soft }}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: SEG[s].color }} />{SEG[s].label}
    </span>
  );
}

function Avatar({ g, size = 36 }: { g: Guest; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-[460] text-ink" style={{ width: size, height: size, fontSize: size * 0.36, background: SEG[g.segment].soft }}>
      {g.initials}
    </span>
  );
}

function ChannelDot({ channel, size = 22 }: { channel: ChannelKey; size?: number }) {
  const c = CHANNEL[channel];
  return <span title={c.label} className="grid shrink-0 place-items-center rounded-full text-white ring-2 ring-surface" style={{ width: size, height: size, background: c.color }}><c.Icon size={size * 0.55} /></span>;
}

const COLS_FULL = "grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_64px_92px] md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.9fr)_52px_92px_76px_84px]";
// With the profile open the table loses about 400px: drop "Came from" and "Visits" (both are in the profile).
const COLS_COMPACT = "grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_64px_92px] md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_92px_76px_84px]";

function GuestTable({ guests, motions, selId, onPick, compact }: {
  guests: Guest[]; motions: Map<string, Motion[]>; selId: string | null; onPick: (id: string) => void; compact: boolean;
}) {
  const COLS = compact ? COLS_COMPACT : COLS_FULL;
  const wide = compact ? "hidden" : "hidden md:block";
  return (
    <div className="mt-4 flex flex-col" role="table" aria-label="Guests">
      <div role="row" className={`grid ${COLS} gap-3 border-b border-hairline px-3 pb-2 t-label text-muted`}>
        <span role="columnheader">Guest</span><span role="columnheader">Segment</span>
        <span role="columnheader" className={wide}>Came from</span>
        <span role="columnheader" className={`${wide} text-right`}>Visits</span>
        <span role="columnheader">Last visit</span>
        <span role="columnheader" className="hidden text-right md:block">Spend</span>
        <span role="columnheader" className="text-right">Marketing</span>
      </div>
      {guests.map((g) => {
        const live = (motions.get(g.id) ?? []).filter((x) => x.state === "active");
        const channels = [...new Set(live.map((x) => x.channel))];
        const on = g.id === selId;
        return (
          <button key={g.id} role="row" aria-selected={on} onClick={() => onPick(g.id)}
            className={`grid ${COLS} items-center gap-3 rounded-[18px] px-3 py-2.5 text-left transition-colors duration-200 ${on ? "bg-secondary" : "hover:bg-[#f7f8f9]"}`}>
            <span role="cell" className="flex min-w-0 items-center gap-2.5"><Avatar g={g} /><span className="truncate text-[15px] text-ink">{g.name}</span></span>
            <span role="cell" className="min-w-0"><SegChip s={g.segment} /></span>
            <span role="cell" className={`${wide} truncate t-small text-muted`}>{g.sources[0] ?? "Bilt Card"}</span>
            <span role="cell" className={`${wide} text-right t-mono text-[15px] text-ink`}>{g.visits}</span>
            <span role="cell" className={`t-small ${g.lastDays >= 14 ? "text-warning" : "text-muted"}`}>{ago(g.lastDays)}</span>
            <span role="cell" className="hidden text-right t-mono text-[15px] text-ink md:block">{usd(Math.round(g.spendUsd))}</span>
            <span role="cell" className="flex items-center justify-end">
              {channels.length === 0 ? <span className="t-label text-muted">—</span>
                : channels.map((c, i) => <span key={c} className={i ? "-ml-1.5" : ""}><ChannelDot channel={c} /></span>)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------- Profile panel ----------------

const STATE_TONE: Record<Motion["state"], { label: string; tone: "neutral" | "dark" | "positive" }> = {
  active: { label: "Live", tone: "positive" }, scheduled: { label: "Scheduled", tone: "neutral" }, paused: { label: "Paused", tone: "neutral" },
  suggested: { label: "Suggested", tone: "dark" }, queued: { label: "Queued", tone: "positive" },
};

function Profile({ g, studioName, motions, perk, onPerk, onNote, onClose }: {
  g: Guest; studioName: string; motions: Motion[]; perk?: "sent" | "dismissed";
  onPerk: (v: "sent" | "dismissed") => void; onNote: (m: Motion) => void; onClose: () => void;
}) {
  const [compose, setCompose] = useState<"sms" | "email" | null>(null);
  const first = g.name.split(" ")[0] ?? g.name;
  const [text, setText] = useState("");
  const [now] = useState(() => Date.now());
  const toggleCompose = (ch: "sms" | "email") => {
    if (compose === ch) { setCompose(null); return; }
    setCompose(ch);
    setText(g.segment === "risk"
      ? `Hi ${first}, we've missed you at ${studioName}. Your usual spot${g.usualTime ? ` on ${g.usualTime}` : ""} is open this week.`
      : `Hi ${first}, thanks for coming to ${studioName}! ${g.favoriteClass ? `${g.favoriteClass} has seats this week.` : "We'd love to see you again."}`);
  };

  // Everything that ever happened with this guest: visits and every message that reached them, newest first.
  const timeline = [
    ...g.history.map((h) => ({ t: new Date(h.at).getTime(), title: h.title, sub: `${h.via} · ${h.tender}`, amount: usd(Math.round(h.paidUsd)), channel: null as ChannelKey | null })),
    ...motions.filter((x) => x.daysAgo != null).map((x) => ({ t: now - (x.daysAgo ?? 0) * DAY, title: x.name, sub: `${CHANNEL[x.channel].label} · ${x.kind} · ${x.stage.split(" · ")[0]}`, amount: "", channel: x.channel })),
  ].sort((a, b) => b.t - a.t);
  const live = motions.filter((x) => x.state !== "suggested" || perk == null);

  const action = "grid h-11 w-14 place-items-center rounded-full text-ink transition-transform duration-200 hover:scale-105";
  return (
    <aside aria-label={`${g.name}, guest profile`}
      className="relative flex h-full flex-col gap-6 overflow-y-auto rounded-l-[24px] bg-[#f3f4f5] p-6 shadow-[0_16px_48px_rgba(0,0,0,0.14)] lg:h-auto lg:max-h-[calc(100vh-48px)] lg:rounded-[24px] lg:shadow-none">
      <button onClick={onClose} aria-label="Close profile"
        className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-surface text-ink transition-transform duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] hover:scale-110">
        <IconClose size={16} />
      </button>
      <div className="flex flex-col items-center gap-3 pt-2 text-center">
        <Avatar g={g} size={84} />
        <div>
          <h2 className="text-[24px] leading-[1.2] tracking-[-0.4px] text-ink">{g.name}</h2>
          <p className="mt-1 t-small text-muted">{g.isBiltMember ? "Bilt member" : "Guest"} · first visit {shortDate(new Date(g.firstAt).getTime())}</p>
        </div>
        <SegChip s={g.segment} />
        <div className="mt-1 flex gap-2">
          <button className={action} style={{ background: "#f5d77a" }} aria-label="Send a perk" title="Send a perk" disabled={!g.perk || perk != null} onClick={() => onPerk("sent")}><IconPlus size={18} /></button>
          <button className={action} style={{ background: "#e6dcef" }} aria-label="Text" title="Text" aria-pressed={compose === "sms"} onClick={() => toggleCompose("sms")}><IconMessage size={18} /></button>
          <button className={action} style={{ background: "#d6e2ec" }} aria-label="Email" title="Email" disabled={!g.known} aria-pressed={compose === "email"} onClick={() => toggleCompose("email")}><IconMail size={18} /></button>
        </div>
        {!g.known && <p className="t-label text-muted">Email unlocks when they book with you directly.</p>}
        <AskConcierge label={`Ask about ${first}`} prompt={`Tell me about ${g.name}: ${g.visits} visits, ${usd(Math.round(g.spendUsd))} spent, last visit ${g.lastDays === 0 ? "today" : `${g.lastDays} days ago`}${g.favoriteClass ? `, likes ${g.favoriteClass}` : ""}. What should I do next for them?`} />
      </div>

      {compose && (
        <div className="flex flex-col gap-3 rounded-[24px] bg-surface p-4">
          <span className="t-label text-muted">{compose === "sms" ? "Text" : "Email"} to {g.name}</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={320} aria-label="Message"
            className="w-full rounded-2xl border border-hairline bg-surface px-3 py-2 text-[15px] text-ink outline-none focus:border-primary" />
          <div className="flex gap-2">
            <Button size="lg" disabled={!text.trim()} onClick={() => {
              onNote({ id: `note_${Date.now()}`, kind: "Note", name: compose === "sms" ? "Text from you" : "Email from you", channel: compose, state: "queued", stage: "Queued just now", daysAgo: 0, detail: text.trim() });
              setCompose(null);
            }}>Queue</Button>
            <Button size="lg" variant="ghost" onClick={() => setCompose(null)}>Cancel</Button>
            <AskConcierge label="Improve it" className="self-center" prompt={`Help me write a ${compose === "sms" ? "text" : "email"} to ${g.name}, a ${SEG[g.segment].label.toLowerCase()} guest${g.usualTime ? ` who usually comes ${g.usualTime}` : ""}. My draft: "${text.trim()}"`} />
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        {[{ v: g.visits, l: "visits" }, { v: usd(Math.round(g.spendUsd)), l: "spent" }, { v: g.lastDays === 0 ? "today" : `${g.lastDays}d ago`, l: "last visit" }].map((s) => (
          <div key={s.l} className="rounded-[20px] bg-surface p-3.5">
            <span className="block truncate t-mono text-[18px] leading-tight text-ink">{s.v}</span>
            <span className="mt-1 block t-label text-muted">{s.l}</span>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="flex items-center gap-0.5 text-[17px] font-[460] text-ink">Marketing now</h3>
          <span className="t-label text-muted">{motions.filter((x) => x.state === "active" || x.state === "queued").length} live</span>
        </div>
        {live.length === 0 && <p className="t-small text-muted">Nothing is reaching {first} right now.</p>}
        {live.map((x) => (
          <div key={x.id} className="flex gap-3 rounded-[20px] bg-surface p-3.5">
            <ChannelDot channel={x.channel} size={30} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[15px] font-[460] leading-snug text-ink">{x.name}</span>
                <Badge tone={STATE_TONE[x.state].tone}>{STATE_TONE[x.state].label}</Badge>
              </div>
              <p className="mt-0.5 t-label text-muted">{x.kind} · {x.stage}</p>
              <p className="mt-1.5 line-clamp-2 t-small text-muted">{x.detail}</p>
              {x.kind === "Perk" && perk == null && g.perk && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => onPerk("sent")}>Send perk</Button>
                  <Button size="sm" variant="ghost" onClick={() => onPerk("dismissed")}>Not now</Button>
                  <span className="t-label text-muted">{g.perk.costUsd ? `about ${usd(g.perk.costUsd)}` : "no cost to you"}</span>
                </div>
              )}
            </div>
          </div>
        ))}
        {perk === "sent" && g.perk && (
          <div className="flex gap-3 rounded-[20px] bg-surface p-3.5">
            <ChannelDot channel="bilt" size={30} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2"><span className="text-[15px] font-[460] text-ink">{g.perk.title}</span><Badge tone="positive">Queued</Badge></div>
              <p className="mt-0.5 t-label text-muted">Perk · in the Bilt app</p>
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <h3 className="text-[17px] font-[460] text-ink">Everything with {first}</h3>
        <ol className="flex flex-col">
          {timeline.map((e, i) => (
            <li key={`${e.t}-${i}`} className="grid grid-cols-[52px_28px_minmax(0,1fr)_auto] items-start gap-2 pb-4 last:pb-0">
              <span className="pt-1 t-label text-muted">{shortDate(e.t)}</span>
              {e.channel ? <ChannelDot channel={e.channel} size={24} />
                : <span className="grid h-6 w-6 place-items-center rounded-full bg-surface"><span className="h-2 w-2 rounded-full bg-primary" /></span>}
              <span className="min-w-0">
                <span className="block truncate text-[15px] text-ink">{e.title}</span>
                <span className="block truncate t-label text-muted">{e.sub}</span>
              </span>
              <span className="t-mono text-[14px] text-ink">{e.amount}</span>
            </li>
          ))}
        </ol>
        {g.history.length < g.visits && <p className="t-label text-muted">{g.visits - g.history.length} older visits from {g.sources[0] ?? "your booking tool"} not shown.</p>}
      </section>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <h3 className="text-[17px] font-[460] text-ink">Patterns</h3>
        <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-4 gap-y-2 t-small">
          <dt className="text-muted">Favorite class</dt><dd className="text-ink">{g.favoriteClass ?? "—"}</dd>
          <dt className="text-muted">Usually</dt><dd className="text-ink">{g.usualTime ?? "—"}</dd>
          <dt className="text-muted">First visit</dt><dd className="text-ink">{whenLabel(g.firstAt)}</dd>
        </dl>
      </section>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <h3 className="text-[17px] font-[460] text-ink">How they pay</h3>
        <StackBar parts={PAY.map((p) => ({ label: p.label, value: g.payments[p.key], color: p.color }))} height={10} />
        <Legend items={PAY.filter((p) => g.payments[p.key] > 0).map((p) => ({ label: `${p.label} ${usd(Math.round(g.payments[p.key]))}`, color: p.color }))} />
      </section>

      <section className="flex flex-col gap-2 border-t border-hairline pt-5">
        <h3 className="text-[17px] font-[460] text-ink">Merged from</h3>
        <div className="flex flex-wrap gap-2">
          {g.sources.map((s) => <span key={s} className="inline-flex h-8 items-center rounded-full bg-surface px-3 text-[14px] text-ink">{s}</span>)}
        </div>
        <p className="t-label text-muted">{g.records} records{g.known ? "" : ". Only their Bilt member number is shared until they book with you directly"}.</p>
      </section>
    </aside>
  );
}
