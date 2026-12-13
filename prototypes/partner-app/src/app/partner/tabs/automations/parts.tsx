"use client";

import { useEffect, useState, type ReactNode } from "react";
import { IconChevron } from "@/components/icons";
import { SOURCE_LABEL, type Step, type Template, type TriggerInfo, type TriggerSource } from "@/lib/flow-types";
import { CHANNEL } from "../../kit";

/** Where a trigger's data comes from. Bilt = the member data Neighborhood OS adds; String = public web search; Studio = your own schedule. */
export function SourceChip({ source }: { source: TriggerSource }) {
  const look = source === "bilt" ? "bg-primary text-on-primary" : source === "string" ? "border border-hairline bg-surface text-ink" : "bg-secondary text-ink";
  return <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 t-label ${look}`}>{SOURCE_LABEL[source]}</span>;
}

export function Node({ step, title, children, tone = "light", className = "" }: { step: ReactNode; title: ReactNode; children?: ReactNode; tone?: "light" | "dark"; className?: string }) {
  return (
    <div className={`flex min-w-[140px] flex-1 flex-col gap-1.5 rounded-[22px] p-4 ${tone === "dark" ? "bg-primary text-on-primary" : "bg-secondary text-ink"} ${className}`}>
      <span className={`flex items-center gap-1.5 t-label ${tone === "dark" ? "text-[#b8babc]" : "text-muted"}`}>{step}</span>
      <div className="text-[15px] leading-[1.4]">{title}</div>
      {children}
    </div>
  );
}

export function Arrow() {
  return <span aria-hidden className="hidden shrink-0 items-center text-[#9a9c9e] md:flex"><IconChevron dir="right" size={18} /></span>;
}

export const BRANCH_LABEL = { not_booked: "If they haven't booked", not_opened: "If they haven't opened it" } as const;

export function waitLabel(h: number) {
  if (h === 0) return "Right away";
  if (h % 24 === 0 && h >= 48) return `${h / 24} days`;
  return `${h} ${h === 1 ? "hour" : "hours"}`;
}

/** One step of a flow, read-only, as a node in the card's flow row. */
export function StepNode({ s }: { s: Step }) {
  if (s.type === "wait") return <Node step="Wait" title={waitLabel(s.hours)} />;
  if (s.type === "branch") return <Node step="Branch" title={BRANCH_LABEL[s.if]}><span className="t-label text-muted">Otherwise stop</span></Node>;
  return (
    <div className="flex min-w-[200px] flex-[2.2] flex-col gap-1.5 rounded-[22px] border border-hairline p-4">
      <span className="t-label text-muted">Send · {CHANNEL[s.channel].label}</span>
      <p className="text-[15px] leading-[1.45] text-ink">{s.message}</p>
      {(s.offerPoints || s.biltCashBonusPct) ? (
        <span className="mt-1 flex flex-wrap gap-1.5">
          {s.offerPoints ? <span className="inline-flex w-fit rounded-full bg-secondary px-3 py-1 t-small text-ink">Offer: {s.offerPoints.toLocaleString()} pts</span> : null}
          {s.biltCashBonusPct ? <span className="inline-flex w-fit rounded-full bg-secondary px-3 py-1 t-small text-ink">{Math.round(s.biltCashBonusPct * 100)}% Bilt Cash back</span> : null}
        </span>
      ) : null}
    </div>
  );
}

export type FlowCatalog = { triggers: TriggerInfo[]; templates: Template[]; stringLive: boolean };

/** Trigger catalog and templates for a studio (Neighborhood OS only). */
export function useFlowCatalog(studioId: string) {
  const [d, setD] = useState<{ id: string; data: FlowCatalog } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/partner/${studioId}/automations/catalog`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (alive && x) setD({ id: studioId, data: x }); });
    return () => { alive = false; };
  }, [studioId]);
  return d?.id === studioId ? d.data : null;
}
