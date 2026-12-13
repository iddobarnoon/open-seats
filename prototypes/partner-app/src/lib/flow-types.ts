// Types for owner-built marketing automations, shared by the server (src/lib/flows.ts)
// and the builder UI. No I/O here, so client components can import it.

export type FlowChannel = "bilt" | "sms" | "email" | "instagram";
export type TriggerSource = "bilt" | "string" | "studio";

export type WaitStep = { type: "wait"; hours: number };
export type SendStep = { type: "send"; channel: FlowChannel; message: string; offerPoints?: number | null; biltCashBonusPct?: number | null };
export type BranchStep = { type: "branch"; if: "not_booked" | "not_opened"; else: "stop" };
export type Step = WaitStep | SendStep | BranchStep;

export type ParamValue = number | string;
export type TriggerParams = Record<string, ParamValue>;

export type ParamDef =
  | { key: string; label: string; kind: "number"; min: number; max: number; step: number; unit: string; default: number }
  | { key: string; label: string; kind: "select"; options: { value: string; label: string }[]; default: string };

/** One trigger as the client sees it (the catalog endpoint). */
export type TriggerInfo = {
  key: string; label: string; source: TriggerSource; description: string; dataNote: string;
  params: ParamDef[]; simulatedData: boolean;
};

export type FlowDraft = { name: string; triggerKey: string; triggerParams: TriggerParams; steps: Step[] };
export type Template = FlowDraft & { id: string; blurb: string };

export type WebMatch = { title: string; url: string; snippet: string; source: string };

export type FlowPreview = {
  trigger: { key: string; label: string; source: TriggerSource };
  /** People the flow would reach in 30 days. 0 with `floored` when under the 10-member privacy floor. */
  reach: number; floored: boolean; reachNote: string; reachSimulated: boolean;
  projected: { bookings: number; revenueUsd: number; conversionPct: number };
  /** String triggers only: what the web search found, and the query it ran (studio category and area only). */
  web: { query: string; matches: WebMatch[]; simulated: boolean } | null;
};

/** An automation row with its flow parsed, as the Marketing tab renders it. */
export type FlowAutomation = {
  id: string; name: string; channel: FlowChannel; trigger: string; waitHours: number; message: string; offerPoints: number | null;
  audience: string; status: "running" | "paused"; triggered: number; converted: number; revenueUsd: number; updatedAt: string;
  triggerKey: string | null; triggerParams: TriggerParams; triggerSource: TriggerSource; steps: Step[];
  projected: { reach: number; bookings: number; revenueUsd: number };
};

export const MAX_STEPS = 8;
export const MAX_MESSAGE = 320;
export const MAX_WAIT_HOURS = 336;
export const MAX_OFFER_POINTS = 50000;
export const MAX_BILT_CASH_BONUS = 0.25;

export const SOURCE_LABEL: Record<TriggerSource, string> = { bilt: "Bilt", string: "String", studio: "Studio" };
export const SOURCE_GROUP: Record<TriggerSource, string> = {
  bilt: "Bilt member data",
  string: "Web, found by String",
  studio: "Your studio",
};
