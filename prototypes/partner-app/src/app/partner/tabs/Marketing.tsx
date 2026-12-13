"use client";

import { useState, type ReactNode } from "react";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconBolt, IconChevron, IconEdit } from "@/components/icons";
import { usd } from "@/lib/time";
import { card, CHANNEL, ChannelChip, SectionTitle, Spark, StackBar, useInsights, type ChannelKey } from "../kit";

type Campaign = {
  id: string; name: string; channel: ChannelKey; audience: string; status: "active" | "scheduled"; startedDaysAgo: number;
  sent: number; opened: number; clicked: number; booked: number; revenueUsd: number; daily: number[];
};
type Automation = {
  id: string; name: string; channel: ChannelKey; trigger: string; waitHours: number; message: string; offerPoints: number | null;
  audience: string; status: "running" | "paused"; triggered: number; converted: number; revenueUsd: number; updatedAt: string;
};
type Data = { campaigns: Campaign[]; automations: Automation[]; byChannel: Record<string, number> };

export default function Marketing({ studioId }: { studioId: string }) {
  const d = useInsights<Data>(studioId, "marketing");
  if (!d) return <p className="t-body text-muted">Loading campaigns…</p>;
  return <MarketingView key={studioId} studioId={studioId} d={d} />;
}

function MarketingView({ studioId, d }: { studioId: string; d: Data }) {
  const [autos, setAutos] = useState(d.automations);
  const channels = (Object.keys(CHANNEL) as ChannelKey[]).map((k) => ({ k, v: d.byChannel[k] ?? 0 }));
  const total = channels.reduce((a, c) => a + c.v, 0);
  const active = d.campaigns.filter((c) => c.status === "active");
  const running = autos.filter((a) => a.status === "running").length;

  return (
    <section className="flex flex-col gap-6">
      <SectionTitle eyebrow="Neighborhood OS" title="Marketing & automations" sub="Every campaign and automation running for you, across channels" />
      <div className="flex flex-wrap gap-2"><Simulated what="Campaign and automation stats simulated" /></div>

      <div className={`${card} p-7`}>
        <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
          <div className="flex gap-10">
            <div><p className="t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{usd(total)}</p><p className="mt-2 t-small text-muted">Attributed revenue</p></div>
            <div><p className="t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{active.length}</p><p className="mt-2 t-small text-muted">Active campaigns</p></div>
            <div><p className="t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{running}</p><p className="mt-2 t-small text-muted">Automations running</p></div>
          </div>
          <div>
            <StackBar parts={channels.map((c) => ({ label: CHANNEL[c.k].label, value: c.v, color: CHANNEL[c.k].color }))} height={18} />
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              {channels.map((c) => (
                <span key={c.k} className="flex items-center gap-1.5 t-small text-muted">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: CHANNEL[c.k].color }} />{CHANNEL[c.k].label} <span className="t-mono text-ink">{usd(c.v)}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <h3 className="mt-4 text-[24px] font-[460] tracking-[-0.4px] text-ink">Campaigns</h3>
      <div className="grid gap-5 lg:grid-cols-2">
        {d.campaigns.map((c) => <CampaignCard key={c.id} c={c} />)}
      </div>

      <h3 className="mt-4 text-[24px] font-[460] tracking-[-0.4px] text-ink">Automations</h3>
      <div className="flex flex-col gap-5">
        {autos.map((a) => (
          <AutomationCard key={a.id} studioId={studioId} a={a} onSaved={(x) => setAutos((l) => l.map((y) => (y.id === x.id ? x : y)))} />
        ))}
      </div>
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

function Node({ step, title, children, tone = "light" }: { step: string; title: ReactNode; children?: ReactNode; tone?: "light" | "dark" }) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col gap-1.5 rounded-[22px] p-4 ${tone === "dark" ? "bg-primary text-on-primary" : "bg-secondary text-ink"}`}>
      <span className={`t-label ${tone === "dark" ? "text-[#b8babc]" : "text-muted"}`}>{step}</span>
      <div className="text-[15px] leading-[1.4]">{title}</div>
      {children}
    </div>
  );
}

function Arrow() {
  return <span aria-hidden className="hidden shrink-0 items-center text-[#9a9c9e] md:flex"><IconChevron dir="right" size={18} /></span>;
}

function AutomationCard({ studioId, a, onSaved }: { studioId: string; a: Automation; onSaved: (a: Automation) => void }) {
  const [editing, setEditing] = useState(false);
  const [wait, setWait] = useState(a.waitHours);
  const [msg, setMsg] = useState(a.message);
  const [offer, setOffer] = useState<string>(a.offerPoints == null ? "" : String(a.offerPoints));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const on = a.status === "running";

  async function patch(body: Record<string, unknown>) {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/partner/${studioId}/automations/${a.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(j.error ?? "Failed"); return false; }
    onSaved(j);
    return true;
  }
  async function save() {
    if (await patch({ waitHours: wait, message: msg, offerPoints: offer === "" ? null : Number(offer) })) setEditing(false);
  }
  function cancel() { setWait(a.waitHours); setMsg(a.message); setOffer(a.offerPoints == null ? "" : String(a.offerPoints)); setEditing(false); setErr(null); }

  const rate = Math.round((a.converted / Math.max(1, a.triggered)) * 100);
  const field = "w-full rounded-2xl border border-hairline bg-surface px-3 py-2 text-[15px] text-ink outline-none";

  return (
    <article className={`${card} p-6 ${on ? "" : "opacity-90"}`}>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-ink"><IconBolt size={18} /></span>
        <h4 className="text-[20px] font-[460] tracking-[-0.3px] text-ink">{a.name}</h4>
        <ChannelChip channel={a.channel} />
        <span className="ml-auto flex items-center gap-3">
          {!editing && <button onClick={() => setEditing(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[15px] text-ink hover:bg-secondary"><IconEdit size={16} />Edit</button>}
          <button role="switch" aria-checked={on} aria-label={`${a.name} ${on ? "running" : "paused"}`} disabled={busy}
            onClick={() => patch({ status: on ? "paused" : "running" })}
            className="flex items-center gap-2 t-small text-muted">
            <span className={`relative h-7 w-12 rounded-full transition-colors ${on ? "bg-primary" : "bg-secondary-active"}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
            </span>
            {on ? "Running" : "Paused"}
          </button>
        </span>
      </div>

      <div className="flex flex-col items-stretch gap-2 md:flex-row">
        <Node step="When" title={a.trigger}><span className="t-label text-muted">Audience: {a.audience}</span></Node>
        <Arrow />
        <Node step="Wait" title={editing ? (
          <label className="flex items-center gap-2"><input type="number" min={0} max={336} value={wait} onChange={(e) => setWait(Number(e.target.value))} className={`${field} w-20 tabular-nums`} aria-label="Wait hours" /> hours</label>
        ) : a.waitHours === 0 ? "Right away" : `${a.waitHours} hours`} />
        <Arrow />
        <div className="flex min-w-0 flex-[2.2] flex-col gap-1.5 rounded-[22px] border border-hairline p-4">
          <span className="flex items-center gap-1.5 t-label text-muted">Send · {CHANNEL[a.channel].label}</span>
          {editing ? (
            <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} maxLength={320} className={field} aria-label="Message" />
          ) : <p className="text-[15px] leading-[1.45] text-ink">{a.message}</p>}
          {editing ? (
            <label className="mt-1 flex items-center gap-2 t-small text-muted">Offer
              <input type="number" step={100} min={0} value={offer} placeholder="none" onChange={(e) => setOffer(e.target.value)} className={`${field} w-28 tabular-nums`} aria-label="Offer points" /> pts
            </label>
          ) : a.offerPoints != null && <span className="mt-1 inline-flex w-fit rounded-full bg-secondary px-3 py-1 t-small text-ink">Offer: {a.offerPoints.toLocaleString()} pts</span>}
        </div>
        <Arrow />
        <Node step="Results, last 30 days" tone="dark" title={<span className="t-mono text-[22px]">{usd(a.revenueUsd)}</span>}>
          <span className="text-[13px] text-[#b8babc]">{a.triggered} triggered · {a.converted} booked</span>
          <span className="mt-1 h-1.5 w-full rounded-full bg-white/20"><span className="block h-1.5 rounded-full bg-white" style={{ width: `${Math.min(100, rate * 3)}%` }} /></span>
          <span className="text-[13px] text-[#b8babc]">{rate}% conversion</span>
        </Node>
      </div>

      {err && <p className="mt-3 t-small text-warning">{err}</p>}
      {editing && (
        <div className="mt-5 flex gap-2">
          <Button size="lg" disabled={busy} onClick={save}>Save changes</Button>
          <Button size="lg" variant="secondary" onClick={cancel}>Cancel</Button>
        </div>
      )}
    </article>
  );
}
