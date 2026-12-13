"use client";

import { useEffect, useRef, useState } from "react";
import { AskConcierge } from "../../concierge-context";
import { Button, Live, Simulated } from "@/components/ui";
import { IconChevron, IconClose } from "@/components/icons";
import { usd } from "@/lib/time";
import {
  MAX_MESSAGE, MAX_STEPS, SOURCE_GROUP,
  type FlowAutomation, type FlowChannel, type FlowDraft, type FlowPreview, type ParamDef, type Step, type TriggerInfo, type TriggerParams, type TriggerSource,
} from "@/lib/flow-types";
import { card, CHANNEL, Segmented } from "../../kit";
import { BRANCH_LABEL, SourceChip, type FlowCatalog } from "./parts";

type Keyed = Step & { k: number };
let nextKey = 1;
const keyed = (steps: Step[]): Keyed[] => steps.map((s) => ({ ...s, k: nextKey++ }));
const strip = (steps: Keyed[]): Step[] => steps.map(({ k: _k, ...s }) => { void _k; return s as Step; });

const field = "w-full rounded-2xl border border-hairline bg-surface px-3 py-2 text-[15px] text-ink outline-none focus-visible:border-ink";
const pill = "h-10 rounded-full border border-hairline bg-surface px-4 text-[14px] text-ink outline-none focus-visible:border-ink";
const iconBtn = "grid h-8 w-8 place-items-center rounded-full text-ink hover:bg-secondary disabled:opacity-30 disabled:hover:bg-transparent";

function defaults(t: TriggerInfo | undefined): TriggerParams {
  return Object.fromEntries((t?.params ?? []).map((p) => [p.key, p.default]));
}

/** Create or edit an automation: describe it, pick a trigger, set params, build the steps, watch the preview. */
export function FlowBuilder({ studioId, catalog, initial, editingId, onSaved, onCancel }: {
  studioId: string; catalog: FlowCatalog; initial: FlowDraft; editingId?: string;
  onSaved: (a: FlowAutomation) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [triggerKey, setTriggerKey] = useState(initial.triggerKey);
  const [params, setParams] = useState<TriggerParams>({ ...defaults(catalog.triggers.find((t) => t.key === initial.triggerKey)), ...initial.triggerParams });
  const [steps, setSteps] = useState<Keyed[]>(() => keyed(initial.steps));
  const [describe, setDescribe] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<FlowPreview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const trigger = catalog.triggers.find((t) => t.key === triggerKey);

  // Live preview, debounced; only the newest response counts.
  const seq = useRef(0);
  const body = JSON.stringify({ triggerKey, triggerParams: params, steps: strip(steps) });
  useEffect(() => {
    if (!triggerKey) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/partner/${studioId}/automations/preview`, { method: "POST", headers: { "content-type": "application/json" }, body });
      const j = await r.json();
      if (n !== seq.current) return;
      if (r.ok) { setPreview(j); setPreviewErr(null); } else setPreviewErr(j.error ?? "Couldn't preview");
    }, 450);
    return () => clearTimeout(t);
  }, [studioId, body, triggerKey]);

  function pickTrigger(t: TriggerInfo) {
    setTriggerKey(t.key);
    setParams(defaults(t));
  }
  function apply(d: FlowDraft) {
    setName(d.name); setTriggerKey(d.triggerKey);
    setParams({ ...defaults(catalog.triggers.find((t) => t.key === d.triggerKey)), ...d.triggerParams });
    setSteps(keyed(d.steps));
  }
  async function runDraft() {
    if (!describe.trim()) return;
    setDrafting(true); setErr(null); setDraftNote(null);
    const r = await fetch(`/api/partner/${studioId}/automations/draft`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: describe }) });
    const j = await r.json();
    setDrafting(false);
    if (!r.ok) { setErr(j.error ?? "Couldn't draft that"); return; }
    apply(j.draft);
    setDraftNote(j.by === "claude" ? "Drafted by the concierge. Check it, then save." : "Matched to the closest template (the concierge's AI is off). Check it, then save.");
  }
  async function save() {
    setBusy(true); setErr(null);
    const payload = { name, triggerKey, triggerParams: params, steps: strip(steps), status: "running" };
    const r = await fetch(editingId ? `/api/partner/${studioId}/automations/${editingId}` : `/api/partner/${studioId}/automations`, {
      method: editingId ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(j.error ?? "Couldn't save"); return; }
    onSaved(j);
  }

  const update = (k: number, patch: Partial<Step>) => setSteps((l) => l.map((s) => (s.k === k ? ({ ...s, ...patch } as Keyed) : s)));
  const move = (i: number, d: -1 | 1) => setSteps((l) => { const c = [...l]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; });
  const add = (s: Step) => setSteps((l) => (l.length >= MAX_STEPS ? l : [...l, ...keyed([s])]));
  const groups: TriggerSource[] = ["bilt", "string", "studio"];

  return (
    <article className={`${card} p-6`}>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h4 className="text-[20px] font-[460] tracking-[-0.3px] text-ink">{editingId ? "Edit automation" : "New automation"}</h4>
        <span className="ml-auto"><AskConcierge label="Help me build it" prompt={`Help me build a marketing automation${trigger ? ` that runs when: ${trigger.label}` : ""}. What should it say, and when?`} /></span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Describe it */}
          <div className="flex flex-col gap-2">
            <label htmlFor="flow-describe" className="t-label text-muted">Describe it</label>
            <div className="flex flex-wrap gap-2">
              <input id="flow-describe" value={describe} onChange={(e) => setDescribe(e.target.value)} maxLength={500}
                onKeyDown={(e) => { if (e.key === "Enter") void runDraft(); }}
                placeholder="Text people with expiring Bilt Cash when it rains on a Saturday" className={`${pill} min-w-0 flex-1`} />
              <Button variant="secondary" disabled={drafting || !describe.trim()} onClick={() => void runDraft()}>{drafting ? "Drafting…" : "Draft it"}</Button>
            </div>
            {draftNote && <p className="t-small text-muted">{draftNote}</p>}
          </div>

          <label className="flex flex-col gap-2">
            <span className="t-label text-muted">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={pill} />
          </label>

          {/* Trigger */}
          <div className="flex flex-col gap-3">
            <span className="t-label text-muted">When this happens</span>
            {groups.map((g) => {
              const list = catalog.triggers.filter((t) => t.source === g);
              if (!list.length) return null;
              return (
                <div key={g} className="flex flex-col gap-2">
                  <span className="flex items-center gap-2 t-small text-ink"><SourceChip source={g} />{SOURCE_GROUP[g]}</span>
                  <div role="radiogroup" aria-label={SOURCE_GROUP[g]} className="grid gap-2 sm:grid-cols-2">
                    {list.map((t) => {
                      const on = t.key === triggerKey;
                      return (
                        <button key={t.key} role="radio" aria-checked={on} onClick={() => pickTrigger(t)}
                          className={`flex flex-col gap-0.5 rounded-[16px] border p-3 text-left transition-colors duration-200 ${on ? "border-primary bg-secondary" : "border-hairline hover:bg-secondary"}`}>
                          <span className="text-[15px] text-ink">{t.label}</span>
                          <span className="t-label text-muted">{t.description}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {trigger && trigger.params.length > 0 && (
            <div className="flex flex-wrap items-end gap-4">
              {trigger.params.map((p) => <ParamField key={p.key} def={p} value={params[p.key]} onChange={(v) => setParams((x) => ({ ...x, [p.key]: v }))} />)}
            </div>
          )}

          {/* Steps */}
          <div className="flex flex-col gap-3">
            <span className="t-label text-muted">Then</span>
            <ol className="flex flex-col gap-2">
              {steps.map((s, i) => (
                <li key={s.k} className="flex gap-3 rounded-[22px] border border-hairline p-4">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary t-label text-ink tabular-nums">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <StepEditor s={s} onChange={(p) => update(s.k, p)} />
                  </div>
                  <div className="flex shrink-0 flex-col gap-0.5">
                    <button className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move step ${i + 1} up`}><span className="-rotate-90"><IconChevron size={14} /></span></button>
                    <button className={iconBtn} disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={`Move step ${i + 1} down`}><span className="rotate-90"><IconChevron size={14} /></span></button>
                    <button className={iconBtn} onClick={() => setSteps((l) => l.filter((x) => x.k !== s.k))} aria-label={`Remove step ${i + 1}`}><IconClose size={12} /></button>
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={steps.length >= MAX_STEPS} onClick={() => add({ type: "wait", hours: 24 })}>Add wait</Button>
              <Button variant="secondary" disabled={steps.length >= MAX_STEPS} onClick={() => add({ type: "send", channel: "bilt", message: "" })}>Add send</Button>
              <Button variant="secondary" disabled={steps.length >= MAX_STEPS} onClick={() => add({ type: "branch", if: "not_booked", else: "stop" })}>Add branch</Button>
              <span className="self-center t-label text-muted">{steps.length} of {MAX_STEPS} steps</span>
            </div>
          </div>
        </div>

        <PreviewPanel preview={preview} error={previewErr} trigger={trigger} />
      </div>

      {err && <p className="mt-4 t-small text-warning">{err}</p>}
      <div className="mt-6 flex gap-2">
        <Button size="lg" disabled={busy || !triggerKey} onClick={() => void save()}>{busy ? "Saving…" : editingId ? "Save and run" : "Save and start"}</Button>
        <Button size="lg" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </article>
  );
}

function ParamField({ def, value, onChange }: { def: ParamDef; value: number | string | undefined; onChange: (v: number | string) => void }) {
  if (def.kind === "select") {
    return (
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className="t-label text-muted">{def.label}</span>
        <select value={String(value ?? def.default)} onChange={(e) => onChange(e.target.value)} className={`${pill} max-w-full`}>
          {def.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    );
  }
  return (
    <label className="flex flex-col gap-1.5">
      <span className="t-label text-muted">{def.label}</span>
      <span className="flex items-center gap-2 t-small text-muted">
        <input type="number" min={def.min} max={def.max} step={def.step} value={Number(value ?? def.default)}
          onChange={(e) => onChange(e.target.value === "" ? def.default : Number(e.target.value))} className={`${pill} w-24 tabular-nums`} />
        {def.unit}
      </span>
    </label>
  );
}

function StepEditor({ s, onChange }: { s: Step; onChange: (p: Partial<Step>) => void }) {
  if (s.type === "wait") {
    return (
      <label className="flex flex-wrap items-center gap-2 t-small text-muted">
        <span className="text-[15px] text-ink">Wait</span>
        <input type="number" min={0} max={336} value={s.hours} onChange={(e) => onChange({ hours: Math.max(0, Math.round(Number(e.target.value))) })} className={`${pill} w-24 tabular-nums`} aria-label="Wait hours" />
        hours
      </label>
    );
  }
  if (s.type === "branch") {
    return (
      <div className="flex flex-wrap items-center gap-2 t-small text-muted">
        <span className="text-[15px] text-ink">Branch</span>
        <select value={s.if} onChange={(e) => onChange({ if: e.target.value as "not_booked" | "not_opened" })} className={pill} aria-label="Branch condition">
          <option value="not_booked">{BRANCH_LABEL.not_booked}</option>
          <option value="not_opened">{BRANCH_LABEL.not_opened}</option>
        </select>
        <span>keep going; otherwise stop</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[15px] text-ink">Send</span>
        <Segmented<FlowChannel> label="Channel" value={s.channel} onChange={(v) => onChange({ channel: v })}
          options={(Object.keys(CHANNEL) as FlowChannel[]).map((k) => ({ value: k, label: CHANNEL[k].label }))} />
      </div>
      <div className="flex flex-col gap-1">
        <textarea value={s.message} onChange={(e) => onChange({ message: e.target.value })} rows={2} maxLength={MAX_MESSAGE} className={field} aria-label="Message"
          placeholder="Seats open in {class} at {studio}, {when}." />
        <span className="t-label text-muted">{s.message.length}/{MAX_MESSAGE} · use {"{studio}"}, {"{class}"}, {"{when}"}, {"{points}"}</span>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 t-small text-muted">Offer
          <input type="number" step={100} min={0} max={50000} value={s.offerPoints ?? ""} placeholder="none"
            onChange={(e) => onChange({ offerPoints: e.target.value === "" ? null : Number(e.target.value) })} className={`${pill} w-28 tabular-nums`} aria-label="Offer points" /> pts
        </label>
        <label className="flex items-center gap-2 t-small text-muted">Bilt Cash back
          <input type="number" step={1} min={0} max={25} value={s.biltCashBonusPct == null ? "" : Math.round(s.biltCashBonusPct * 100)} placeholder="0"
            onChange={(e) => onChange({ biltCashBonusPct: e.target.value === "" ? null : Number(e.target.value) / 100 })} className={`${pill} w-20 tabular-nums`} aria-label="Bilt Cash bonus percent" /> %
        </label>
      </div>
    </div>
  );
}

function PreviewPanel({ preview, error, trigger }: { preview: FlowPreview | null; error: string | null; trigger: TriggerInfo | undefined }) {
  return (
    <aside className="flex h-fit flex-col gap-4 rounded-[22px] bg-secondary p-5 lg:sticky lg:top-6" aria-live="polite">
      <span className="t-label text-muted">Preview, next 30 days</span>
      {!trigger ? <p className="t-small text-muted">Pick a trigger to see who it reaches.</p> : error ? <p className="t-small text-warning">{error}</p> : !preview ? <p className="t-small text-muted">Counting…</p> : (
        <>
          <div className="flex flex-col gap-1">
            <span className="flex items-center gap-2 t-label text-muted"><SourceChip source={preview.trigger.source} />Reach</span>
            <span className="t-mono text-[32px] leading-none tracking-[-1px] text-ink">{preview.floored ? "Under 10" : preview.reach.toLocaleString()}</span>
            <span className="t-small text-muted">{preview.reachNote}</span>
            {preview.reachSimulated && <span className="mt-1"><Simulated what="Bilt concierge and habit data simulated" /></span>}
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-4">
            <div><p className="t-mono text-[22px] text-ink">{preview.projected.bookings}</p><p className="t-label text-muted">Projected bookings</p></div>
            <div><p className="t-mono text-[22px] text-ink">{usd(preview.projected.revenueUsd)}</p><p className="t-label text-muted">Projected revenue</p></div>
          </div>
          <p className="t-label text-muted">About {preview.projected.conversionPct}% book, from the trigger, channel and offer. An estimate until it runs.</p>
          {preview.web && (
            <div className="flex flex-col gap-2 border-t border-hairline pt-4">
              <span className="flex flex-wrap items-center gap-2 t-label text-muted">
                What String found {preview.web.simulated ? <Simulated what="Simulated results" /> : <Live what="Live web search" />}
              </span>
              {preview.web.matches.length === 0 ? <p className="t-small text-muted">Nothing right now. It keeps checking.</p> : (
                <ul className="flex flex-col gap-2">
                  {preview.web.matches.map((m) => (
                    <li key={m.url + m.title} className="flex flex-col">
                      <a href={m.url} target="_blank" rel="noreferrer" className="t-small text-ink underline decoration-hairline underline-offset-2 hover:decoration-ink">{m.title}</a>
                      <span className="t-label text-muted">{m.source}{m.snippet ? ` · ${m.snippet}` : ""}</span>
                    </li>
                  ))}
                </ul>
              )}
              <span className="t-legal">Searched: “{preview.web.query}”. Only your category and area, never member data.</span>
            </div>
          )}
          <p className="t-legal">{trigger.dataNote}</p>
        </>
      )}
    </aside>
  );
}
