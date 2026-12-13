"use client";

import { useEffect, useRef, useState } from "react";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconBolt, IconChart, IconEdit, IconSpark, IconTag, IconUser } from "@/components/icons";
import { ConciergeInput } from "@/app/member/shared";
import { DAY_NAMES, hourLabel, POINT_VALUE_USD, usd } from "@/lib/time";
import { Bars, CHANNEL, ChannelChip, INK, Meter, Spark, StackBar, type ChannelKey } from "../kit";
import type { Block } from "@/lib/partner-agent";

type Turn = { role: "user" | "assistant"; text: string; blocks?: Block[]; by?: string; err?: boolean };

const SUGGESTIONS = [
  { label: "How did Bilt do for me this month?", Icon: IconChart },
  { label: "What needs me before my next classes?", Icon: IconSpark },
  { label: "Who's at risk of churning?", Icon: IconUser, nos: true },
  { label: "How do I compare to studios nearby?", Icon: IconChart },
  { label: "Which campaigns are working?", Icon: IconBolt, nos: true },
  { label: "Is my pricing competitive with ClassPass?", Icon: IconTag },
  { label: "Turn the class reminder back on", Icon: IconBolt, nos: true },
];

export default function Concierge({ studioId, studioName, hasNos }: { studioId: string; studioName: string; hasNos: boolean }) {
  const suggestions = hasNos ? SUGGESTIONS : SUGGESTIONS.filter((x) => !x.nos);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, busy]);

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    const next: Turn[] = [...turns, { role: "user", text }];
    setTurns(next);
    setBusy(true);
    try {
      const r = await fetch(`/api/partner/${studioId}/chat`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next.filter((t) => !t.err).map((t) => ({ role: t.role, text: t.text })) }),
      });
      const j = await r.json();
      setTurns((t) => [...t, r.ok ? { role: "assistant", text: j.reply, blocks: j.blocks, by: j.by } : { role: "assistant", text: j.error ?? "Something went wrong.", err: true }]);
    } catch {
      setTurns((t) => [...t, { role: "assistant", text: "Couldn't reach the server. Try again.", err: true }]);
    }
    setBusy(false);
  }
  const note = (text: string) => setTurns((t) => [...t, { role: "assistant", text }]);

  return (
    <section className="flex min-h-[calc(100vh-200px)] flex-col">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="t-h2">Concierge</h2>
          <p className="mt-1 t-lead">Ask about {studioName} in plain words. It can also approve, skip and edit for you, once you confirm.</p>
        </div>
        {turns.length > 0 && (
          <button onClick={() => setTurns([])} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-secondary px-5 text-[16px] text-ink hover:bg-secondary-hover"><IconEdit size={18} />New chat</button>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col">
        {turns.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 py-16 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary"><IconSpark size={26} /></span>
            <p className="t-h2">What do you want to know?</p>
            <div className="flex max-w-[640px] flex-wrap justify-center gap-2">
              {suggestions.map((s) => (
                <button key={s.label} onClick={() => ask(s.label)} className="inline-flex h-11 items-center gap-2 rounded-full border border-hairline bg-surface px-4 text-[15px] text-ink hover:bg-secondary">
                  <s.Icon size={16} />{s.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-8 py-8">
            {turns.map((t, i) => t.role === "user" ? (
              <p key={i} className="max-w-[80%] self-end rounded-[22px] bg-primary px-5 py-3 text-[16px] leading-[1.45] text-on-primary">{t.text}</p>
            ) : (
              <div key={i} className="mo-slide-up flex flex-col gap-4">
                <p className={`text-[17px] leading-[1.55] ${t.err ? "text-warning" : "text-ink"}`}>{t.text}</p>
                {t.blocks?.map((b, k) => <BlockView key={k} b={b} studioId={studioId} onDone={note} />)}
                {t.by === "rules" && <span className="t-label text-muted">Answered by rules (no ANTHROPIC_API_KEY set)</span>}
              </div>
            ))}
            {busy && <p className="flex items-center gap-2 t-body text-muted"><span className="h-2 w-2 animate-pulse rounded-full bg-primary" />Looking that up…</p>}
            <div ref={end} className="scroll-mb-44" />
          </div>
        )}
        <div className="sticky bottom-4 mt-auto flex flex-col gap-2 bg-surface pt-2">
          {turns.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {suggestions.slice(0, 4).map((s) => (
                <button key={s.label} onClick={() => ask(s.label)} disabled={busy} className="h-9 shrink-0 rounded-full bg-secondary px-3.5 text-[14px] text-ink hover:bg-secondary-hover">{s.label}</button>
              ))}
            </div>
          )}
          <ConciergeInput placeholder="Ask about revenue, classes, customers, campaigns…" label="Ask the business concierge" onAsk={ask} busy={busy} />
        </div>
      </div>
    </section>
  );
}

const box = "rounded-[24px] border border-hairline bg-surface p-5";

function BlockView({ b, studioId, onDone }: { b: Block; studioId: string; onDone: (text: string) => void }) {
  switch (b.kind) {
    case "revenue": {
      const parts = [
        { label: "Same pace", value: b.projection.pace, color: INK },
        { label: "Posted seats", value: b.projection.postedUnsold, color: "#6e7024" },
        { label: "If you approve pending", value: b.projection.pendingUsd, color: "#ced0d2" },
      ];
      return (
        <div className={`${box} grid gap-5 sm:grid-cols-2`}>
          <div>
            <p className="t-label text-muted">Bilt brought you, last 30 days</p>
            <p className="t-mono text-[36px] leading-tight tracking-[-1px] text-ink">{usd(Math.round(b.revenue30))}</p>
            <p className="t-small text-muted">{b.seats30} seats · {b.newCustomers30} first-time customers</p>
            <div className="mt-2 h-12"><Spark values={b.cumulative} height={48} label="Cumulative revenue, last 30 days" /></div>
          </div>
          <div>
            <p className="t-label text-muted">Projected next 30 days</p>
            <p className="t-mono text-[36px] leading-tight tracking-[-1px] text-ink">{usd(Math.round(b.projection.total))}</p>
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
              <Meter pct={(c.booked / c.capacity) * 100} marker={c.forecastPct} color={c.forecastPct < 60 ? "#a65b2a" : INK} />
              <span className="t-label text-muted">{c.booked} of {c.capacity} booked · forecast {c.forecastPct}%</span>
            </div>
          ))}
        </div>
      );
    case "weekly":
      return <div className={box}><Bars data={b.weeks.map((w) => ({ label: w.label, value: w.usd }))} format={(n) => (n ? usd(Math.round(n)) : "")} label="Revenue by week" highlightLast /></div>;
    case "payments": {
      const T = [{ k: "points", l: "Points", c: INK }, { k: "biltCash", l: "Bilt Cash", c: "#6e7024" }, { k: "card", l: "Card", c: "#ced0d2" }];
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
            <div key={c.title}>
              <div className="mb-1 flex justify-between text-[15px] text-ink"><span>{c.title}</span><span className="t-mono">{c.fillPct}%</span></div>
              <Meter pct={c.fillPct} marker={60} color={c.fillPct < 60 ? "#a65b2a" : INK} />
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
              <span className={`truncate text-[15px] ${c.you ? "font-[460] text-ink" : "text-ink"}`}>{c.you ? "You" : c.name}{c.biltPartner && !c.you ? " · Bilt" : ""}</span>
              <span className="h-2.5 rounded-full bg-secondary"><span className="block h-2.5 rounded-full" style={{ width: `${(c.fillPct / max) * 100}%`, background: c.you ? INK : c.biltPartner ? "#6e7024" : "#ced0d2" }} /></span>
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
              <p className="t-mono text-[30px] leading-tight text-ink">{s.count}</p>
              <p className="t-label text-muted">{Math.round((s.count / Math.max(1, b.total)) * 100)}% · avg {usd(Math.round(s.avgSpend))}</p>
            </div>
          ))}
        </div>
      );
    case "segment":
      return (
        <div className={box}>
          <div className="mb-3 flex items-baseline justify-between"><p className="text-[17px] font-[460] text-ink">{b.label}</p><span className="t-small text-muted">{b.count} contacts · {b.desc}</span></div>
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
              <div className="flex items-center gap-2"><ChannelChip channel={c.channel} /><span className="ml-auto t-mono text-[17px] text-ink">{c.status === "active" ? usd(c.revenueUsd) : "Scheduled"}</span></div>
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
      const VC: Record<string, string> = { competitive: "#6e7024", above: "#a65b2a", below: "#3f6b8a" };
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
  }
}

function ruleChips(r: { floorPoints: number; releaseWindowHours: number; maxSeats: number; slowSlotBonusPct: number; releaseBelowPct?: number; neverRelease: { dow: number; startHour: number; endHour: number }[] }) {
  return [
    `Floor ${usd(Math.round(r.floorPoints * POINT_VALUE_USD))}`, `Opens ${r.releaseWindowHours}h before`, `Max ${r.maxSeats} seats`,
    ...(r.releaseBelowPct != null ? [`Release under ${Math.round(r.releaseBelowPct * 100)}% full`] : []),
    r.slowSlotBonusPct ? `+${Math.round(r.slowSlotBonusPct * 100)}% Bilt Cash on slow slots` : "No bonus",
    ...r.neverRelease.map((n) => `Never ${DAY_NAMES[n.dow].slice(0, 3)} ${hourLabel(n.startHour)}–${hourLabel(n.endHour)}`),
  ];
}

function fmtRule(k: string, x: unknown) {
  if (k === "floorPoints") return `${usd(Math.round(Number(x) * POINT_VALUE_USD))} (${Number(x).toLocaleString()} pts)`;
  if (k === "releaseWindowHours") return `${x} hours before`;
  if (k === "maxSeats") return `${x} seats`;
  if (k === "releaseBelowPct") return `${Math.round(Number(x) * 100)}% full`;
  if (k === "slowSlotBonusPct") return Number(x) ? `${Math.round(Number(x) * 100)}%` : "off";
  if (k === "neverRelease") return (x as { dow: number; startHour: number; endHour: number }[]).map((n) => `${DAY_NAMES[n.dow].slice(0, 3)} ${hourLabel(n.startHour)}–${hourLabel(n.endHour)}`).join(", ") || "none";
  return String(x);
}
const RULE_LABEL: Record<string, string> = { floorPoints: "Floor", releaseWindowHours: "Window", maxSeats: "Max seats", slowSlotBonusPct: "Bonus", releaseBelowPct: "Release below", neverRelease: "Never" };

function Proposal({ b, studioId, onDone }: { b: Extract<Block, { kind: "proposeRec" | "proposeAuto" | "proposeRules" }>; studioId: string; onDone: (t: string) => void }) {
  const [state, setState] = useState<"open" | "busy" | "done" | "dismissed">("open");
  const [err, setErr] = useState<string | null>(null);

  async function confirm() {
    setState("busy"); setErr(null);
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
            <Button size="lg" variant="secondary" disabled={state === "busy"} onClick={() => setState("dismissed")}>Not now</Button>
          </>
        )}
      </div>
    </div>
  );
}
