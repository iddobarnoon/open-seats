"use client";

import { useState, type ReactNode } from "react";
import { AskConcierge, useOnScreen } from "../concierge-context";
import { useSchedulePlan } from "../schedule-plan";
import { ScheduleEditor, useScheduleData, YourPlan, type EditorOpen } from "../schedule-editor";
import { Badge, Button, PlannedTag, Simulated, SuggestedTag, suggestedBox } from "@/components/ui";
import { IconPlus } from "@/components/icons";
import type { SuggestionAction } from "@/lib/neighborhood";
import { hourLabel, usd } from "@/lib/time";
import { card, CardTitle, Delta, MetricWidget, Money, SectionTitle, useHoverIntent, useInsights, INK } from "../kit";

type Cell = { dow: number; hour: number; members: number; asks: number; yourClass: string | null; yourFillPct: number | null; nearClass: string | null };
type Theme = { key: string; label: string; slot: string; count: number; prev: number; quotes: string[] };
type Suggestion = import("@/lib/neighborhood").Suggestion;
type Proof = import("@/lib/neighborhood").Proof;
type Data = {
  studio: { name: string; category: string; neighborhood: string };
  totals: { asks30: number; asksPrev: number; membersNearby: number; expiringBiltCashUsd: number; topGap: string | null; topGapMembers: number };
  heat: Cell[]; hours: number[]; themes: Theme[];
  habits: { category: string; pct: number; when: string }[];
  schedule: { title: string; slot: string; fillPct: number | null; trend: number; demand: number; call: string }[];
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
        sub={`What Bilt members near ${d.studio.neighborhood} want, from their history and what they ask the concierge`}
        action={<AskConcierge label="Ask about next week" prompt={`What should I change in next week's schedule, given demand near ${d.studio.neighborhood}?`} />} />
      <div className="flex flex-wrap gap-2">
        <Simulated what="Concierge chats simulated" />
        <Simulated what="Member habits simulated" />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricWidget title="Concierge asks" value={t.asks30} sub="for classes like yours, last 30 days"><Delta now={t.asks30} prev={t.asksPrev} label="vs the 30 days before" /></MetricWidget>
        <MetricWidget title="Members nearby" value={t.membersNearby.toLocaleString()} sub="looking for this kind of class" />
        <MetricWidget title="Biggest gap" ask={t.topGap ? `Should I add a class for ${t.topGap}? ${t.topGapMembers} members want it and I don't offer it.` : "Where are the gaps between my schedule and demand?"} value={t.topGap ?? "—"} sub={t.topGap ? `${t.topGapMembers} members, no class from you` : "Your schedule covers demand"} />
        <MetricWidget title="Bilt Cash expiring" ask="Who near me has Bilt Cash expiring this month, and how do I get them in?" value={<Money value={t.expiringBiltCashUsd} className="text-[40px] tracking-[-1.5px]" />} sub="held by members nearby this month" />
      </div>

      <section className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Heatmap cells={d.heat} hours={d.hours} />
        <Themes themes={d.themes} />
      </section>

      <section className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Schedule rows={d.schedule} />
        <div className={`${card} p-7`}>
          <CardTitle>Where your guests also go</CardTitle>
          <p className="-mt-3 mb-5 t-small text-muted">Share of your guests who booked each kind of place with Bilt in the last 90 days</p>
          <div className="flex flex-col gap-4">
            {d.habits.map((h, i) => (
              <div key={h.category} className="mo-slide-up flex flex-col gap-1.5" style={{ "--i": i } as React.CSSProperties}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[16px] text-ink">{h.category}</span>
                  <span className="t-mono text-[15px] text-ink">{h.pct}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary"><div className="h-2 rounded-full bg-primary" style={{ width: `${h.pct}%` }} /></div>
                <span className="t-label text-muted">mostly {h.when}</span>
              </div>
            ))}
          </div>
        </div>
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
  const total = items.filter((s) => done[s.id] !== "skipped").reduce((a, s) => a + (s.impactUnit === "a week" ? s.impactUsd : 0), 0);
  const planned = items.filter((s) => done[s.id] === "approved").length;
  const openItem = items.find((s) => s.id === hover.open);
  useOnScreen(openItem ? { title: openItem.title, sub: "Suggestion for next week" } : null);
  return (
    <div className={`${card} flex flex-col p-7`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-[17px] font-medium tracking-[-0.2px] text-ink">Suggestions</span>
          <span className="t-small text-muted">Class ideas for next week, from what nearby members book and ask for{planned ? ` · ${planned} in your plan` : ""}</span>
        </div>
        {total > 0 && (
          <div className="flex flex-col items-end">
            <span className="t-mono text-[36px] font-medium leading-none tracking-[-1.2px] text-ink">+{usd(total)}</span>
            <span className="mt-1.5 t-small text-muted">a week if you add them all</span>
          </div>
        )}
      </div>
      {items.length === 0 && <p className="mt-4 t-small text-muted">No new ideas this week. Your schedule matches what members nearby want.</p>}
      <div className="mt-4 flex flex-col gap-2" onMouseLeave={hover.leave}>
        {items.map((s) => {
          const state = done[s.id];
          const isOpen = hover.open === s.id;
          const look = state === "approved" ? "border border-primary bg-surface" : state === "skipped" ? "border border-hairline bg-subtle-bg opacity-60" : suggestedBox;
          return (
            <div key={s.id} onMouseEnter={() => hover.enter(s.id)} className={`rounded-[20px] transition-colors duration-200 ${look}`}>
              <button type="button" aria-expanded={isOpen} onClick={() => hover.toggle(s.id)} className="flex w-full items-center gap-4 rounded-[20px] px-5 py-4 text-left">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-medium text-ink">{s.title}</span>
                  <span className="t-label text-muted">{KIND[s.kind].label}</span>
                </span>
                {state === "approved" ? <PlannedTag /> : state === "skipped" ? <Badge>Skipped</Badge> : <SuggestedTag />}
                <span className="hidden w-[110px] text-right t-mono text-[15px] text-ink sm:block">+{usd(s.impactUsd)}<span className="block t-label text-muted">{s.impactUnit}</span></span>
              </button>
              <div inert={!isOpen} className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                <div className="min-h-0 overflow-hidden">
                  <div className="mx-4 mb-4 rounded-[16px] bg-surface p-5">
                    <ProofChart proof={s.proof} />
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
const HATCH = "repeating-linear-gradient(135deg, #8f9294 0 2px, #f0f0f0 2px 6px)";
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
              {c.tone === "pick" && <span className="absolute t-mono text-[13px] text-blue" style={{ bottom: `calc(${(c.value / max) * 100}% + 4px)` }}>{c.value}</span>}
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
    <div className={`${card} flex flex-col gap-5 p-7`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1 text-[17px] font-[460] tracking-[-0.2px] text-ink">When members want to come</span>
          <span className="t-small text-muted">Members nearby plus concierge asks, by day and hour</span>
        </div>
        {shown && (
          <div className="w-[260px] rounded-2xl bg-primary px-4 py-2.5 text-on-primary">
            <span className="block t-mono text-[17px]">{shown.members + shown.asks} members</span>
            <span className="block truncate t-label opacity-70">{DOWS[DOW_INDEX.indexOf(shown.dow)]} {hourLabel(shown.hour)}{shown.yourClass ? ` · ${shown.yourClass}${shown.yourFillPct != null ? `, ${shown.yourFillPct}% full` : ""}` : shown.nearClass ? ` · near your ${shown.nearClass}` : " · no class from you"}</span>
          </div>
        )}
      </div>
      <div className="overflow-x-auto" onMouseLeave={() => setHover(null)}>
        <div className="grid min-w-[560px] gap-[3px]" style={{ gridTemplateColumns: `40px repeat(${hours.length}, minmax(0, 1fr))` }} role="img" aria-label="Demand by day and hour">
          {DOWS.map((label, r) => (
            <div key={label} className="contents">
              <span className="self-center t-label text-muted">{label}</span>
              {hours.map((h) => {
                const k = `${DOW_INDEX[r]}|${h}`, c = at.get(k);
                const v = c ? (c.members + c.asks) / max : 0;
                const on = hover === k || (!hover && c === peak);
                return (
                  <div key={k} onMouseEnter={() => setHover(k)}
                    className={`aspect-square rounded-[8px] outline-offset-1 transition-[background-color,outline-color] duration-300 ${on ? "outline-2 outline-ink" : "outline-2 outline-transparent"} ${c?.yourClass ? "ring-2 ring-inset ring-ink/70" : ""}`}
                    style={{ background: v ? `rgba(47,106,163,${0.08 + v * 0.82})` : "#f8f8f8" }} />
                );
              })}
            </div>
          ))}
          <span />
          {hours.map((h, i) => <span key={h} className="pt-1 text-center t-label text-muted">{i % 2 === 0 ? hourLabel(h).replace("m", "") : ""}</span>)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 t-label text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-10 rounded-full" style={{ background: "linear-gradient(90deg, rgba(47,106,163,.12), rgba(47,106,163,.9))" }} />Fewer to more members</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm ring-2 ring-inset ring-ink/70" />Your classes</span>
      </div>
    </div>
  );
}

/** What members ask the concierge, as bubbles sized by how often (2026-12-13 review: "bubbles to show what people are
 *  wanting to do"). Tap a bubble for the quotes and to ask about it. */
function Themes({ themes }: { themes: Theme[] }) {
  const [sel, setSel] = useState<string | null>(themes[0]?.key ?? null);
  const max = Math.max(1, ...themes.map((t) => t.count));
  const t = themes.find((x) => x.key === sel);
  const up = t && t.prev ? Math.round(((t.count - t.prev) / t.prev) * 100) : 0;
  useOnScreen(t ? { title: `"${t.label}"`, sub: "What members ask the concierge" } : null);
  return (
    <div className={`${card} flex flex-col p-7`}>
      <span className="text-[17px] font-medium tracking-[-0.2px] text-ink">What members ask the concierge</span>
      <span className="mt-1 t-small text-muted">Chats near you, grouped by what they wanted. Bigger means more asks.</span>
      <div className="mt-5 flex min-h-[180px] flex-wrap items-center justify-center gap-3">
        {themes.map((x, i) => {
          const d = 64 + Math.sqrt(x.count / max) * 76;
          const on = x.key === sel;
          return (
            <button key={x.key} onClick={() => setSel(on ? null : x.key)} aria-pressed={on}
              className={`mo-slide-up grid shrink-0 place-items-center rounded-full p-2 text-center transition-colors duration-200 ${on ? "bg-primary text-on-primary" : "bg-sky-tint text-ink hover:bg-[#d6ecff]"}`}
              style={{ width: d, height: d, "--i": i } as React.CSSProperties}>
              <span className="flex flex-col items-center leading-tight">
                <span className="t-mono text-[15px] font-medium">{x.count}</span>
                <span className="line-clamp-2 text-[11px]">{x.label}</span>
              </span>
            </button>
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

function Schedule({ rows }: { rows: Data["schedule"] }) {
  const tone = (c: string) => (c === "Keep" ? "neutral" : c === "Add a section" ? "positive" : c === "Move or pause" ? "dark" : "neutral") as "neutral" | "positive" | "dark";
  return (
    <div className={`${card} p-7`}>
      <CardTitle right={<span className="t-small text-muted">last 6 weeks</span>}>This week&apos;s classes against demand</CardTitle>
      <div className="grid grid-cols-[1.6fr_0.8fr_1.2fr_0.6fr_auto] gap-3 border-b border-hairline pb-2 t-label text-muted">
        <span>Class</span><span>When</span><span>Fill</span><span className="text-right">Demand</span><span className="w-[108px] text-right">Call</span>
      </div>
      {rows.map((r) => (
        <div key={r.title + r.slot} className="grid grid-cols-[1.6fr_0.8fr_1.2fr_0.6fr_auto] items-center gap-3 rounded-[16px] border-b border-hairline py-3 transition-colors duration-200 last:border-b-0 hover:bg-[#f7f8f9]">
          <span className="truncate text-[15px] text-ink">{r.title}</span>
          <span className="t-small text-muted">{r.slot}</span>
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-20 rounded-full bg-secondary"><span className="block h-1.5 rounded-full" style={{ width: `${r.fillPct ?? 0}%`, background: (r.fillPct ?? 0) < 50 ? "#2f6aa3" : INK }} /></span>
            <span className="t-mono text-[14px] text-ink">{r.fillPct == null ? "new" : `${r.fillPct}%`}</span>
          </span>
          <span className="text-right t-mono text-[14px] text-ink">{r.demand}</span>
          <span className="w-[108px] text-right"><Badge tone={tone(r.call)}>{r.call}</Badge></span>
        </div>
      ))}
    </div>
  );
}
