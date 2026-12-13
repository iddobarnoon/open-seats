"use client";

import { useState, type ReactNode } from "react";
import { AskConcierge, useOnScreen } from "../concierge-context";
import { useSchedulePlan } from "../schedule-plan";
import { ScheduleEditor, useScheduleData, YourPlan, type EditorOpen } from "../schedule-editor";
import { Badge, Button, PlannedTag } from "@/components/ui";

/** Up arrow for "this adds money": a plain stroke glyph, no sparkle. */
function UpArrow({ size = 12, className = "" }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>;
}

const UNIT_SHORT: Record<string, string> = { "a week": "/wk", "a month": "/mo", "up front": "up front" };

/** What a suggestion is worth, as a quiet chip: arrow, amount, unit. */
function ImpactChip({ usd: v, unit, muted }: { usd: number; unit: string; muted?: boolean }) {
  return (
    <span aria-label={`Adds ${usd(v)} ${unit}`} className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full pl-2.5 pr-3 t-small t-mono font-medium ${muted ? "bg-secondary text-muted" : "bg-blue-100 text-blue-800"}`}>
      <UpArrow /><span>{usd(v)}{unit === "up front" ? <span className="font-normal opacity-70"> up front</span> : <span className="font-normal opacity-70">{UNIT_SHORT[unit] ?? unit}</span>}</span>
    </span>
  );
}
import { IconPlus } from "@/components/icons";
import type { SuggestionAction } from "@/lib/neighborhood";
import { hourLabel, usd } from "@/lib/time";
import { card, Delta, MetricWidget, Money, SectionTitle, useHoverIntent, useInsights } from "../kit";

type Cell = { dow: number; hour: number; members: number; asks: number; yourClass: string | null; yourFillPct: number | null; nearClass: string | null };
type Theme = { key: string; label: string; slot: string; count: number; prev: number; quotes: string[] };
type Suggestion = import("@/lib/neighborhood").Suggestion;
type Proof = import("@/lib/neighborhood").Proof;
type Data = {
  studio: { name: string; category: string; neighborhood: string };
  totals: { asks30: number; asksPrev: number; membersNearby: number; expiringBiltCashUsd: number; topGap: string | null; topGapMembers: number };
  heat: Cell[]; hours: number[]; themes: Theme[];
  habits: { category: string; pct: number; when: string }[];
  schedule: { key: string; title: string; slot: string; fillPct: number | null; trend: number; demand: number; firstDate: string | null; onOpenSeats: boolean; call: string }[];
  suggestions: Suggestion[];
};

const DOWS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DOW_INDEX = [1, 2, 3, 4, 5, 6, 0];
const KIND: Record<Suggestion["kind"], { label: string; glyph: string }> = {
  add: { label: "Add a class", glyph: "+" }, move: { label: "Move a class", glyph: "→" }, remove: { label: "Pause a class", glyph: "Ⅱ" }, package: { label: "New class pack", glyph: "4×" },
};

/** Demand insights. Lives inside the Marketing page (`embedded`), where it drops its own page title.
 *  The suggestions drawn from it live on Home, as next week's schedule. */
export default function Demand({ studioId, embedded }: { studioId: string; q: string; embedded?: boolean }) {
  const d = useInsights<Data>(studioId, "demand");
  if (!d) return <p className="t-body text-muted">Reading demand…</p>;
  const t = d.totals;
  return (
    <section className="flex flex-col gap-6">
      <SectionTitle eyebrow={embedded ? undefined : "Neighborhood OS"} title={embedded ? `Demand near ${d.studio.neighborhood}` : "Demand insights"}
        action={<AskConcierge label="Ask about next week" prompt={`What should I change in next week's schedule, given demand near ${d.studio.neighborhood}?`} />} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricWidget title="Concierge asks, 30 days" value={t.asks30}><Delta now={t.asks30} prev={t.asksPrev} label="vs before" /></MetricWidget>
        <MetricWidget title="Busiest hour you don't teach" ask={t.topGap ? `Should I add a class for ${t.topGap}? ${t.topGapMembers} members want it and I don't offer it.` : "Where are the gaps between my schedule and demand?"} value={t.topGap ?? "—"} sub={t.topGap ? `${t.topGapMembers} members want it` : undefined} />
        <MetricWidget title="Bilt Cash expiring nearby" ask="Who near me has Bilt Cash expiring this month, and how do I get them in?" value={<Money value={t.expiringBiltCashUsd} className="t-metric" />} sub="This month" />
      </div>

      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Heatmap cells={d.heat} hours={d.hours} />
        <Themes themes={d.themes} />
      </section>

    </section>
  );
}

export type ScheduleSuggestion = Suggestion;

const MODE: Record<SuggestionAction["kind"], EditorOpen["mode"]> = { add: "add", move: "move", pause: "pause", pack: "pack" };
const CTA: Record<SuggestionAction["kind"], string> = { add: "Add to next week", move: "Move it", pause: "Pause it", pack: "Set up the pack" };

/**
 * Suggestions on Home (was "Next week's schedule"). Each row says plainly whether it's a concierge suggestion
 * (sky dashed), already in your plan (solid ink check) or skipped (grey), and opens to the evidence and Add / Not now.
 * Opening a row makes it the on-screen context, so the concierge button offers to ask about it.
 */
export function NextWeekSchedule({ studioId, items, more }: { studioId: string; items: Suggestion[]; more?: ReactNode }) {
  const hover = useHoverIntent();
  const { decisions, decide } = useSchedulePlan(studioId);
  const data = useScheduleData(studioId);
  const [editor, setEditor] = useState<EditorOpen | null>(null);
  // In your plan = a saved schedule change or pack made from this suggestion; skipped stays in the browser.
  const fromServer = new Set([...(data?.changes.filter((c) => c.status === "active").map((c) => c.suggestionId) ?? []), ...(data?.packs.map((p) => p.suggestionId) ?? [])]);
  const done: Record<string, "approved" | "skipped"> = {};
  for (const s of items) {
    if (fromServer.has(s.id)) done[s.id] = "approved";
    else if (decisions[s.id] === "skipped") done[s.id] = "skipped";
  }
  // The headline adds only the weekly ideas still open: not skipped, not already in the plan. A pack pays once, so its
  // row shows its own up-front amount instead.
  const openWeekly = items.filter((s) => !done[s.id] && s.impactUnit === "a week" && s.impactUsd > 0);
  const total = openWeekly.reduce((a, s) => a + s.impactUsd, 0);
  const planned = items.filter((s) => done[s.id] === "approved").length;
  const openItem = items.find((s) => s.id === hover.open);
  useOnScreen(openItem ? { title: openItem.title, sub: "Suggestion for next week" } : null);
  return (
    <div className={`${card} flex flex-col p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="t-h3 text-ink">Suggestions</span>
          <span className="t-small text-muted">Class ideas for next week, from what nearby members book and ask for{planned ? ` · ${planned} in your plan` : ""}</span>
        </div>
        {total > 0 && (
          <div className="flex flex-col items-end">
            <span className="flex items-center gap-2"><UpArrow size={22} className="text-blue-600" /><span className="t-metric text-ink">{usd(total)}</span></span>
            <span className="mt-1 t-small text-muted">a week if you add the {openWeekly.length === 1 ? "open class idea" : `${openWeekly.length} open class ideas`}</span>
          </div>
        )}
      </div>
      {items.length === 0 && <p className="mt-4 t-small text-muted">No new ideas this week. Your schedule matches what members nearby want.</p>}
      <div className="mt-4 flex flex-col gap-2" onMouseLeave={hover.leave}>
        {items.map((s) => {
          const state = done[s.id];
          const isOpen = hover.open === s.id;
          const look = state === "approved" ? "border border-primary bg-surface" : state === "skipped" ? "border border-hairline bg-subtle-bg opacity-60" : "border border-hairline bg-surface hover:border-[#b3b7bb]";
          return (
            <div key={s.id} onMouseEnter={() => hover.enter(s.id)} className={`rounded-[20px] transition-colors duration-200 ${look}`}>
              <button type="button" aria-expanded={isOpen} onClick={() => hover.toggle(s.id)} className="flex w-full items-center gap-4 rounded-[20px] px-5 py-4 text-left">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-medium text-ink">{s.title}</span>
                  <span className="t-label text-muted">{KIND[s.kind].label}</span>
                </span>
                {state === "approved" ? <PlannedTag /> : state === "skipped" ? <Badge>Skipped</Badge> : null}
                {s.impactUsd > 0 && <ImpactChip usd={s.impactUsd} unit={s.impactUnit} muted={state === "skipped"} />}
              </button>
              <div inert={!isOpen} className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                <div className="min-h-0 overflow-hidden">
                  <div className="mx-4 mb-4 rounded-[16px] bg-surface p-5">
                    <ProofChart proof={s.proof} />
                    {s.math && <p className="mt-4 border-t border-hairline pt-3 t-small text-muted">{s.math}</p>}
                    <div className="mt-5 flex flex-wrap gap-2">
                      {!state && <Button size="lg" onClick={() => { setEditor({ mode: MODE[s.action.kind], action: s.action, suggestionId: s.id, title: s.title }); hover.close(); }}><IconPlus size={14} />{CTA[s.action.kind]}</Button>}
                      <AskConcierge label="Ask about this" prompt={`Tell me more about this suggestion: ${s.title}. ${s.reason}`} about={{ title: s.title, sub: "Suggestion for next week" }} />
                      {!state && <Button size="lg" variant="ghost" onClick={() => { decide(s.id, "skipped"); hover.close(); }}>Not now</Button>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {data && <YourPlan studioId={studioId} data={data} />}
      {more}
      {data && editor && <ScheduleEditor key={JSON.stringify(editor)} studioId={studioId} data={data} open={editor} onClose={() => setEditor(null)} />}
    </div>
  );
}

/** The reason behind a suggestion, drawn rather than written: demand by hour on one day, or a few bars side by side.
 *  Under it, one line on where the numbers come from. */
const HATCH = "#cfe6fb"; // flat blue-200: "you already run a class here"
function ProofChart({ proof }: { proof: Proof }) {
  if (proof.kind === "hours") {
    const max = Math.max(1, ...proof.cols.map((c) => c.value));
    const pick = proof.cols.find((c) => c.tone === "pick");
    const hasCovered = proof.cols.some((c) => c.tone === "yours" || c.tone === "covered");
    return (
      <figure className="flex flex-col gap-3">
        <figcaption className="t-small text-muted">{proof.title}</figcaption>
        <div className="flex h-28 items-end gap-1" role="img" aria-label={`${proof.title}. Suggested: ${pick?.label ?? ""}, ${pick?.value ?? 0} members.`}>
          {proof.cols.map((c, i) => (
            <div key={c.label} title={`${c.label}: ${c.value}${c.note ? `, ${c.note}` : ""}`} className="relative flex h-full flex-1 flex-col items-center justify-end">
              {c.tone === "pick" && <span className="absolute t-mono text-[12px] text-blue" style={{ bottom: `calc(${(c.value / max) * 100}% + 4px)` }}>{c.value}</span>}
              <div className={`mo-grow-y w-full rounded-t-[4px] ${c.tone === "pick" ? "bg-sky" : c.tone === "plain" ? "bg-[#e1e4e6]" : ""} ${c.tone === "yours" ? "border-x border-t border-[#8f9294]" : ""}`}
                style={{ height: `${Math.max(3, (c.value / max) * 100)}%`, "--i": i, ...(c.tone === "yours" || c.tone === "covered" ? { background: HATCH } : {}) } as React.CSSProperties} />
            </div>
          ))}
        </div>
        <div className="flex gap-1">
          {proof.cols.map((c, i) => (
            <span key={c.label} className={`flex-1 text-center t-label tabular-nums ${c.tone === "pick" ? "font-medium text-ink" : "text-muted"}`}>{i % 2 === 0 || c.tone === "pick" ? c.label : ""}</span>
          ))}
        </div>
        <div className="flex flex-wrap gap-4 t-label text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-sky" />{pick ? `Suggested time: ${pick.label}` : "Suggested time"}</span>
          {hasCovered && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: HATCH }} />You already run a class</span>}
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#e1e4e6]" />Members asking, no class from you</span>
        </div>
      </figure>
    );
  }
  const max = Math.max(1, ...proof.bars.map((b) => b.max ?? b.value));
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="t-small text-muted">{proof.title}</figcaption>
      {proof.bars.map((b, i) => (
        <div key={b.label} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] text-ink">{b.label}</span>
            <span className={`t-mono text-[15px] ${b.tone === "pick" ? "font-medium text-blue" : "text-ink"}`}>{b.display}</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-secondary">
            <div className={`mo-grow-x h-2.5 rounded-full ${b.tone === "pick" ? "bg-sky" : "bg-[#d0d3d6]"}`} style={{ width: `${Math.max(2, (b.value / max) * 100)}%`, "--i": i } as React.CSSProperties} />
          </div>
        </div>
      ))}
    </figure>
  );
}

/** Day × hour demand, with your classes outlined. Hovering a cell shows the dark tooltip the revenue chart uses. */
function Heatmap({ cells, hours }: { cells: Cell[]; hours: number[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const at = new Map(cells.map((c) => [`${c.dow}|${c.hour}`, c]));
  const max = Math.max(1, ...cells.map((c) => c.members + c.asks));
  const peak = [...cells].sort((a, b) => (b.members + b.asks) - (a.members + a.asks))[0];
  const shown = hover ? at.get(hover) : peak;
  return (
    <div className={`${card} flex flex-col gap-5 p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1 t-h3 text-ink">When members want to come</span>
          <span className="t-small text-muted">Members nearby, by day and hour</span>
        </div>
        {shown && (
          <div className="w-[260px] rounded-2xl bg-primary px-4 py-2.5 text-on-primary">
            <span className="block t-mono text-[16px]">{shown.members + shown.asks} members{!hover ? <span className="font-sans text-[12px] opacity-70"> · busiest</span> : null}</span>
            <span className="block truncate t-label opacity-70">{DOWS[DOW_INDEX.indexOf(shown.dow)]} {hourLabel(shown.hour)}{shown.asks ? ` · ${shown.asks} asked the concierge` : ""}{shown.yourClass ? ` · your ${shown.yourClass}${shown.yourFillPct != null ? `, ${shown.yourFillPct}% full` : ""}` : shown.nearClass ? ` · near your ${shown.nearClass}` : " · no class from you"}</span>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col overflow-x-auto" onMouseLeave={() => setHover(null)}>
        <div className="grid min-h-[300px] min-w-[560px] flex-1 gap-1" style={{ gridTemplateColumns: `40px repeat(${hours.length}, minmax(0, 1fr))`, gridTemplateRows: "repeat(7, minmax(36px, 1fr)) auto" }} role="img" aria-label="Demand by day and hour">
          {DOWS.map((label, r) => (
            <div key={label} className="contents">
              <span className="self-center t-label text-muted">{label}</span>
              {hours.map((h) => {
                const k = `${DOW_INDEX[r]}|${h}`, c = at.get(k);
                const v = c ? (c.members + c.asks) / max : 0;
                const on = hover === k || (!hover && c === peak);
                return (
                  <div key={k} onMouseEnter={() => setHover(k)}
                    className={`relative grid h-full place-items-center rounded-[6px] outline-offset-1 transition-[background-color,outline-color] duration-300 ${on ? "outline-2 outline-[#0c2235]" : "outline-2 outline-transparent"}`}
                    style={{ background: v ? `rgba(47,106,163,${0.1 + v * 0.85})` : "#f3f4f5" }}>
                    {c?.yourClass && <span aria-label="Your class" className={`h-1.5 w-1.5 rounded-full ${v > 0.5 ? "bg-white" : "bg-[#0c2235]"}`} />}
                  </div>
                );
              })}
            </div>
          ))}
          <span />
          {hours.map((h, i) => <span key={h} className="pt-1 text-center t-label text-muted">{i % 2 === 0 ? hourLabel(h).replace("m", "") : ""}</span>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 t-label text-muted">
        <span className="flex items-center gap-1.5">Fewer{[0.15, 0.4, 0.65, 0.9].map((o) => <span key={o} className="h-2.5 w-2.5 rounded-[3px]" style={{ background: `rgba(47,106,163,${o})` }} />)}More members</span>
        <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#0c2235]" />Your classes</span>
      </div>
    </div>
  );
}

/** What members ask the concierge, as bubbles sized by how often (2026-12-13 review: "bubbles to show what people are
 *  wanting to do"). Tap a bubble for the quotes and to ask about it. */
function Themes({ themes }: { themes: Theme[] }) {
  const [sel, setSel] = useState<string | null>(themes[0]?.key ?? null);
    const t = themes.find((x) => x.key === sel);
  const up = t && t.prev ? Math.round(((t.count - t.prev) / t.prev) * 100) : 0;
  useOnScreen(t ? { title: `"${t.label}"`, sub: "What members ask the concierge" } : null);
  return (
    <div className={`${card} flex flex-col p-6`}>
      <span className="t-h3 text-ink">What members ask the concierge</span>
      {/* A treemap: each ask's area is its share (2026-12-13 review: the bubbles were "ugly"). The top two share
          the first row, the rest the second; row heights follow their totals. */}
      <div className="mt-5 flex h-[240px] flex-col gap-1.5">
        {[themes.slice(0, 2), themes.slice(2)].filter((row) => row.length).map((row, ri) => {
          const sum = row.reduce((a, x) => a + x.count, 0);
          return (
            <div key={ri} className="flex min-h-0 gap-1.5" style={{ flex: sum }}>
              {row.map((x) => {
                const on = x.key === sel, rank = themes.indexOf(x);
                const shade = on ? "bg-[#0c2235] text-white" : ["bg-blue-600 text-white", "bg-blue-500 text-white", "bg-blue-300 text-ink", "bg-blue-200 text-ink", "bg-blue-100 text-ink"][rank] ?? "bg-blue-100 text-ink";
                return (
                  <button key={x.key} onClick={() => setSel(on ? null : x.key)} aria-pressed={on} style={{ flex: x.count }}
                    className={`flex min-w-0 flex-col justify-between overflow-hidden rounded-xl p-3 text-left transition-colors duration-200 hover:brightness-95 ${shade}`}>
                    <span className="text-[22px] font-medium leading-none tabular-nums">{x.count}</span>
                    <span className="line-clamp-2 text-[12px] leading-tight">{x.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      {t && (
        <div className="mt-5 rounded-[16px] bg-subtle-bg p-4">
          <p className="text-[15px] font-medium text-ink">{t.label}</p>
          <p className="t-small text-muted">Mostly for {t.slot} · <span className={up >= 0 ? "text-positive" : "text-warning"}>{up >= 0 ? "↑" : "↓"} {Math.abs(up)}%</span> vs the 30 days before</p>
          <div className="mt-3 flex flex-col gap-1.5">
            {t.quotes.slice(0, 2).map((q) => <p key={q} className="t-blurb text-[15px]">“{q}”</p>)}
          </div>
          <div className="mt-3"><AskConcierge label="Ask about this" prompt={`Members near me are asking for "${t.label}", mostly for ${t.slot}. How should I respond?`} about={{ title: `"${t.label}"`, sub: "What members ask the concierge" }} /></div>
        </div>
      )}
    </div>
  );
}

