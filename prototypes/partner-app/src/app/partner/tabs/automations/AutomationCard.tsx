"use client";

import { useState } from "react";
import { Button, suggestedBox } from "@/components/ui";
import { IconBolt, IconChevron, IconClose, IconEdit } from "@/components/icons";
import { usd } from "@/lib/time";
import type { FlowAutomation } from "@/lib/flow-types";
import { card, ChannelChip } from "../../kit";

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
  const offer = a.steps.some((s) => s.type === "send" && (s.offerPoints ?? 0) > 0);
  // One next step the concierge would take, from this automation's own numbers (rule-based for now). Only once it has run.
  const tweak: { text: string; cta: string; patch: Record<string, unknown> } | null = !ran ? null : !on
    ? (a.converted > 0 ? { text: `It booked ${a.converted} people before it was paused. Turn it back on?`, cta: "Turn on", patch: { status: "running" } } : null)
    : rate < 12 && !offer ? { text: `Only ${rate}% book. Adding a 500 pts offer usually lifts that.`, cta: "Add 500 pts", patch: { offerPoints: 500 } }
    : a.waitHours >= 24 ? { text: `It waits ${a.waitHours} hours. Sending at ${Math.round(a.waitHours / 2)} hours catches people sooner.`, cta: `Send at ${Math.round(a.waitHours / 2)}h`, patch: { waitHours: Math.round(a.waitHours / 2) } }
    : null;

  const lastSend = [...a.steps].reverse().find((x) => x.type === "send");
  const wait = a.steps.find((x) => x.type === "wait");
  const pts = a.steps.reduce((m, x) => (x.type === "send" ? Math.max(m, x.offerPoints ?? 0) : m), 0);

  // One compact row: the flow as a sentence of chips, the result as a number and a bar (2026-12-13 review: "so wordy").
  return (
    <article className={`${card} flex flex-col gap-4 p-5 ${on ? "" : "opacity-75"}`}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <h4 className="t-h3 text-ink">{a.name}</h4>
            <span className="ml-1 flex items-center">
              <button onClick={onEdit} aria-label={`Edit ${a.name}`} title="Edit" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-secondary hover:text-ink"><IconEdit size={15} /></button>
              <button onClick={() => setConfirmDelete(true)} aria-label={`Delete ${a.name}`} title="Delete" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-secondary hover:text-ink"><IconClose size={13} /></button>
            </span>
          </div>
          {/* Trigger → wait → channel → offer, every step the same height and spacing. */}
          <div className="flex flex-wrap items-center gap-2 t-small">
            <span title={`Audience: ${a.audience}`} className="inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-full bg-secondary ps-2.5 pe-3.5 text-ink">
              <IconBolt size={14} className="shrink-0 text-muted" /><span className="truncate">{a.trigger}</span>
            </span>
            {wait && wait.type === "wait" && <><Step /><span className="inline-flex h-8 items-center rounded-full bg-secondary px-3.5 text-ink">Wait {wait.hours}h</span></>}
            <Step />
            <span title={lastSend && lastSend.type === "send" ? lastSend.message : undefined}><ChannelChip channel={lastSend && lastSend.type === "send" ? lastSend.channel : a.channel} /></span>
            {pts > 0 && <><Step /><span className="inline-flex h-8 items-center rounded-full bg-blue-100 px-3.5 text-blue-800">{pts.toLocaleString()} pts</span></>}
          </div>
        </div>
        <div className="flex w-[200px] flex-col gap-1.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="t-h3 tabular-nums text-ink">{usd(ran ? a.revenueUsd : a.projected.revenueUsd)}</span>
            <span className="t-label tabular-nums text-muted">{ran ? `${a.converted} booked · ${rate}%` : "projected"}</span>
          </span>
          <span className="h-1.5 w-full rounded-full bg-secondary"><span className="block h-1.5 rounded-full bg-blue-600" style={{ width: `${ran ? Math.min(100, rate * 3) : 0}%` }} /></span>
        </div>
        <button role="switch" aria-checked={on} aria-label={`${a.name} ${on ? "running" : "paused"}`} disabled={busy} title={on ? "Running" : "Paused"}
          onClick={() => patch({ status: on ? "paused" : "running" })}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-primary" : "bg-secondary-active"}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
        </button>
      </div>
      {tweak && (
        <div className={`flex flex-wrap items-center gap-3 rounded-[14px] py-2 pe-2 ps-4 ${suggestedBox}`}>
          <span className="min-w-0 flex-1 t-small text-ink">{tweak.text}</span>
          <Button disabled={busy} onClick={() => void patch(tweak.patch)}>{tweak.cta}</Button>
        </div>
      )}
      {confirmDelete && (
        <div className="flex flex-wrap items-center gap-3 rounded-[14px] border-2 border-primary py-2 pe-2 ps-4">
          <span className="min-w-0 flex-1 t-small text-ink">Delete “{a.name}”?</span>
          <Button disabled={busy} onClick={() => void remove()}>Delete</Button>
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Keep it</Button>
        </div>
      )}
      {err && <p className="t-small text-warning">{err}</p>}
    </article>
  );
}

function Step() {
  return <IconChevron dir="right" size={14} className="shrink-0 text-[#9a9c9e]" />;
}
