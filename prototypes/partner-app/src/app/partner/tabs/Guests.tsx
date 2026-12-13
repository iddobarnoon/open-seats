"use client";

import { PillSelect } from "@/components/select";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AskConcierge } from "../concierge-context";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconClose, IconMail, IconMessage, IconSearch } from "@/components/icons";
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
  new: { label: "New", color: "#99d5ff", soft: "#e6f4ff" },
  regular: { label: "Regular", color: "#2f6aa3", soft: "#dcebf8" },
  convert: { label: "Open Seats convert", color: "#4a85c0", soft: "#e1eef9" },
  vip: { label: "VIP", color: "#0c2235", soft: "#d6e2ec" },
  risk: { label: "At risk", color: "#6fa8d8", soft: "#eef5fb" },
  occasional: { label: "Occasional", color: "#a9acaf", soft: "#eceef0" },
};
const SEG_ORDER: Segment[] = ["new", "regular", "convert", "vip", "risk", "occasional"];
const PAY = [
  { key: "studio", label: "Paid at the studio", color: "#ced0d2" }, { key: "points", label: "Bilt Points", color: "#202223" },
  { key: "biltCash", label: "Bilt Cash", color: "#2f6aa3" }, { key: "card", label: "Bilt Card", color: "#99d5ff" },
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

/**
 * One headline number on the guests page, filled like Home's revenue card: no outline, a tinted fill, a colored label
 * over the figure. Good = light blue with an up arrow; bad = deep navy, white type. Clicking filters the directory;
 * while one is picked, the other two fade back.
 */
function GuestStat({ label, value, sub, tone, active, dim, onClick }: { label: string; value: number; sub: string; tone?: "good" | "bad"; active: boolean; dim: boolean; onClick: () => void }) {
  const look = tone === "good" ? { box: "bg-blue-100 hover:bg-blue-200/70", label: "text-blue-700", value: "text-ink", sub: "text-blue-800" }
    : tone === "bad" ? { box: "bg-blue-900 hover:bg-blue-800", label: "text-blue-300", value: "text-white", sub: "text-white/80" }
      : { box: "bg-[#f3f4f5] hover:bg-[#eceef0]", label: "text-muted", value: "text-ink", sub: "text-muted" };
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`flex flex-col rounded-[24px] p-6 text-left transition-[background-color,opacity] duration-200 ${look.box} ${dim ? "opacity-45 hover:opacity-80" : ""}`}>
      <span className={`t-small font-medium ${look.label}`}>{label}</span>
      <span className={`mt-2 flex items-center gap-2 t-metric ${look.value}`}>
        {tone === "good" && <svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-blue-700"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>}
        {value}
      </span>
      <span className={`mt-1 t-small ${look.sub}`}>{sub}</span>
    </button>
  );
}

export default function Guests({ studioId }: { studioId: string }) {
  const d = useInsights<GuestData>(studioId, "guests");
  const m = useInsights<MarketingData>(studioId, "marketing");
  if (!d || !m) return <p className="t-body text-muted">Merging guest records…</p>;
  return <CrmView key={studioId} studioId={studioId} d={d} m={m} />;
}

function CrmView({ studioId, d, m }: { studioId: string; d: GuestData; m: MarketingData }) {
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
        ask={filter === "all" ? "Who's at risk of churning?" : `Tell me about my ${SEG[filter].label.toLowerCase()} guests and what I should do for them.`} />

      {/* Guest flow first (2026-12-13 review: "move guest flow to the top of the CRM page"). */}
      <GuestFlow guests={d.guests} bookingTool={d.studio.bookingTool} returningPct={d.returningPct} reached={reached} filter={filter} onPick={focus} />

      {/* The three numbers that matter, each a filter: the good one in blue with an up arrow, the bad one in dark ink. */}
      <div className="grid gap-4 sm:grid-cols-3">
        <GuestStat label="Guests" value={d.total} sub="One profile each" active={filter === "all"} dim={filter !== "all"} onClick={() => focus("all")} />
        <GuestStat label="New this month" value={count("new")} sub="First visit in the last 30 days" tone="good" active={filter === "new"} dim={filter !== "all" && filter !== "new"} onClick={() => focus(filter === "new" ? "all" : "new")} />
        <GuestStat label="At risk" value={count("risk")} sub={count("risk") ? "Worth a message this week" : "Nobody right now"} tone="bad" active={filter === "risk"} dim={filter !== "all" && filter !== "risk"} onClick={() => focus(filter === "risk" ? "all" : "risk")} />
      </div>

      {/* All guests, with the profile sliding in beside it on wide screens (and over it on narrow ones). */}
      <div className="flex items-start">
        <div className={`${card} flex min-w-0 flex-1 flex-col p-6`}>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex min-w-0 flex-1 basis-60 items-center">
              <span className="pointer-events-none absolute left-4 text-muted"><IconSearch size={16} /></span>
              <input value={query} onChange={(e) => { setQuery(e.target.value); setLimit(30); }} placeholder="Search guests by name" aria-label="Search guests"
                className="h-10 w-full rounded-full border border-hairline bg-surface pl-10 pr-4 text-[14px] text-ink outline-none transition-colors duration-200 focus:border-primary" />
            </label>
            <PillSelect label="Show" value={filter} onChange={(v) => focus(v as Filter)} menuWidth={240}
              options={(["all", ...SEG_ORDER] as Filter[]).map((s) => ({ value: s, label: s === "all" ? "Everyone" : SEG[s].label, sub: s === "all" ? d.total : count(s) }))}
              renderValue={(o) => <>{o?.label} <span className="font-normal text-muted">{o?.sub}</span></>} />
          </div>
          <div className="mt-3" />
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
              <Profile key={sel.id} studioId={studioId} g={sel} studioName={d.studio.name} motions={[...(notes[sel.id] ?? []), ...(motions.get(sel.id) ?? [])]}
                perk={perkState[sel.id]} onPerk={(v) => setPerkState((x) => ({ ...x, [sel.id]: v }))}
                onNote={(n) => setNotes((x) => ({ ...x, [sel.id]: [n, ...(x[sel.id] ?? [])] }))} onClose={close} />
            )}
          </div>
        </div>
      </div>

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
    { key: "Open Seats", label: "Open Seats", color: "#2f6aa3" },
    { key: "Bilt Card", label: "Bilt Card only", color: "#99d5ff" },
  ].filter((s) => guests.some((g) => primary(g) === s.key));
  // Only segments with guests; a segment with nobody would leave a gap with no node.
  const SEGS = SEG_ORDER.filter((t) => guests.some((g) => g.segment === t));
  const flows = SRC.map((s) => SEGS.map((t) => guests.filter((g) => primary(g) === s.key && g.segment === t).length));
  const srcTotals = flows.map((row) => row.reduce((a, b) => a + b, 0));
  const segTotals = SEGS.map((_, j) => flows.reduce((a, row) => a + (row[j] ?? 0), 0));

  // Every node is at least one label tall, so each label sits exactly beside its node (2026-12-13 review: things
  // didn't line up). The rest of the height is shared by guest count. Bands split each node by their share of it.
  const H = 280, GAP = 8, W = 1000, NODE = 8, MIN = 26;
  const layout = (totals: number[]) => {
    const free = H - GAP * (totals.length - 1) - MIN * totals.length;
    const sum = Math.max(1, totals.reduce((x, y) => x + y, 0));
    const hs = totals.map((v) => MIN + (v / sum) * free);
    const ys = hs.map((_, i) => hs.slice(0, i).reduce((x, y) => x + y + GAP, 0));
    return { hs, ys };
  };
  const L = layout(srcTotals), R = layout(segTotals);
  const segOff = [...R.ys];
  const bands: { d: string; seg: Segment; key: string }[] = [];
  flows.forEach((row, i) => {
    let yl = L.ys[i] ?? 0;
    row.forEach((n, j) => {
      if (!n) return;
      const seg = SEGS[j] as Segment;
      const tl = (n / Math.max(1, srcTotals[i] ?? 1)) * (L.hs[i] ?? 0), tr = (n / Math.max(1, segTotals[j] ?? 1)) * (R.hs[j] ?? 0), yr = segOff[j] ?? 0;
      const x0 = NODE, x1 = W - NODE, mx = W / 2;
      bands.push({ seg, key: `${i}-${j}`, d: `M${x0},${yl} C${mx},${yl} ${mx},${yr} ${x1},${yr} L${x1},${yr + tr} C${mx},${yr + tr} ${mx},${yl + tl} ${x0},${yl + tl} Z` });
      yl += tl; segOff[j] = yr + tr;
    });
  });
  const lit = hover ?? (filter === "all" ? null : filter);

  return (
    <div className={`${card} flex flex-col gap-5 p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1 t-h3 text-ink">Guest flow</span>
          <span className="t-small text-muted">Where guests first came from, and where they are now</span>
        </div>
        <div className="flex gap-6">
          <div className="text-right"><p className="t-metric text-positive">{returningPct}%</p><p className="mt-1 t-label text-muted">came back</p></div>
          <div className="text-right"><p className="t-metric text-ink">{reached}</p><p className="mt-1 t-label text-muted">in a live campaign</p></div>
        </div>
      </div>
      <div className="grid grid-cols-[120px_minmax(0,1fr)_170px] gap-3" onMouseLeave={() => setHover(null)}>
        <div className="relative" style={{ height: H }}>
          {SRC.map((s, i) => (
            <div key={s.key} className="absolute inset-x-0 flex items-center justify-between gap-2 pe-1" style={{ top: L.ys[i], height: L.hs[i] }}>
              <span className="truncate t-small text-muted">{s.label}</span>
              <span className="t-small tabular-nums text-ink">{srcTotals[i]}</span>
            </div>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height: H }} role="img"
          aria-label={`Guests by first source and current segment: ${SEGS.map((s, j) => `${SEG[s].label} ${segTotals[j]}`).join(", ")}`}>
          {bands.map((b) => (
            <path key={b.key} d={b.d} fill={SEG[b.seg].color} onMouseEnter={() => setHover(b.seg)}
              className="transition-opacity duration-200" opacity={lit == null ? 0.35 : lit === b.seg ? 0.75 : 0.08} />
          ))}
          {SRC.map((s, i) => <rect key={s.key} x={0} y={L.ys[i]} width={NODE} height={L.hs[i]} fill={s.color} />)}
          {SEGS.map((s, j) => <rect key={s} x={W - NODE} y={R.ys[j]} width={NODE} height={R.hs[j]} fill={SEG[s].color} />)}
        </svg>
        <div className="relative" style={{ height: H }}>
          {SEGS.map((s, j) => (
            <button key={s} onClick={() => onPick(filter === s ? "all" : s)} onMouseEnter={() => setHover(s)}
              className={`absolute inset-x-0 flex items-center gap-2 rounded-lg px-2 text-left transition-colors duration-200 ${filter === s ? "bg-secondary" : "hover:bg-[#f7f8f9]"}`}
              style={{ top: R.ys[j], height: R.hs[j] }}>
              <span className="min-w-0 flex-1 truncate t-small text-ink">{SEG[s].label}</span>
              <span className="t-small tabular-nums text-ink">{segTotals[j]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------- Table ----------------

function SegChip({ s }: { s: Segment }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1.5 truncate rounded-full px-3 text-[12px] text-ink" style={{ background: SEG[s].soft }}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: SEG[s].color }} />{SEG[s].label}
    </span>
  );
}

function Avatar({ g, size = 36 }: { g: Guest; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-medium text-ink" style={{ width: size, height: size, fontSize: size * 0.36, background: SEG[g.segment].soft }}>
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

function Profile({ studioId, g, studioName, motions, perk, onPerk, onNote, onClose }: {
  studioId: string; g: Guest; studioName: string; motions: Motion[]; perk?: "sent" | "dismissed";
  onPerk: (v: "sent" | "dismissed") => void; onNote: (m: Motion) => void; onClose: () => void;
}) {
  const [compose, setCompose] = useState<"sms" | "email" | null>(null);
  const [planning, setPlanning] = useState(false);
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
          <h2 className="t-h2 text-ink">{g.name}</h2>
          <p className="mt-1 t-small text-muted">{g.isBiltMember ? "Bilt member" : "Guest"} · first visit {shortDate(new Date(g.firstAt).getTime())}</p>
        </div>
        <SegChip s={g.segment} />
        <div className="mt-1 flex gap-2">
          <button className={action} style={{ background: "#e6f4ff" }} aria-label="Text" title="Text" aria-pressed={compose === "sms"} onClick={() => toggleCompose("sms")}><IconMessage size={18} /></button>
          <button className={action} style={{ background: "#e6f4ff" }} aria-label="Email" title="Email" disabled={!g.known} aria-pressed={compose === "email"} onClick={() => toggleCompose("email")}><IconMail size={18} /></button>
        </div>
        {!g.known && <p className="t-label text-muted">Email unlocks when they book with you directly.</p>}
        <Button size="lg" variant={planning ? "secondary" : "primary"} aria-expanded={planning} onClick={() => setPlanning(!planning)}>
          {planning ? "Hide campaign" : g.segment === "risk" ? `Win ${first} back` : `Campaign for ${first}`}
        </Button>
        <AskConcierge label={`Ask about ${first}`} prompt={`Tell me about ${g.name}: ${g.visits} visits, ${usd(Math.round(g.spendUsd))} spent, last visit ${g.lastDays === 0 ? "today" : `${g.lastDays} days ago`}${g.favoriteClass ? `, likes ${g.favoriteClass}` : ""}. What should I do next for them?`} />
      </div>

      {planning && <PersonalCampaignCard key={g.id} studioId={studioId} g={g} onLaunch={(ms) => { ms.forEach(onNote); setPlanning(false); }} />}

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
            <span className="block truncate t-mono text-[16px] leading-tight text-ink">{s.v}</span>
            <span className="mt-1 block t-label text-muted">{s.l}</span>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="flex items-center gap-0.5 t-h3 text-ink">Marketing now</h3>
          <span className="t-label text-muted">{motions.filter((x) => x.state === "active" || x.state === "queued").length} live</span>
        </div>
        {live.length === 0 && <p className="t-small text-muted">Nothing is reaching {first} right now.</p>}
        {live.map((x) => {
          // Campaigns and automations open where they live, in Marketing, scrolled to and outlined.
          const href = x.kind === "Campaign" || x.kind === "Automation" ? `/partner/marketing?studio=${studioId}&focus=${encodeURIComponent(x.id)}` : null;
          const head = (
            <>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[15px] font-medium leading-snug text-ink">{x.name}</span>
                <Badge tone={STATE_TONE[x.state].tone}>{STATE_TONE[x.state].label}</Badge>
              </div>
              <p className="mt-0.5 t-label text-muted">{x.kind} · {x.stage}</p>
              <p className="mt-1.5 line-clamp-2 t-small text-muted">{x.detail}</p>
            </>
          );
          return (
          <div key={x.id} className={`flex gap-3 rounded-[20px] bg-surface p-3.5 ${href ? "relative border border-hairline transition-colors hover:border-ink" : ""}`}>
            <ChannelDot channel={x.channel} size={30} />
            <div className="min-w-0 flex-1">
              {href ? <Link href={href} className="block after:absolute after:inset-0 after:rounded-[20px]" aria-label={`Open ${x.name} in Marketing`}>{head}</Link> : head}
              {x.kind === "Perk" && perk == null && g.perk && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => onPerk("sent")}>Send perk</Button>
                  <Button size="sm" variant="ghost" onClick={() => onPerk("dismissed")}>Not now</Button>
                  <span className="t-label text-muted">{g.perk.costUsd ? `about ${usd(g.perk.costUsd)}` : "no cost to you"}</span>
                </div>
              )}
            </div>
          </div>
          );
        })}
        {perk === "sent" && g.perk && (
          <div className="flex gap-3 rounded-[20px] bg-surface p-3.5">
            <ChannelDot channel="bilt" size={30} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2"><span className="text-[15px] font-medium text-ink">{g.perk.title}</span><Badge tone="positive">Queued</Badge></div>
              <p className="mt-0.5 t-label text-muted">Perk · in the Bilt app</p>
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <h3 className="t-h3 text-ink">Everything with {first}</h3>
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
        <h3 className="t-h3 text-ink">Patterns</h3>
        <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-4 gap-y-2 t-small">
          <dt className="text-muted">Favorite class</dt><dd className="text-ink">{g.favoriteClass ?? "—"}</dd>
          <dt className="text-muted">Usually</dt><dd className="text-ink">{g.usualTime ?? "—"}</dd>
          <dt className="text-muted">First visit</dt><dd className="text-ink">{whenLabel(g.firstAt)}</dd>
        </dl>
      </section>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <h3 className="t-h3 text-ink">How they pay</h3>
        <StackBar parts={PAY.map((p) => ({ label: p.label, value: g.payments[p.key], color: p.color }))} height={10} />
        <Legend items={PAY.filter((p) => g.payments[p.key] > 0).map((p) => ({ label: `${p.label} ${usd(Math.round(g.payments[p.key]))}`, color: p.color }))} />
      </section>

      <section className="flex flex-col gap-2 border-t border-hairline pt-5">
        <h3 className="t-h3 text-ink">Merged from</h3>
        <div className="flex flex-wrap gap-2">
          {g.sources.map((s) => <span key={s} className="inline-flex h-8 items-center rounded-full bg-surface px-3 text-[14px] text-ink">{s}</span>)}
        </div>
        <p className="t-label text-muted">{g.records} records{g.known ? "" : ". Only their Bilt member number is shared until they book with you directly"}.</p>
      </section>
    </aside>
  );
}

// ---- Personal campaign: everything about one guest, and messages written for them alone ----

type CampaignSignal = { label: string; value: string; detail: string; simulated?: boolean };
type CampaignStep = { day: number; channel: "sms" | "email" | "bilt"; title: string; message: string; offer: string | null; costUsd: number };
type PersonalPlan = {
  guestId: string; name: string; goal: string; headline: string;
  cadence: { usualGapDays: number | null; daysSince: number; overdueX: number | null };
  visits: { daysAgo: number; title: string; via: string }[];
  signals: CampaignSignal[]; hold: { sessionId: string; label: string; seatsLeft: number } | null;
  steps: CampaignStep[]; worthUsd: number; by: "claude" | "rules";
};

/**
 * Pulls every piece of data on one guest and drafts a short sequence written for them alone (2026-12-13: "pull
 * every piece of data on them and personalize the fuck out of some win-back campaign"). Evidence first, as pictures:
 * their visits on a timeline with the gap, the facts the messages use, then the touches, each editable.
 */
function PersonalCampaignCard({ studioId, g, onLaunch }: { studioId: string; g: Guest; onLaunch: (m: Motion[]) => void }) {
  const [plan, setPlan] = useState<PersonalPlan | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [off, setOff] = useState<Set<number>>(new Set());
  useEffect(() => {
    let live = true;
    fetch(`/api/partner/${studioId}/guests/${g.id}/campaign`, { method: "POST" })
      .then(async (r) => { const j = await r.json(); if (!live) return; if (!r.ok) setErr(j.error); else setPlan(j as PersonalPlan); })
      .catch(() => live && setErr("Couldn't draft a campaign right now."));
    return () => { live = false; };
  }, [studioId, g.id]);

  if (err) return <div className="rounded-[24px] bg-surface p-4 t-small text-warning">{err}</div>;
  if (!plan) {
    return (
      <div className="flex flex-col gap-3 rounded-[24px] bg-surface p-4" aria-busy>
        <span className="t-small text-muted">Reading {g.visits} visits, payments and Bilt activity…</span>
        {[0, 1, 2].map((i) => <span key={i} className="h-12 animate-pulse rounded-2xl bg-secondary" />)}
      </div>
    );
  }
  const steps = plan.steps.map((s, i) => ({ ...s, i, message: edits[i] ?? s.message }));
  const chosen = steps.filter((s) => !off.has(s.i));
  const cost = chosen.reduce((a, s) => a + s.costUsd, 0);

  return (
    <div className="flex flex-col gap-4 rounded-[24px] bg-surface p-4">
      <p className="t-body font-medium text-ink [text-wrap:pretty]">{plan.headline}</p>
      <ol className="flex flex-col">
        {steps.map((s, k) => {
          const on = !off.has(s.i);
          return (
            <li key={s.i} className="grid grid-cols-[30px_minmax(0,1fr)] gap-x-3">
              <div className="flex flex-col items-center">
                <ChannelDot channel={s.channel} size={30} />
                {k < steps.length - 1 && <span className="my-1 w-px flex-1 bg-hairline" />}
              </div>
              <div className={`flex flex-col gap-1.5 pb-4 transition-opacity ${on ? "" : "opacity-40"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-medium text-ink">{s.title}</span>
                  <label className="flex items-center gap-1.5 t-label text-muted">
                    {s.day === 0 ? "Today" : `Day ${s.day}`}
                    <input type="checkbox" checked={on} aria-label={`Include ${s.title}`} className="accent-[#2f6aa3]"
                      onChange={() => setOff((o) => { const n = new Set(o); if (n.has(s.i)) n.delete(s.i); else n.add(s.i); return n; })} />
                  </label>
                </div>
                <textarea value={s.message} disabled={!on} rows={Math.max(2, Math.ceil(s.message.length / 34))} aria-label={`${s.title} message`}
                  onChange={(e) => setEdits((x) => ({ ...x, [s.i]: e.target.value }))}
                  className="w-full resize-none overflow-hidden rounded-2xl border border-hairline bg-surface px-3 py-2 text-[14px] leading-5 text-ink outline-none [field-sizing:content] focus:border-primary" />
                {s.offer && <span className="self-start rounded-full bg-blue-100 px-2.5 py-0.5 t-label text-blue-800">{s.offer}</span>}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
        <Button size="lg" disabled={!chosen.length} onClick={() => onLaunch(chosen.map((s) => ({
          id: `pc_${g.id}_${s.i}_${Date.now()}`, kind: "Note", name: s.title, channel: s.channel, state: "queued",
          stage: s.day === 0 ? "Sends today" : `Sends on day ${s.day}`, daysAgo: s.day === 0 ? 0 : null, detail: s.message.trim(),
        })))}>Launch {chosen.length} {chosen.length === 1 ? "message" : "messages"}</Button>
        <span className="t-label text-muted">
          {cost ? `About ${usd(cost)} in points` : "No cost to you"} · {g.name.split(" ")[0]} is worth about {usd(plan.worthUsd)} a year
        </span>
      </div>
    </div>
  );
}
