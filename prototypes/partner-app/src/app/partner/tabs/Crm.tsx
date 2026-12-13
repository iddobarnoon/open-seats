"use client";

import { useState } from "react";
import { Simulated } from "@/components/ui";
import { usd } from "@/lib/time";
import { card, CardTitle, SectionTitle, StackBar, useInsights } from "../kit";

type Contact = { ref: string; name: string; source: string; visits: number; lastVisitDays: number; firstVisitDays: number; spendUsd: number; viaOpenSeats: boolean };
type Segment = { key: string; label: string; desc: string; count: number; avgSpend: number; avgVisits: number; contacts: Contact[] };
type Data = { total: number; segments: Segment[]; sources: Record<string, number> };

const SEG_COLOR: Record<string, string> = { new: "#3f6b8a", risk: "#a65b2a", vip: "#202223", converted: "#6e7024", regular: "#8a6d1f" };
const SRC_COLOR = ["#202223", "#6e7024", "#3f6b8a", "#a65b2a", "#c4475a", "#8a6d1f"];

export default function Crm({ studioId }: { studioId: string }) {
  const d = useInsights<Data>(studioId, "crm");
  const [pick, setPick] = useState("new");
  if (!d) return <p className="t-body text-muted">Loading contacts…</p>;
  const seg = d.segments.find((s) => s.key === pick) ?? d.segments[0];
  const sources = Object.entries(d.sources).sort((a, b) => b[1] - a[1]);

  return (
    <section className="flex flex-col gap-6">
      <SectionTitle eyebrow="Neighborhood OS" title="CRM" sub={`${d.total} contacts from your booking tool and Open Seats, grouped into segments`} />
      <div className="flex flex-wrap gap-2">
        <Simulated what="Names and older visits simulated" />
        <Simulated what="Open Seats guests stay hashed" />
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {d.segments.map((s) => {
          const on = s.key === seg.key;
          return (
            <button key={s.key} onClick={() => setPick(s.key)} aria-pressed={on}
              className={`flex flex-col gap-3 rounded-[28px] border p-5 text-left transition-colors ${on ? "border-primary bg-surface" : "border-hairline bg-surface hover:bg-secondary"}`}>
              <span className="flex min-h-[40px] items-start gap-2 t-small text-muted"><span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SEG_COLOR[s.key] }} />{s.label}</span>
              <span className="t-mono text-[40px] leading-none tracking-[-1.5px] text-ink">{s.count}</span>
              <span className="h-1.5 w-full rounded-full bg-secondary"><span className="block h-1.5 rounded-full" style={{ width: `${(s.count / Math.max(1, d.total)) * 100}%`, background: SEG_COLOR[s.key] }} /></span>
              <span className="t-label text-muted">{Math.round((s.count / Math.max(1, d.total)) * 100)}% of contacts · avg {usd(Math.round(s.avgSpend))}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className={`${card} p-7`}>
          <CardTitle>Where contacts came from</CardTitle>
          <StackBar parts={sources.map(([k, v], i) => ({ label: k, value: v, color: SRC_COLOR[i % SRC_COLOR.length] }))} height={16} />
          <div className="mt-5 flex flex-col gap-3">
            {sources.map(([k, v], i) => (
              <div key={k} className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-sm" style={{ background: SRC_COLOR[i % SRC_COLOR.length] }} />
                <span className="flex-1 t-body text-ink">{k}</span>
                <span className="t-mono text-[16px] text-ink">{v}</span>
              </div>
            ))}
          </div>
          <div className="mt-8 grid grid-cols-2 gap-4 border-t border-hairline pt-6">
            <div><p className="t-mono text-[28px] text-ink">{seg.avgVisits}</p><p className="t-label text-muted">Avg visits, {seg.label.toLowerCase()}</p></div>
            <div><p className="t-mono text-[28px] text-ink">{usd(Math.round(seg.avgSpend))}</p><p className="t-label text-muted">Avg lifetime spend</p></div>
          </div>
        </div>

        <div className={`${card} p-7`}>
          <CardTitle right={<span className="t-small text-muted">{seg.count} contacts</span>}>{seg.label}</CardTitle>
          <p className="-mt-3 mb-4 t-body text-muted">{seg.desc}</p>
          {seg.contacts.length === 0 ? <p className="t-body text-muted">Nobody in this segment right now.</p> : (
            <div className="flex flex-col">
              <div className="grid grid-cols-[1.4fr_1fr_0.6fr_1.2fr_0.8fr] gap-3 border-b border-hairline pb-2 t-label text-muted">
                <span>Contact</span><span>Source</span><span className="text-right">Visits</span><span>Last visit</span><span className="text-right">Spend</span>
              </div>
              <div className="max-h-[420px] overflow-y-auto">
                {seg.contacts.slice(0, 40).map((c) => (
                  <div key={c.ref} className="grid grid-cols-[1.4fr_1fr_0.6fr_1.2fr_0.8fr] items-center gap-3 border-b border-hairline py-3 last:border-b-0">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-[12px] text-ink">{c.viaOpenSeats ? "B" : c.name.slice(0, 1)}</span>
                      <span className="truncate text-[15px] text-ink">{c.name}</span>
                    </span>
                    <span className="truncate t-small text-muted">{c.source}</span>
                    <span className="text-right t-mono text-[15px] text-ink">{c.visits}</span>
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 w-16 rounded-full bg-secondary"><span className="block h-1.5 rounded-full" style={{ width: `${Math.max(6, 100 - Math.min(100, (c.lastVisitDays / 45) * 100))}%`, background: c.lastVisitDays >= 14 ? "#a65b2a" : "#202223" }} /></span>
                      <span className="t-small text-muted">{c.lastVisitDays === 0 ? "today" : `${c.lastVisitDays}d ago`}</span>
                    </span>
                    <span className="text-right t-mono text-[15px] text-ink">{usd(Math.round(c.spendUsd))}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
