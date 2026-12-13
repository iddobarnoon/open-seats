"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconBell, IconCalendar, IconChart, IconClose, IconEdit, IconMessage, IconTag, IconUser } from "@/components/icons";
import { ConciergeInput } from "@/app/member/shared";
import { DAY_NAMES, hourLabel, POINT_VALUE_USD, usd } from "@/lib/time";
import { Bars, CHANNEL, ChannelChip, INK, Meter, Spark, StackBar, type ChannelKey } from "../kit";
import type { Block } from "@/lib/partner-agent";
import { useConcierge } from "../concierge-context";

// Three starters at most: only what an owner needs first (2026-12-13 review: "only surfacing information that is absolutely necessary").
const SUGGESTIONS = [
  { label: "What needs me before my next classes?", Icon: IconCalendar },
  { label: "How did Bilt do for me this month?", Icon: IconChart },
  { label: "Who's at risk of churning?", Icon: IconUser, nos: true },
  { label: "Is my pricing competitive with ClassPass?", Icon: IconTag },
];

function ago(ms: number) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "Now";
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
}

/** The Concierge page: History on the left, the conversation in the middle. */
export default function Concierge({ hasNos }: { studioName: string; hasNos: boolean }) {
  const { threads, activeId, selectThread, deleteThread, reset, turns } = useConcierge();
  return (
    <section className="grid min-h-[calc(100vh-200px)] items-start gap-6 lg:grid-cols-[260px_1fr]">
      <aside aria-label="Chat history" className="flex flex-col gap-1 rounded-[24px] border border-hairline p-3 lg:sticky lg:top-6">
        <button onClick={reset} disabled={turns.length === 0}
          className="mb-2 inline-flex h-10 items-center gap-2 rounded-full px-3 text-[14px] font-medium text-ink hover:bg-secondary disabled:opacity-40">
          <IconEdit size={16} />New chat
        </button>
        <p className="px-3 pb-1 t-label text-muted">History</p>
        {threads.length === 0 && <p className="px-3 py-2 t-small text-subtle">Your chats will show up here.</p>}
        {threads.map((t) => (
          <div key={t.id} className={`group flex items-center gap-2 rounded-[12px] pr-1 ${t.id === activeId ? "bg-secondary" : "hover:bg-subtle-bg"}`}>
            <button onClick={() => selectThread(t.id)} aria-current={t.id === activeId ? "true" : undefined} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left">
              <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{t.title}</span>
              <span className="shrink-0 t-label text-subtle">{ago(t.updatedAt)}</span>
            </button>
            <button onClick={() => deleteThread(t.id)} aria-label={`Delete chat: ${t.title}`} className="hidden h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink group-hover:grid"><IconClose size={12} /></button>
          </div>
        ))}
      </aside>
      <div className="flex min-h-[calc(100vh-200px)] flex-col">
        <ConciergeChat hasNos={hasNos} />
      </div>
    </section>
  );
}

/** Slide-over version of the same conversation, opened from any screen. */
export function ConciergeDrawer({ studioName, hasNos, fullHref }: { studioName: string; hasNos: boolean; fullHref: string }) {
  const { open, setOpen, turns, reset, busy, onScreen, setContext } = useConcierge();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, setOpen]);

  return (
    <>
      {!open && (
        <button onClick={() => { if (onScreen) setContext(onScreen); setOpen(true); }} aria-label={onScreen ? `Ask the concierge about ${onScreen.title}` : "Open the concierge"}
          className="fixed bottom-6 right-6 z-[55] inline-flex h-12 max-w-[min(420px,calc(100vw-48px))] items-center gap-2 rounded-full bg-primary pl-4 pr-5 text-[15px] font-medium text-on-primary shadow-[0_12px_32px_rgba(0,10,20,0.22)] transition-transform duration-200 hover:scale-[1.03]">
          <IconMessage size={18} />
          {onScreen ? <span className="truncate">Ask about {onScreen.title}</span> : "Concierge"}
          {!onScreen && turns.length > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-on-primary px-1.5 text-[12px] tabular-nums text-ink">{busy ? "…" : turns.filter((t) => t.role === "assistant").length}</span>}
        </button>
      )}
      <div aria-hidden onClick={() => setOpen(false)}
        className={`fixed inset-0 z-[60] bg-[rgba(0,10,20,0.16)] transition-opacity duration-300 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside aria-label="Concierge" inert={!open}
        className={`fixed inset-y-0 right-0 z-[61] flex w-full max-w-[520px] flex-col bg-surface shadow-[0_16px_48px_rgba(0,10,20,0.18)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:rounded-l-[24px] ${open ? "translate-x-0" : "translate-x-full"}`}>
        <div className="flex items-center gap-3 border-b border-hairline px-6 py-4">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-ink"><IconBell size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-medium text-ink">Concierge</p>
            <p className="truncate t-label text-muted">{studioName}</p>
          </div>
          {turns.length > 0 && <button onClick={reset} aria-label="New chat" title="New chat" className="grid h-9 w-9 place-items-center rounded-full text-ink hover:bg-secondary"><IconEdit size={16} /></button>}
          <Link href={fullHref} onClick={() => setOpen(false)} className="inline-flex h-9 items-center rounded-full px-3 t-small text-muted hover:bg-secondary hover:text-ink">History</Link>
          <button onClick={() => setOpen(false)} aria-label="Close concierge" className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-ink hover:bg-secondary-hover"><IconClose size={16} /></button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6">
          <ConciergeChat hasNos={hasNos} compact />
        </div>
      </aside>
    </>
  );
}

/** The context node above the input, as in Bilt's member concierge: what the next question is about, with an x. */
function ContextNode() {
  const { context, setContext } = useConcierge();
  if (!context) return null;
  return (
    <div className="flex w-fit max-w-full items-center gap-3 rounded-[16px] border border-hairline bg-surface p-2 pr-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-sky-tint text-ink"><IconCalendar size={16} /></span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-medium text-ink">{context.title}</span>
        {context.sub && <span className="block truncate t-label text-muted">{context.sub}</span>}
      </span>
      <button type="button" aria-label="Remove context" onClick={() => setContext(null)} className="ml-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted hover:bg-secondary hover:text-ink"><IconClose size={12} /></button>
    </div>
  );
}

function ConciergeChat({ hasNos, compact }: { hasNos: boolean; compact?: boolean }) {
  const { studioId, turns, busy, ask, decide, context, activeId } = useConcierge();
  const suggestions = (hasNos ? SUGGESTIONS : SUGGESTIONS.filter((x) => !x.nos)).slice(0, 3);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, busy]);

  return (
    <div className={`mx-auto flex w-full flex-1 flex-col ${compact ? "" : "max-w-[760px]"}`}>
      {turns.length === 0 ? (
        <div className={`flex flex-1 flex-col items-center justify-center gap-5 text-center ${compact ? "py-10" : "py-16"}`}>
          <span className="grid h-14 w-14 place-items-center rounded-full bg-secondary text-muted"><IconBell size={26} /></span>
          <p className="t-h2">{context ? `What do you want to know about ${context.title}?` : "What do you want to know?"}</p>
          {!context && (
            <div className="flex max-w-[640px] flex-wrap justify-center gap-2">
              {suggestions.map((s) => (
                <button key={s.label} onClick={() => ask(s.label)} className="inline-flex h-10 items-center gap-2 rounded-full bg-secondary px-4 text-[14px] text-ink hover:bg-secondary-hover">
                  <s.Icon size={16} />{s.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={`flex flex-col gap-8 ${compact ? "py-6" : "py-8"}`}>
          {turns.map((t, i) => t.role === "user" ? (
            <div key={i} className="flex max-w-[80%] flex-col items-end gap-1.5 self-end">
              {t.about && <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-sky-tint px-3 py-1 t-label text-ink"><span className="truncate">About {t.about}</span></span>}
              <p className="rounded-[16px] bg-primary px-5 py-3 text-[16px] leading-[1.45] text-on-primary">{t.text}</p>
            </div>
          ) : (
            <div key={activeId + i} className="mo-slide-up flex flex-col gap-4">
              <p className={`text-[16px] leading-[1.55] ${t.err ? "text-warning" : "text-ink"}`}>{t.text}</p>
              {t.blocks?.map((b, k) => t.decisions?.[k]
                ? <div key={k}>
                    <Badge tone={t.decisions[k] === "done" ? "positive" : "dark"}>{t.decisions[k] === "done" ? "Confirmed" : "Dismissed"}</Badge>
                    {t.receipts?.[k] && <p className="mt-2 text-[16px] text-ink">{t.receipts[k]}</p>}
                  </div>
                : <BlockView key={k} b={b} studioId={studioId} onDone={text => decide(t, k, text)} />)}
              {i === turns.length - 1 && !busy && !!t.chips?.length && <div className="flex flex-wrap gap-2">
                {t.chips.map(chip => <button key={chip} className="rounded-full border border-hairline px-3.5 py-2 text-left text-[14px] font-medium text-ink hover:bg-secondary" onClick={() => ask(chip)}>{chip}</button>)}
              </div>}
              {t.by === "rules" && <span className="t-label text-muted">Based on your studio data · Guided response</span>}
            </div>
          ))}
          {busy && <p className="os-shimmer flex items-center gap-2 t-body">Looking that up…</p>}
          <div ref={end} className="scroll-mb-44" />
        </div>
      )}
      <div className={`sticky mt-auto flex flex-col gap-2 bg-surface pt-2 ${compact ? "bottom-0 pb-5" : "bottom-4"}`}>
        <ContextNode />
        <ConciergeInput placeholder={context ? "Ask about this…" : "Ask about revenue, classes, guests…"} label="Ask the business concierge" onAsk={(q) => ask(q)} busy={busy} />
      </div>
    </div>
  );
}

const box = "rounded-[24px] border border-hairline bg-surface p-5";

function BlockView({ b, studioId, onDone }: { b: Block; studioId: string; onDone: (text: string) => void }) {
  switch (b.kind) {
    case "revenue": {
      const parts = [
        { label: "Same pace", value: b.projection.pace, color: INK },
        { label: "Posted seats", value: b.projection.postedUnsold, color: "#2f6aa3" },
        { label: "If you approve pending", value: b.projection.pendingUsd, color: "#d0d3d6" },
      ];
      return (
        <div className={`${box} grid gap-5 sm:grid-cols-2`}>
          <div>
            <p className="t-label text-muted">Bilt brought you, last 30 days</p>
            <p className="t-metric text-ink">{usd(Math.round(b.revenue30))}</p>
            <p className="t-small text-muted">{b.seats30} seats · {b.newCustomers30} first-time customers</p>
            <div className="mt-2 h-12"><Spark values={b.cumulative} height={48} label="Cumulative revenue, last 30 days" /></div>
          </div>
          <div>
            <p className="t-label text-muted">Projected next 30 days</p>
            <p className="t-metric text-ink">{usd(Math.round(b.projection.total))}</p>
            <div className="mt-3"><StackBar parts={parts} /></div>
            <div className="mt-3 flex flex-col gap-1">
              {parts.map((p) => <span key={p.label} className="flex items-center gap-2 t-small text-muted"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />{p.label}<span className="ml-auto t-mono text-ink">{usd(Math.round(p.value))}</span></span>)}
            </div>
          </div>
        </div>
      );
    }
    case "classes":
      return (
        <div className={`${box} flex flex-col gap-4`}>
          {b.items.map((c) => (
            <div key={c.title + c.when} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] text-ink">{c.title}</span>
                <Badge tone={c.status === "decision needed" ? "dark" : c.status === "watching" ? "neutral" : "positive"}>{c.status}</Badge>
                <span className="ml-auto t-small text-muted">{c.when}</span>
              </div>
              <Meter pct={(c.booked / c.capacity) * 100} marker={c.forecastPct} color={c.forecastPct < 60 ? "#6fa8d8" : INK} />
              <span className="t-label text-muted">{c.booked} of {c.capacity} booked · forecast {c.forecastPct}%</span>
            </div>
          ))}
        </div>
      );
    case "weekly":
      return <div className={box}><Bars data={b.weeks.map((w) => ({ label: w.label, value: w.usd }))} format={(n) => (n ? usd(Math.round(n)) : "")} label="Revenue by week" highlightLast /></div>;
    case "payments": {
      const T = [{ k: "points", l: "Points", c: INK }, { k: "biltCash", l: "Bilt Cash", c: "#2f6aa3" }, { k: "card", l: "Card", c: "#d0d3d6" }];
      return (
        <div className={box}>
          <StackBar parts={T.map((t) => ({ label: t.l, value: b.tender[t.k] ?? 0, color: t.c }))} height={16} />
          <div className="mt-3 flex flex-wrap gap-5">{T.map((t) => <span key={t.k} className="flex items-center gap-2 t-small text-muted"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: t.c }} />{t.l} <span className="t-mono text-ink">{usd(Math.round(b.tender[t.k] ?? 0))}</span></span>)}</div>
        </div>
      );
    }
    case "classFill":
      return (
        <div className={`${box} flex flex-col gap-3`}>
          {b.classes.map((c) => (
            <div key={`${c.title} ${c.when}`}>
              <div className="mb-1 flex justify-between text-[15px] text-ink"><span>{c.title} <span className="text-muted">{c.when}</span></span><span className="t-mono">{c.fillPct == null ? "New" : `${c.fillPct}%`}</span></div>
              <Meter pct={c.fillPct ?? 0} marker={50} color={(c.fillPct ?? 0) < 50 ? "#6fa8d8" : INK} />
            </div>
          ))}
        </div>
      );
    case "competitors": {
      const max = Math.max(...b.list.map((c) => c.fillPct), 1);
      return (
        <div className={`${box} flex flex-col gap-3`}>
          {b.list.map((c) => (
            <div key={c.name} className="grid grid-cols-[1.3fr_2fr_auto] items-center gap-3">
              <span className={`truncate text-[15px] ${c.you ? "font-medium text-ink" : "text-ink"}`}>{c.you ? "You" : c.name}{c.biltPartner && !c.you ? " · Bilt" : ""}</span>
              <span className="h-2.5 rounded-full bg-secondary"><span className="block h-2.5 rounded-full" style={{ width: `${(c.fillPct / max) * 100}%`, background: c.you ? INK : c.biltPartner ? "#2f6aa3" : "#d0d3d6" }} /></span>
              <span className="t-small text-muted"><span className="t-mono text-ink">{c.fillPct}%</span> · {usd(Math.round(c.avgPrice))}</span>
            </div>
          ))}
          <Simulated what="Some competitors simulated" />
        </div>
      );
    }
    case "segments":
      return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {b.segments.map((s) => (
            <div key={s.key} className={box}>
              <p className="t-small text-muted">{s.label}</p>
              <p className="t-metric text-ink">{s.count}</p>
              <p className="t-label text-muted">{Math.round((s.count / Math.max(1, b.total)) * 100)}% · avg {usd(Math.round(s.avgSpend))}</p>
            </div>
          ))}
        </div>
      );
    case "segment":
      return (
        <div className={box}>
          <div className="mb-3 flex items-baseline justify-between"><p className="t-h3 text-ink">{b.label}</p><span className="t-small text-muted">{b.count} contacts · {b.desc}</span></div>
          {b.contacts.map((c) => (
            <div key={c.name} className="grid grid-cols-[1.4fr_1fr_auto] items-center gap-3 border-t border-hairline py-2.5">
              <span className="truncate text-[15px] text-ink">{c.name}</span>
              <span className="t-small text-muted">{c.visits} visits · {c.lastVisitDays === 0 ? "today" : `${c.lastVisitDays}d ago`}</span>
              <span className="t-mono text-[15px] text-ink">{usd(Math.round(c.spendUsd))}</span>
            </div>
          ))}
          <div className="mt-2"><Simulated what="Names simulated" /></div>
        </div>
      );
    case "campaigns":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {b.campaigns.map((c) => (
            <div key={c.name} className={`${box} flex flex-col gap-3`}>
              <div className="flex items-center gap-2"><ChannelChip channel={c.channel} /><span className="ml-auto t-mono text-[16px] text-ink">{c.status === "active" ? usd(c.revenueUsd) : "Scheduled"}</span></div>
              <p className="text-[15px] text-ink">{c.name}</p>
              {c.status === "active" && (
                <div className="flex items-end gap-1.5">
                  {[c.sent, c.opened, c.clicked, c.booked].map((v, i) => (
                    <span key={i} className="flex flex-1 flex-col items-center gap-1">
                      <span className="w-full rounded-md" style={{ height: `${6 + (v / Math.max(1, c.sent)) * 40}px`, background: CHANNEL[c.channel as ChannelKey]?.color ?? INK, opacity: 1 - i * 0.18 }} />
                      <span className="t-label text-muted">{["Sent", "Open", "Click", "Book"][i]}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    case "automations":
      return (
        <div className={`${box} flex flex-col`}>
          {b.automations.map((a) => (
            <div key={a.id} className="flex items-center gap-3 border-b border-hairline py-3 last:border-b-0">
              <ChannelChip channel={a.channel} />
              <span className="flex-1 text-[15px] text-ink">{a.name}</span>
              <span className="t-small text-muted">{a.waitHours ? `wait ${a.waitHours}h` : "instant"}{a.offerPoints ? ` · ${a.offerPoints.toLocaleString()} pts` : ""}</span>
              <span className="t-mono text-[15px] text-ink">{usd(a.revenueUsd)}</span>
              <Badge tone={a.status === "running" ? "positive" : "neutral"}>{a.status}</Badge>
            </div>
          ))}
        </div>
      );
    case "rules": {
      const VC: Record<string, string> = { competitive: "#2f6aa3", above: "#6fa8d8", below: "#17385a" };
      const VL: Record<string, string> = { competitive: "In range", above: "Above", below: "Below" };
      return (
        <div className={box}>
          <div className="mb-3 flex flex-wrap gap-2">
            {ruleChips(b.rules).map((t) => <span key={t} className="rounded-full bg-secondary px-3 py-1 t-small text-ink">{t}</span>)}
          </div>
          {b.classes.map((c, i) => (
            <div key={i} className="grid grid-cols-[1.4fr_1fr_1.3fr] items-center gap-3 border-t border-hairline py-2.5">
              <span className="min-w-0"><span className="block truncate text-[15px] text-ink">{c.title}</span><span className="t-label text-muted">{c.when}</span></span>
              <span className="t-small text-muted">{c.state === "never" ? "Never released" : c.state === "full" ? "Above your fill cap" : c.state === "on-sale" ? "On sale now" : c.state === "live" ? "Live" : "Not yet open"}</span>
              <span className="text-right t-small">
                {c.state === "never" || c.state === "full" ? <span className="text-muted">Full price</span> : <>
                  <span className="t-mono text-[15px] text-ink">{usd(Math.round(c.usd))}</span>
                  {c.verdict && <span className="ml-2" style={{ color: VC[c.verdict] }}>{VL[c.verdict]}</span>}
                  <span className="block t-label text-muted">ClassPass {usd(c.cpLow)}–{usd(c.cpHigh)}</span>
                </>}
              </span>
            </div>
          ))}
          <div className="mt-2"><Simulated what="ClassPass rates simulated" /></div>
        </div>
      );
    }
    case "proposeRec":
    case "proposeAuto":
    case "proposeRules":
      return <Proposal b={b} studioId={studioId} onDone={onDone} />;
    case "proposeRuleSet":
      return <RuleSetProposal b={b} studioId={studioId} onDone={onDone} />;
  }
}

function ruleChips(r: { floorPoints: number; releaseWindowHours: number; maxSeats: number; slowSlotBonusPct: number; releaseBelowPct?: number; neverRelease: { holiday?: boolean; dow: number; startHour: number; endHour: number }[] }) {
  return [
    `Floor ${usd(Math.round(r.floorPoints * POINT_VALUE_USD))}`, `Opens ${r.releaseWindowHours}h before`, `Max ${r.maxSeats} seats`,
    ...(r.releaseBelowPct != null ? [`Release under ${Math.round(r.releaseBelowPct * 100)}% full`] : []),
    r.slowSlotBonusPct ? `+${Math.round(r.slowSlotBonusPct * 100)}% Bilt Cash on slow slots` : "No bonus",
    ...r.neverRelease.map((n) => n.holiday ? "Never on holidays" : `Never ${DAY_NAMES[n.dow].slice(0, 3)} ${hourLabel(n.startHour)}–${hourLabel(n.endHour)}`),
  ];
}

function fmtRule(k: string, x: unknown) {
  if (k === "floorPoints") return `${usd(Math.round(Number(x) * POINT_VALUE_USD))} (${Number(x).toLocaleString()} pts)`;
  if (k === "releaseWindowHours") return `${x} hours before`;
  if (k === "maxSeats") return `${x} seats`;
  if (k === "releaseBelowPct") return `${Math.round(Number(x) * 100)}% full`;
  if (k === "slowSlotBonusPct") return Number(x) ? `${Math.round(Number(x) * 100)}%` : "off";
  if (k === "neverRelease") return (x as { holiday?: boolean; dow: number; startHour: number; endHour: number }[]).map((n) => n.holiday ? "holidays" : `${DAY_NAMES[n.dow].slice(0, 3)} ${hourLabel(n.startHour)}–${hourLabel(n.endHour)}`).join(", ") || "none";
  return String(x);
}
const RULE_LABEL: Record<string, string> = { floorPoints: "Floor", releaseWindowHours: "Window", maxSeats: "Max seats", slowSlotBonusPct: "Bonus", releaseBelowPct: "Release below", neverRelease: "Never" };

function Proposal({ b, studioId, onDone }: { b: Extract<Block, { kind: "proposeRec" | "proposeAuto" | "proposeRules" }>; studioId: string; onDone: (t: string) => void }) {
  const [state, setState] = useState<"open" | "busy" | "done" | "dismissed">("open");
  const [err, setErr] = useState<string | null>(null);

  async function confirm() {
    setState("busy"); setErr(null);
    try {
      const r = b.kind === "proposeRec"
        ? await fetch(`/api/partner/recommendations/${b.recId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b.action === "skip" ? { action: "skip", via: "chat" } : { action: "approve", seats: b.seats, pointsPrice: b.pointsPrice, via: "chat" }) })
        : b.kind === "proposeRules"
        ? await fetch(`/api/partner/${studioId}/rules`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(b.changes) })
        : await fetch(`/api/partner/${studioId}/automations/${b.automationId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(b.changes) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Failed"); setState("open"); return; }
      setState("done");
      onDone(b.kind === "proposeRec"
        ? (b.action === "skip" ? "Skipped. It won't be posted." : `Done. ${b.seats} seats are live at ${b.pointsPrice.toLocaleString()} pts, price locked until class time.`)
        : b.kind === "proposeRules" ? "Saved. Your offering rules are updated and empty seats are repriced."
        : `Saved. “${b.name}” is updated.`);
    } catch { setErr("Couldn’t verify this change. Check the studio before retrying."); setState("open"); }
  }

  const rows: [string, string, string][] = b.kind === "proposeRec" ? [] : b.kind === "proposeRules"
    ? Object.entries(b.changes).map(([k, v]) => [RULE_LABEL[k] ?? k, fmtRule(k, (b.before as Record<string, unknown>)[k]), fmtRule(k, v)])
    : Object.entries(b.changes).map(([k, v]) => {
    const before = (b.before as Record<string, unknown>)[k];
    const fmt = (x: unknown) => k === "waitHours" ? `${x} hours` : k === "offerPoints" ? (x == null ? "no offer" : `${Number(x).toLocaleString()} pts`) : String(x);
    return [{ status: "Status", waitHours: "Wait", message: "Message", offerPoints: "Offer" }[k] ?? k, fmt(before), fmt(v)];
  });

  return (
    <div className="rounded-[24px] border-2 border-primary bg-surface p-5">
      <div className="mb-3 flex items-center gap-2">
        <Badge tone="dark">{b.kind === "proposeRec" ? (b.action === "skip" ? "Skip recommendation" : b.edited ? "Approve with edits" : "Approve recommendation") : b.kind === "proposeRules" ? "Change offering rules" : "Change automation"}</Badge>
        {b.kind === "proposeAuto" && <ChannelChip channel={b.channel} />}
        <span className="ml-auto t-small text-muted">Needs your OK</span>
      </div>
      {b.kind === "proposeRec" ? (
        <>
          <p className="text-[16px] leading-[1.45] text-ink">{b.text}</p>
          {b.action === "approve" && (
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-secondary px-3 py-1 t-small text-ink">{b.seats} seats</span>
              <span className="rounded-full bg-secondary px-3 py-1 t-small text-ink">{b.pointsPrice.toLocaleString()} pts each</span>
              <span className="rounded-full bg-secondary px-3 py-1 t-small text-ink">Est. +{usd(Math.round(b.impactUsd))}</span>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-[16px] text-ink">{b.kind === "proposeAuto" ? b.name : "Offering rules"}</p>
          {rows.map(([label, from, to]) => (
            <div key={label} className="grid grid-cols-[72px_1fr] gap-3 t-small">
              <span className="text-muted">{label}</span>
              <span><span className="text-muted line-through">{from}</span> <span className="text-ink">→ {to}</span></span>
            </div>
          ))}
        </div>
      )}
      {err && <p className="mt-3 t-small text-warning">{err}</p>}
      <div className="mt-4 flex gap-2">
        {state === "done" ? <Badge tone="positive">Confirmed</Badge> : state === "dismissed" ? <Badge>Dismissed</Badge> : (
          <>
            <Button size="lg" disabled={state === "busy"} onClick={confirm}>Confirm</Button>
            <Button size="lg" variant="secondary" disabled={state === "busy"} onClick={() => { setState("dismissed"); onDone(""); }}>Not now</Button>
          </>
        )}
      </div>
    </div>
  );
}

/** A rule set the concierge put together: which classes, and how its rules differ from Standard. Confirm saves it. */
function RuleSetProposal({ b, studioId, onDone }: { b: Extract<Block, { kind: "proposeRuleSet" }>; studioId: string; onDone: (t: string) => void }) {
  const [state, setState] = useState<"open" | "busy" | "done" | "dismissed">("open");
  const [err, setErr] = useState<string | null>(null);
  async function confirm() {
    setState("busy"); setErr(null);
    try {
      const r = await fetch(`/api/partner/${studioId}/rule-sets`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: b.name, keys: b.classes.map((x) => x.key), rules: b.rules }) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Failed"); setState("open"); return; }
      setState("done");
      // The Open Seats page reloads its rule sets when this fires.
      window.dispatchEvent(new Event("open-seats:changed"));
      onDone(`Saved. ${b.classes.length} class${b.classes.length === 1 ? "" : "es"} now follow “${b.name}”, and their empty seats are repriced.`);
    } catch { setErr("Couldn’t verify this change. Check the studio before retrying."); setState("open"); }
  }
  const keys = ["releaseWindowHours", "maxSeats", "floorPoints", "releaseBelowPct"] as const;
  const rows = keys.map((k) => [RULE_LABEL[k], fmtRule(k, b.standard[k]), fmtRule(k, b.rules[k]), b.standard[k] !== b.rules[k]] as const);
  return (
    <div className="rounded-[24px] border-2 border-primary bg-surface p-5">
      <div className="mb-3 flex items-center gap-2">
        <Badge tone="dark">{b.replaces ? "Update rule set" : "New rule set"}</Badge>
        <span className="ml-auto t-small text-muted">Needs your OK</span>
      </div>
      <p className="text-[16px] text-ink">{b.name}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {b.classes.map((x) => <span key={x.key} className="rounded-full bg-secondary px-3 py-1 t-small tabular-nums text-ink">{x.label}</span>)}
      </div>
      <div className="mt-3 flex flex-col gap-1.5">
        {rows.map(([label, from, to, changed]) => (
          <div key={label} className="grid grid-cols-[96px_1fr] gap-3 t-small">
            <span className="text-muted">{label}</span>
            {changed
              ? <span><span className="text-muted line-through">{from}</span> <span className="text-ink">→ {to}</span></span>
              : <span className="text-muted">{to}, same as Standard</span>}
          </div>
        ))}
      </div>
      {err && <p className="mt-3 t-small text-warning">{err}</p>}
      <div className="mt-4 flex gap-2">
        {state === "done" ? <Badge tone="positive">Confirmed</Badge> : state === "dismissed" ? <Badge>Dismissed</Badge> : (
          <>
            <Button size="lg" disabled={state === "busy"} onClick={confirm}>Confirm</Button>
            <Button size="lg" variant="secondary" disabled={state === "busy"} onClick={() => { setState("dismissed"); onDone(""); }}>Not now</Button>
          </>
        )}
      </div>
    </div>
  );
}
