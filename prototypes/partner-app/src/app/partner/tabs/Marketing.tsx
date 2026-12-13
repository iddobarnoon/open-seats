"use client";

import { useState } from "react";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconPlus } from "@/components/icons";
import { usd } from "@/lib/time";
import type { FlowAutomation, FlowDraft, Template } from "@/lib/flow-types";
import Demand from "./Demand";
import { card, CHANNEL, ChannelChip, SectionTitle, Segmented, Spark, StackBar, Tile, useInsights, type ChannelKey } from "../kit";
import { AutomationCard } from "./automations/AutomationCard";
import { FlowBuilder } from "./automations/FlowBuilder";
import { SourceChip, useFlowCatalog, type FlowCatalog } from "./automations/parts";

type Campaign = {
  id: string; name: string; channel: ChannelKey; audience: string; status: "active" | "scheduled"; startedDaysAgo: number;
  sent: number; opened: number; clicked: number; booked: number; revenueUsd: number; daily: number[];
};
type Data = { campaigns: Campaign[]; automations: FlowAutomation[]; byChannel: Record<string, number> };

export type MarketingView = "campaigns" | "automations" | "demand";

export default function Marketing({ studioId, q, initialView = "demand" }: { studioId: string; q: string; initialView?: MarketingView }) {
  const d = useInsights<Data>(studioId, "marketing");
  if (!d) return <p className="t-body text-muted">Loading campaigns…</p>;
  return <MarketingPage key={studioId} studioId={studioId} q={q} d={d} initialView={initialView} />;
}

function MarketingPage({ studioId, q, d, initialView }: { studioId: string; q: string; d: Data; initialView: MarketingView }) {
  const [autos, setAutos] = useState(d.automations);
  const [view, setView] = useState<MarketingView>(initialView);
  const channels = (Object.keys(CHANNEL) as ChannelKey[]).map((k) => ({ k, v: d.byChannel[k] ?? 0 }));
  const total = channels.reduce((a, c) => a + c.v, 0);
  const active = d.campaigns.filter((c) => c.status === "active");
  const running = autos.filter((a) => a.status === "running").length;

  return (
    <section className="flex flex-col gap-6">
      <SectionTitle eyebrow="Neighborhood OS" title="Marketing" sub="Every campaign and automation running for you, and the demand they could go after" ask="Which campaigns are working, and what should I change?" />
      <div className="flex flex-wrap gap-2"><Simulated what="Campaign and automation stats simulated" /></div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Tile tone="lilac" label="Attributed revenue, 30 days" value={usd(total)} />
        <Tile tone="blue" label="Active campaigns" value={active.length} onAction={() => setView("campaigns")} active={view === "campaigns"} />
        <Tile tone="yellow" label="Automations running" value={running} onAction={() => setView("automations")} active={view === "automations"} />
      </div>

      <div className={`${card} p-6`}>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <span className="flex items-center gap-1 text-[17px] font-[460] tracking-[-0.2px] text-ink">Revenue by channel</span>
          <span className="t-small text-muted">campaigns and automations</span>
        </div>
        <StackBar parts={channels.map((c) => ({ label: CHANNEL[c.k].label, value: c.v, color: CHANNEL[c.k].color }))} height={18} />
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {channels.map((c) => (
            <span key={c.k} className="flex items-center gap-1.5 t-small text-muted">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: CHANNEL[c.k].color }} />{CHANNEL[c.k].label} <span className="t-mono text-ink">{usd(c.v)}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-2">
        <Segmented label="Marketing view" value={view} onChange={setView} options={[
          { value: "demand", label: "Demand insights" },
          { value: "campaigns", label: "Campaigns", count: d.campaigns.length },
          { value: "automations", label: "Automations", count: autos.length },
        ]} />
      </div>

      {view === "campaigns" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {d.campaigns.map((c) => <CampaignCard key={c.id} c={c} />)}
        </div>
      ) : view === "automations" ? (
        <Automations studioId={studioId} autos={autos} setAutos={setAutos} />
      ) : <Demand studioId={studioId} q={q} embedded />}
    </section>
  );
}

function CampaignCard({ c }: { c: Campaign }) {
  const steps = [
    { label: c.channel === "instagram" ? "Reached" : "Sent", v: c.sent },
    { label: c.channel === "instagram" ? "Engaged" : "Opened", v: c.opened },
    { label: "Clicked", v: c.clicked },
    { label: "Booked", v: c.booked },
  ];
  const color = CHANNEL[c.channel].color;
  return (
    <article className={`flex flex-col gap-5 ${card} p-6`}>
      <div className="flex flex-wrap items-center gap-2">
        <ChannelChip channel={c.channel} />
        <Badge tone={c.status === "active" ? "positive" : "neutral"}>{c.status === "active" ? `Active · day ${c.startedDaysAgo}` : `Starts in ${-c.startedDaysAgo} days`}</Badge>
      </div>
      <div>
        <h4 className="text-[20px] font-[460] tracking-[-0.3px] text-ink">{c.name}</h4>
        <p className="t-small text-muted">{c.audience}</p>
      </div>
      {c.status === "scheduled" ? (
        <p className="rounded-[20px] bg-secondary p-4 t-body text-muted">Scheduled. Analytics start when it sends.</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {steps.map((s, i) => {
              const pct = (s.v / Math.max(1, steps[0].v)) * 100;
              const conv = i ? Math.round((s.v / Math.max(1, steps[i - 1].v)) * 100) : null;
              return (
                <div key={s.label} className="grid grid-cols-[72px_1fr_64px] items-center gap-3">
                  <span className="t-small text-muted">{s.label}</span>
                  <span className="h-6 rounded-lg bg-secondary">
                    <span className="flex h-6 items-center rounded-lg pl-2 text-[12px] text-white" style={{ width: `${Math.max(pct, 3)}%`, background: color, opacity: 1 - i * 0.18 }}>
                      {pct > 18 ? s.v.toLocaleString() : ""}
                    </span>
                  </span>
                  <span className="text-right t-label text-muted">{pct <= 18 ? s.v.toLocaleString() : ""}{pct <= 18 && conv != null ? " · " : ""}{conv != null ? `${conv}%` : ""}</span>
                </div>
              );
            })}
          </div>
          <div className="flex items-end justify-between gap-4 border-t border-hairline pt-4">
            <div><p className="t-mono text-[24px] text-ink">{usd(c.revenueUsd)}</p><p className="t-label text-muted">Revenue · {c.booked} bookings</p></div>
            <div className="h-10 w-36"><Spark values={c.daily} height={40} color={color} label={`${c.name}: bookings per day, last 14 days`} /></div>
          </div>
        </>
      )}
    </article>
  );
}

// ---------------- Automations: create, edit, delete ----------------

type Editing = { id?: string; draft: FlowDraft } | null;

function Automations({ studioId, autos, setAutos }: { studioId: string; autos: FlowAutomation[]; setAutos: (f: (l: FlowAutomation[]) => FlowAutomation[]) => void }) {
  const catalog = useFlowCatalog(studioId);
  const [editing, setEditing] = useState<Editing>(null);
  const [picking, setPicking] = useState(false);
  const blank = (c: FlowCatalog): FlowDraft => ({ name: "New automation", triggerKey: c.triggers[0]?.key ?? "", triggerParams: {}, steps: [{ type: "send", channel: "bilt", message: "" }] });
  const start = (d: FlowDraft) => { setEditing({ draft: d }); setPicking(false); };
  const saved = (a: FlowAutomation) => {
    setAutos((l) => (l.some((x) => x.id === a.id) ? l.map((x) => (x.id === a.id ? a : x)) : [a, ...l]));
    setEditing(null);
  };

  return (
    <div className="flex flex-col gap-5">
      {!editing && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" disabled={!catalog} onClick={() => setPicking((p) => !p)}><IconPlus size={16} />New automation</Button>
          <span className="t-small text-muted">Trigger on Bilt member data, the web (found by String) or your schedule.</span>
        </div>
      )}
      {!editing && picking && catalog && (
        <div className={`${card} p-6`}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
            <span className="text-[17px] font-[460] tracking-[-0.2px] text-ink">Start from a template</span>
            <Button variant="secondary" onClick={() => start(blank(catalog))}>Start from scratch</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.templates.map((t) => <TemplateTile key={t.id} t={t} catalog={catalog} onPick={() => start(t)} />)}
          </div>
        </div>
      )}
      {editing && catalog && !editing.id && (
        <FlowBuilder studioId={studioId} catalog={catalog} initial={editing.draft} onSaved={saved} onCancel={() => setEditing(null)} />
      )}
      {autos.map((a) => editing?.id === a.id && catalog ? (
        <FlowBuilder key={a.id} studioId={studioId} catalog={catalog} editingId={a.id} initial={editing.draft} onSaved={saved} onCancel={() => setEditing(null)} />
      ) : (
        <AutomationCard key={a.id} studioId={studioId} a={a}
          onSaved={(x) => setAutos((l) => l.map((y) => (y.id === x.id ? x : y)))}
          onDeleted={(id) => setAutos((l) => l.filter((y) => y.id !== id))}
          onEdit={() => { setPicking(false); setEditing({ id: a.id, draft: { name: a.name, triggerKey: a.triggerKey ?? catalog?.triggers[0]?.key ?? "", triggerParams: a.triggerParams, steps: a.steps } }); }} />
      ))}
    </div>
  );
}

function TemplateTile({ t, catalog, onPick }: { t: Template; catalog: FlowCatalog; onPick: () => void }) {
  const trig = catalog.triggers.find((x) => x.key === t.triggerKey);
  const sends = t.steps.filter((s) => s.type === "send").length;
  return (
    <button onClick={onPick} className="flex flex-col gap-2 rounded-[22px] border border-hairline p-4 text-left transition-colors duration-200 hover:bg-secondary">
      <span className="flex items-center gap-2">{trig && <SourceChip source={trig.source} />}<span className="t-label text-muted">{trig?.label}</span></span>
      <span className="text-[16px] font-[460] text-ink">{t.name}</span>
      <span className="t-small text-muted">{t.blurb}</span>
      <span className="t-label text-muted">{t.steps.length} {t.steps.length === 1 ? "step" : "steps"} · {sends} {sends === 1 ? "message" : "messages"}</span>
    </button>
  );
}
