"use client";

import { Fragment, useState } from "react";
import { Button, SuggestedTag, suggestedBox } from "@/components/ui";
import { IconBolt, IconClose, IconEdit } from "@/components/icons";
import { usd } from "@/lib/time";
import type { FlowAutomation } from "@/lib/flow-types";
import { card, CHANNEL, ChannelChip } from "../../kit";
import { Arrow, Node, SourceChip, StepNode } from "./parts";

/** One automation: trigger → steps → results (or projected numbers before it has run). Edit opens the builder. */
export function AutomationCard({ studioId, a, onSaved, onEdit, onDeleted }: {
  studioId: string; a: FlowAutomation; onSaved: (a: FlowAutomation) => void; onEdit: () => void; onDeleted: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const on = a.status === "running";
  const ran = a.triggered > 0;

  async function patch(body: Record<string, unknown>) {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/partner/${studioId}/automations/${a.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(j.error ?? "Failed"); return false; }
    onSaved(j);
    return true;
  }
  async function remove() {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/partner/${studioId}/automations/${a.id}`, { method: "DELETE" });
    setBusy(false);
    if (!r.ok) { setErr((await r.json()).error ?? "Couldn't delete it"); return; }
    onDeleted(a.id);
  }

  const rate = Math.round((a.converted / Math.max(1, a.triggered)) * 100);
  const firstSend = a.steps.find((s) => s.type === "send");
  const offer = a.steps.some((s) => s.type === "send" && (s.offerPoints ?? 0) > 0);
  // One next step the concierge would take, from this automation's own numbers (rule-based for now). Only once it has run.
  const tweak: { text: string; cta: string; patch: Record<string, unknown> } | null = !ran ? null : !on
    ? (a.converted > 0 ? { text: `It booked ${a.converted} people before it was paused. Turn it back on?`, cta: "Turn on", patch: { status: "running" } } : null)
    : rate < 12 && !offer ? { text: `Only ${rate}% book. Adding a 500 pts offer usually lifts that.`, cta: "Add 500 pts", patch: { offerPoints: 500 } }
    : a.waitHours >= 24 ? { text: `It waits ${a.waitHours} hours. Sending at ${Math.round(a.waitHours / 2)} hours catches people sooner.`, cta: `Send at ${Math.round(a.waitHours / 2)}h`, patch: { waitHours: Math.round(a.waitHours / 2) } }
    : null;
  const sends = a.steps.filter((s) => s.type === "send").length;

  return (
    <article className={`${card} p-6 ${on ? "" : "opacity-90"}`}>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-ink"><IconBolt size={18} /></span>
        <h4 className="text-[20px] font-[460] tracking-[-0.3px] text-ink">{a.name}</h4>
        <ChannelChip channel={a.channel} />
        {sends > 1 && <span className="t-small text-muted">{sends} messages</span>}
        <span className="ml-auto flex items-center gap-1">
          <button onClick={onEdit} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[15px] text-ink hover:bg-secondary"><IconEdit size={16} />Edit</button>
          <button onClick={() => setConfirmDelete(true)} aria-label={`Delete ${a.name}`} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[15px] text-ink hover:bg-secondary"><IconClose size={14} />Delete</button>
          <button role="switch" aria-checked={on} aria-label={`${a.name} ${on ? "running" : "paused"}`} disabled={busy}
            onClick={() => patch({ status: on ? "paused" : "running" })}
            className="ml-2 flex items-center gap-2 t-small text-muted">
            <span className={`relative h-7 w-12 rounded-full transition-colors ${on ? "bg-primary" : "bg-secondary-active"}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
            </span>
            {on ? "Running" : "Paused"}
          </button>
        </span>
      </div>

      <div className="flex flex-col items-stretch gap-2 md:flex-row md:flex-wrap">
        <Node step={<>When <SourceChip source={a.triggerSource} /></>} title={a.trigger}><span className="t-label text-muted">Audience: {a.audience}</span></Node>
        {a.steps.map((s, i) => <Fragment key={i}><Arrow /><StepNode s={s} /></Fragment>)}
        <Arrow />
        {ran ? (
          <Node step="Results, last 30 days" tone="dark" title={<span className="t-mono text-[22px]">{usd(a.revenueUsd)}</span>}>
            <span className="text-[13px] text-[#b8babc]">{a.triggered} triggered · {a.converted} booked</span>
            <span className="mt-1 h-1.5 w-full rounded-full bg-white/20"><span className="block h-1.5 rounded-full bg-white" style={{ width: `${Math.min(100, rate * 3)}%` }} /></span>
            <span className="text-[13px] text-[#b8babc]">{rate}% conversion</span>
          </Node>
        ) : (
          <Node step="Projected, next 30 days" tone="dark" title={<span className="t-mono text-[22px]">{usd(a.projected.revenueUsd)}</span>}>
            <span className="text-[13px] text-[#b8babc]">{a.projected.reach ? `${a.projected.reach.toLocaleString()} reached` : "Reach under 10, hidden"} · {a.projected.bookings} bookings</span>
            <span className="text-[13px] text-[#b8babc]">Estimate until it runs</span>
          </Node>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <p className="t-small text-muted">
          <span className="font-medium text-ink">What the concierge did:</span>{" "}
          {!on ? "nothing while paused. Turn it on and it runs by itself."
            : ran ? `sent ${a.triggered} ${CHANNEL[firstSend?.type === "send" ? firstSend.channel : a.channel].label} messages in the last 30 days; ${a.converted} people booked (${usd(a.revenueUsd)}).`
            : "it's watching for the trigger. Nothing has sent yet."}
        </p>
        {tweak && (
          <div className={`flex flex-wrap items-center gap-3 rounded-[16px] p-3 pl-4 ${suggestedBox}`}>
            <SuggestedTag />
            <span className="min-w-0 flex-1 t-small text-ink">{tweak.text}</span>
            <Button disabled={busy} onClick={() => void patch(tweak.patch)}>{tweak.cta}</Button>
          </div>
        )}
        {confirmDelete && (
          <div className="flex flex-wrap items-center gap-3 rounded-[16px] border-2 border-primary p-3 pl-4">
            <span className="min-w-0 flex-1 t-small text-ink">Delete “{a.name}”? It stops right away and its results go with it.</span>
            <Button disabled={busy} onClick={() => void remove()}>Delete</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Keep it</Button>
          </div>
        )}
      </div>
      {err && <p className="mt-3 t-small text-warning">{err}</p>}
    </article>
  );
}
