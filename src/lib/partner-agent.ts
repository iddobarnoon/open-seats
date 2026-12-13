import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, eq } from "drizzle-orm";
import { db, recommendations, studios } from "@/db";
import { ensureRecommendations } from "./engine";
import { crm, marketing, overview, reports } from "./insights";
import { usd, whenLabel } from "./time";

// The partner concierge: a studio owner asks about their business in plain
// language. Reads run as tools over the same data as the four tabs. Changes
// (approve, skip, edit a recommendation; pause or edit an automation) are only
// ever *proposed*: the chat shows a card and the owner confirms it, which calls
// the same endpoints the tabs use. With no ANTHROPIC_API_KEY a rule-based router
// picks the same tools, so the demo works without a key.

export type ChatMsg = { role: "user" | "assistant"; text: string };

export type Block =
  | { kind: "revenue"; revenue30: number; seats30: number; newCustomers30: number; cumulative: number[]; projection: { pace: number; postedUnsold: number; pendingUsd: number; total: number } }
  | { kind: "classes"; items: { title: string; when: string; booked: number; capacity: number; forecastPct: number; status: string }[] }
  | { kind: "proposeRec"; recId: string; type: string; text: string; action: "approve" | "skip"; seats: number; pointsPrice: number; impactUsd: number; edited: boolean }
  | { kind: "weekly"; weeks: { label: string; usd: number }[] }
  | { kind: "payments"; tender: Record<string, number> }
  | { kind: "classFill"; classes: { title: string; fillPct: number; openSeatsNights: number }[] }
  | { kind: "competitors"; list: { name: string; avgPrice: number; fillPct: number; biltPartner: boolean; you: boolean; miles: number }[] }
  | { kind: "segments"; total: number; segments: { key: string; label: string; count: number; avgSpend: number }[] }
  | { kind: "segment"; label: string; desc: string; count: number; contacts: { name: string; source: string; visits: number; lastVisitDays: number; spendUsd: number }[] }
  | { kind: "campaigns"; campaigns: { name: string; channel: string; status: string; sent: number; opened: number; clicked: number; booked: number; revenueUsd: number }[] }
  | { kind: "automations"; automations: { id: string; name: string; channel: string; status: string; waitHours: number; offerPoints: number | null; converted: number; revenueUsd: number }[] }
  | { kind: "proposeAuto"; automationId: string; name: string; channel: string; changes: { status?: "running" | "paused"; waitHours?: number; message?: string; offerPoints?: number | null }; before: { status: string; waitHours: number; message: string; offerPoints: number | null } };

type Ctx = { studioId: string; blocks: Block[] };

function pendingRecs(studioId: string) {
  return db.select().from(recommendations)
    .where(and(eq(recommendations.studioId, studioId), eq(recommendations.status, "pending"))).all()
    .map((r) => ({ ...r, payload: JSON.parse(r.payload) as Record<string, number | string> }));
}

// ---------------- Tools (shared by Claude and the rule router) ----------------

const TOOLS = {
  get_overview(c: Ctx) {
    const o = overview(c.studioId)!;
    c.blocks.push({ kind: "revenue", revenue30: o.revenue30, seats30: o.seats30, newCustomers30: o.newCustomers30, cumulative: o.cumulative, projection: o.projection });
    return { revenueLast30Days: o.revenue30, seatsFilled: o.seats30, newCustomers: o.newCustomers30, projectedNext30Days: o.projection };
  },
  get_next_classes(c: Ctx) {
    const o = overview(c.studioId)!;
    const recs = pendingRecs(c.studioId);
    const items = o.next3.map((x) => ({
      title: x.title, when: whenLabel(x.startsAt), booked: x.booked, capacity: x.capacity, forecastPct: x.forecastPct,
      status: x.recId ? "decision needed" : x.listing ? `Open Seats live, ${x.listing.seatsPosted - x.listing.seats} of ${x.listing.seatsPosted} sold` : x.forecastPct >= 60 ? "on pace" : "watching",
    }));
    c.blocks.push({ kind: "classes", items });
    return { nextClasses: items, pendingRecommendations: recs.map((r) => ({ id: r.id, type: r.type, text: r.reasoning, estimatedUsd: r.estimatedImpactUsd, seats: r.payload.seats, pointsPrice: r.payload.pointsPrice, maxSeats: r.payload.maxSeats, minPointsPrice: r.payload.minPointsPrice, maxPointsPrice: r.payload.maxPointsPrice })) };
  },
  get_reports(c: Ctx, i: { section?: string }) {
    const r = reports(c.studioId)!;
    const s = i.section ?? "weekly";
    if (s === "payments") { c.blocks.push({ kind: "payments", tender: r.tender }); return { tenderUsd: r.tender }; }
    if (s === "classes") { c.blocks.push({ kind: "classFill", classes: r.classes }); return { classes: r.classes }; }
    if (s === "competitors") { c.blocks.push({ kind: "competitors", list: r.competitors }); return { competitors: r.competitors, note: "Some competitor data is simulated." }; }
    c.blocks.push({ kind: "weekly", weeks: r.weekly.map((w) => ({ label: w.label, usd: w.usd })) });
    return { weekly: r.weekly, totals: r.totals };
  },
  get_crm(c: Ctx, i: { segment?: string }) {
    const d = crm(c.studioId)!;
    const seg = d.segments.find((s) => s.key === i.segment);
    if (seg) {
      c.blocks.push({ kind: "segment", label: seg.label, desc: seg.desc, count: seg.count, contacts: seg.contacts.slice(0, 6) });
      return { segment: seg.label, count: seg.count, avgSpend: seg.avgSpend, avgVisits: seg.avgVisits, top: seg.contacts.slice(0, 6).map((x) => ({ name: x.name, visits: x.visits, lastVisitDaysAgo: x.lastVisitDays, spendUsd: x.spendUsd })) };
    }
    c.blocks.push({ kind: "segments", total: d.total, segments: d.segments.map((s) => ({ key: s.key, label: s.label, count: s.count, avgSpend: s.avgSpend })) });
    return { totalContacts: d.total, segments: d.segments.map((s) => ({ key: s.key, label: s.label, count: s.count, avgSpend: s.avgSpend })), sources: d.sources };
  },
  get_marketing(c: Ctx, i: { focus?: string }) {
    const m = marketing(c.studioId)!;
    if (i.focus !== "automations") c.blocks.push({ kind: "campaigns", campaigns: m.campaigns });
    if (i.focus !== "campaigns") c.blocks.push({ kind: "automations", automations: m.automations });
    return { campaigns: m.campaigns.map((x) => ({ name: x.name, channel: x.channel, status: x.status, audience: x.audience, sent: x.sent, opened: x.opened, clicked: x.clicked, booked: x.booked, revenueUsd: x.revenueUsd })), automations: m.automations, revenueByChannel: m.byChannel, note: "Campaign and automation stats are simulated." };
  },
  propose_recommendation_decision(c: Ctx, i: { recommendationId: string; action: "approve" | "skip"; seats?: number; pointsPrice?: number }) {
    const rec = pendingRecs(c.studioId).find((r) => r.id === i.recommendationId);
    if (!rec) return { error: "No pending recommendation with that id" };
    const seats = i.seats ?? Number(rec.payload.seats), price = i.pointsPrice ?? Number(rec.payload.pointsPrice);
    if (i.action === "approve") {
      if (seats < 1 || seats > Number(rec.payload.maxSeats)) return { error: `Seats must be 1 to ${rec.payload.maxSeats}` };
      if (price < Number(rec.payload.minPointsPrice) || price > Number(rec.payload.maxPointsPrice)) return { error: `Points must be ${rec.payload.minPointsPrice} to ${rec.payload.maxPointsPrice}` };
    }
    c.blocks.push({ kind: "proposeRec", recId: rec.id, type: rec.type, text: rec.reasoning, action: i.action, seats, pointsPrice: price, impactUsd: rec.estimatedImpactUsd, edited: seats !== Number(rec.payload.seats) || price !== Number(rec.payload.pointsPrice) });
    return { proposed: true, note: "Shown to the owner as a card. Nothing changes until they confirm." };
  },
  propose_automation_change(c: Ctx, i: { automationId: string; status?: "running" | "paused"; waitHours?: number; message?: string; offerPoints?: number | null }) {
    const a = marketing(c.studioId)!.automations.find((x) => x.id === i.automationId);
    if (!a) return { error: "No automation with that id" };
    const changes: Extract<Block, { kind: "proposeAuto" }>["changes"] = {};
    if (i.status && i.status !== a.status) changes.status = i.status;
    if (i.waitHours != null) { if (i.waitHours < 0 || i.waitHours > 336) return { error: "Wait must be 0 to 336 hours" }; changes.waitHours = i.waitHours; }
    if (i.message) changes.message = i.message.slice(0, 320);
    if (i.offerPoints !== undefined) changes.offerPoints = i.offerPoints;
    if (!Object.keys(changes).length) return { error: i.status ? `it's already ${a.status}` : "that's already how it's set" };
    c.blocks.push({ kind: "proposeAuto", automationId: a.id, name: a.name, channel: a.channel, changes, before: { status: a.status, waitHours: a.waitHours, message: a.message, offerPoints: a.offerPoints } });
    return { proposed: true, note: "Shown to the owner as a card. Nothing changes until they confirm." };
  },
};
type ToolName = keyof typeof TOOLS;

const TOOL_DEFS: Anthropic.Tool[] = [
  { name: "get_overview", description: "Open Seats revenue for the last 30 days, seats filled, new customers, and the projected next 30 days.", input_schema: { type: "object", properties: {} } },
  { name: "get_next_classes", description: "The next three classes with fill and forecast, plus every pending recommendation (ids, seats, points, guardrails). Call before proposing a decision.", input_schema: { type: "object", properties: {} } },
  { name: "get_reports", description: "Detailed reports. section: weekly (revenue by week), payments (points / Bilt Cash / card), classes (fill rate by class), competitors (nearby studios: price, fill, Bilt partner).", input_schema: { type: "object", properties: { section: { type: "string", enum: ["weekly", "payments", "classes", "competitors"] } } } },
  { name: "get_crm", description: "Contact segments. Omit segment for all counts; or pass one of new, risk (at risk of churning), vip (high-priority relationships), converted (Open Seats guests who came back), regular.", input_schema: { type: "object", properties: { segment: { type: "string", enum: ["new", "risk", "vip", "converted", "regular"] } } } },
  { name: "get_marketing", description: "Active campaigns (funnel and revenue per channel) and automations (ids, status, wait, message, offer, results).", input_schema: { type: "object", properties: { focus: { type: "string", enum: ["campaigns", "automations", "both"] } } } },
  { name: "propose_recommendation_decision", description: "Propose approving (optionally with edited seats / points) or skipping a pending recommendation. Shows a confirm card; it does not change anything by itself.", input_schema: { type: "object", properties: { recommendationId: { type: "string" }, action: { type: "string", enum: ["approve", "skip"] }, seats: { type: "integer" }, pointsPrice: { type: "integer" } }, required: ["recommendationId", "action"] } },
  { name: "propose_automation_change", description: "Propose pausing/resuming an automation or changing its wait (hours), message, or points offer (null removes the offer). Shows a confirm card; it does not change anything by itself.", input_schema: { type: "object", properties: { automationId: { type: "string" }, status: { type: "string", enum: ["running", "paused"] }, waitHours: { type: "integer" }, message: { type: "string" }, offerPoints: { type: ["integer", "null"] } }, required: ["automationId"] } },
];

function runTool(c: Ctx, name: string, input: unknown) {
  const fn = TOOLS[name as ToolName] as ((c: Ctx, i: unknown) => unknown) | undefined;
  if (!fn) return { error: `Unknown tool ${name}` };
  try { return fn(c, (input ?? {}) as never); } catch (e) { return { error: (e as Error).message }; }
}

// ---------------- Claude path ----------------

let client: Anthropic | null = null;

async function withClaude(c: Ctx, studioName: string, history: ChatMsg[]): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
  const system =
    `You are the Open Seats business concierge for ${studioName}, an independent studio on Bilt. The owner asks about ` +
    "their business in plain language. Use the tools to look things up; never invent numbers, names, or ids. Answer in " +
    "two to four short sentences, like a sharp operations friend texting back. The app shows a visual card for every " +
    "tool you call, so don't repeat whole tables: say what matters and why. To change anything (approve, skip or edit a " +
    "recommendation; pause, resume or edit an automation) call a propose_ tool and tell the owner to confirm the card. " +
    "Never claim a change was made. Mention when data is simulated if it matters to the answer. No emoji.";
  const messages: Anthropic.MessageParam[] = history.slice(-12).map((m) => ({ role: m.role, content: m.text }));
  try {
    for (let turn = 0; turn < 6; turn++) {
      const res = await client.messages.create({
        model: "claude-opus-5-5", max_tokens: 4000, system, tools: TOOL_DEFS, messages,
        output_config: { effort: "low" },
      });
      if (res.stop_reason === "refusal") return null;
      messages.push({ role: "assistant", content: res.content });
      if (res.stop_reason !== "tool_use") {
        return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim() || null;
      }
      const results: Anthropic.ToolResultBlockParam[] = res.content.flatMap((b) =>
        b.type === "tool_use" ? [{ type: "tool_result" as const, tool_use_id: b.id, content: JSON.stringify(runTool(c, b.name, b.input)) }] : []);
      messages.push({ role: "user", content: results });
    }
    return "I looked through a lot there. Here's what I found.";
  } catch (err) {
    console.warn("[partner-agent] Claude failed:", err instanceof Anthropic.APIError ? err.status : (err as Error).message);
    c.blocks = [];
    return null;
  }
}

// ---------------- Rule path ----------------

function nums(s: string) { return (s.replace(/,/g, "").match(/\d+(\.\d+)?k?/g) ?? []).map((x) => (x.endsWith("k") ? parseFloat(x) * 1000 : Number(x))); }

function withRules(c: Ctx, q: string): string {
  const s = q.toLowerCase();
  const recs = pendingRecs(c.studioId);

  // Decisions on recommendations
  if (/\b(approve|post|yes|skip|edit|change)\b/.test(s) && recs.length && !/automation|campaign|email|sms|reminder|welcome|win back/.test(s)) {
    const type = /create|new class|tufting|add a/.test(s) ? "create" : /shift|move/.test(s) ? "shift" : "fill";
    const rec = recs.find((r) => r.type === type) ?? recs[0];
    if (/\bskip\b/.test(s)) {
      TOOLS.propose_recommendation_decision(c, { recommendationId: rec.id, action: "skip" });
      return "Here's the skip. Confirm and I won't post it.";
    }
    const n = nums(s);
    const seats = n.find((x) => x > 0 && x <= 20);
    const price = n.find((x) => x >= 100);
    const out = TOOLS.propose_recommendation_decision(c, { recommendationId: rec.id, action: "approve", seats, pointsPrice: price }) as { error?: string };
    if (out.error) return `Can't do that one: ${out.error}.`;
    const blk = c.blocks[c.blocks.length - 1] as Extract<Block, { kind: "proposeRec" }>;
    return blk.edited
      ? `Ready to post ${blk.seats} seats at ${blk.pointsPrice.toLocaleString()} pts instead. Confirm the card and members can book right away.`
      : `Ready to post. ${rec.reasoning.split("?")[0]}. Confirm the card and members can book right away.`;
  }

  // Automations
  const m = marketing(c.studioId)!;
  // Best name match: whole name first, else the most distinctive words in common.
  const generic = new Set(["class", "classes", "back", "automation"]);
  const scored = m.automations.map((a) => {
    const n = a.name.toLowerCase();
    const words = n.split(" ").filter((w) => w.length > 3 && !generic.has(w));
    return { a, score: s.includes(n) ? 100 : words.filter((w) => s.includes(w)).length + (n.includes("back") && /welcome|win/.test(s) && s.includes(n.split(" ")[0]) ? 1 : 0) };
  }).sort((x, y) => y.score - x.score);
  const auto = scored[0]?.score ? scored[0].a : undefined;
  if (auto && /pause|stop|turn off|resume|restart|turn on|wait|delay|offer|message|change|edit/.test(s)) {
    const n = nums(s);
    const patch: Parameters<typeof TOOLS.propose_automation_change>[1] = { automationId: auto.id };
    if (/pause|stop|turn off/.test(s)) patch.status = "paused";
    if (/resume|restart|turn on|start/.test(s)) patch.status = "running";
    if (/wait|delay|hour/.test(s) && n.length) patch.waitHours = n[0] * (/day/.test(s) ? 24 : 1);
    if (/offer|pts|points/.test(s) && n.length) patch.offerPoints = /no offer|remove/.test(s) ? null : n[n.length - 1];
    const msgMatch = q.match(/["“](.+?)["”]/);
    if (msgMatch) patch.message = msgMatch[1];
    const out = TOOLS.propose_automation_change(c, patch) as { error?: string };
    if (out.error) return `“${auto.name}”: ${out.error}.`;
    return `Here's the change to “${auto.name}”. Confirm it and it takes effect for the next trigger.`;
  }
  if (/automation/.test(s)) {
    TOOLS.get_marketing(c, { focus: "automations" });
    const run = m.automations.filter((a) => a.status === "running");
    const best = [...m.automations].sort((a, b) => b.revenueUsd - a.revenueUsd)[0];
    return `${run.length} of ${m.automations.length} automations are running. “${best.name}” earns the most, ${usd(best.revenueUsd)} in 30 days. Ask me to pause one or change its wait, message or offer.`;
  }
  if (/campaign|marketing|email|instagram|channel/.test(s)) {
    TOOLS.get_marketing(c, { focus: "campaigns" });
    const best = [...m.campaigns].sort((a, b) => b.revenueUsd - a.revenueUsd)[0];
    return `${m.campaigns.filter((x) => x.status === "active").length} campaigns are active. “${best.name}” brings in the most, ${usd(best.revenueUsd)} from ${best.booked} bookings. Campaign stats are simulated.`;
  }

  // CRM
  const segKey = /churn|at risk|risk|losing|lapsed/.test(s) ? "risk" : /vip|high.priority|best customer|top customer|most valuable/.test(s) ? "vip"
    : /new member|new customer|first.time|newcomer/.test(s) ? "new" : /convert|came back|return/.test(s) ? "converted" : /regular/.test(s) ? "regular" : null;
  if (segKey) {
    const out = TOOLS.get_crm(c, { segment: segKey }) as { segment: string; count: number; avgSpend: number; top: { name: string }[] };
    return `${out.count} contacts in ${out.segment.toLowerCase()}, averaging ${usd(Math.round(out.avgSpend))} lifetime.${out.top[0] ? ` ${out.top[0].name} is at the top.` : ""}`;
  }
  if (/crm|contact|customer|segment|member/.test(s)) {
    const out = TOOLS.get_crm(c, {}) as { totalContacts: number; segments: { label: string; count: number }[] };
    const risk = out.segments.find((x) => x.label.startsWith("At risk"));
    return `You have ${out.totalContacts} contacts.${risk ? ` ${risk.count} are at risk of churning; ask about them to see who.` : ""}`;
  }

  // Reports
  if (/compet|nearby|other studio|rival|price compar/.test(s)) {
    const out = TOOLS.get_reports(c, { section: "competitors" }) as { competitors: { name: string; fillPct: number; you: boolean }[] };
    const rank = out.competitors.findIndex((x) => x.you) + 1;
    return `You rank ${rank} of ${out.competitors.length} nearby ${rank === 1 ? "on fill, ahead of everyone" : "on fill"}. Some competitor numbers are simulated.`;
  }
  if (/pay|tender|bilt cash|points|card/.test(s)) {
    const out = TOOLS.get_reports(c, { section: "payments" }) as { tenderUsd: Record<string, number> };
    const top = Object.entries(out.tenderUsd).sort((a, b) => b[1] - a[1])[0];
    return `Most Open Seats revenue came in as ${top[0] === "biltCash" ? "Bilt Cash" : top[0]}: ${usd(Math.round(top[1]))}.`;
  }
  if (/fill|slow|empty|which class|best class|worst class/.test(s)) {
    const out = TOOLS.get_reports(c, { section: "classes" }) as { classes: { title: string; fillPct: number }[] };
    const low = out.classes[0], high = out.classes[out.classes.length - 1];
    return low ? `${low.title} is your emptiest class at ${low.fillPct}% full; ${high.title} is your fullest at ${high.fillPct}%.` : "No class history yet.";
  }
  if (/week|trend|report|over time|history/.test(s)) {
    TOOLS.get_reports(c, { section: "weekly" });
    return "Here's Open Seats revenue by week for the last six weeks.";
  }

  // Classes and decisions
  if (/next|upcoming|today|tomorrow|tonight|class|urgent|need|pending|decision|todo|to do/.test(s)) {
    const out = TOOLS.get_next_classes(c) as { nextClasses: { title: string; status: string }[]; pendingRecommendations: { text: string }[] };
    const need = out.nextClasses.find((x) => x.status === "decision needed");
    return need ? `${need.title} needs a decision. ${out.pendingRecommendations.length} recommendation${out.pendingRecommendations.length === 1 ? "" : "s"} pending; say "approve" to post the fill.` : "Your next three classes are on track. Nothing needs you right now.";
  }

  // Revenue (default for money talk)
  if (/revenue|earn|made|money|sales|how.*doing|business|bilt|project|forecast|month/.test(s)) {
    const out = TOOLS.get_overview(c) as { revenueLast30Days: number; seatsFilled: number; projectedNext30Days: { total: number } };
    return `Bilt brought you ${usd(Math.round(out.revenueLast30Days))} over the last 30 days from ${out.seatsFilled} seats. At this pace, plus what's posted and pending, next 30 days look like ${usd(Math.round(out.projectedNext30Days.total))}.`;
  }

  return "I can look up revenue and projections, your next classes, reports and competitors, customer segments, and campaigns. I can also approve or skip recommendations and pause or edit automations. Try one of the suggestions.";
}

// ---------------- Entry ----------------

export async function partnerChat(studioId: string, history: ChatMsg[]) {
  const studio = db.select().from(studios).where(eq(studios.id, studioId)).get();
  if (!studio) return null;
  if (studio.isBiltPartner) await ensureRecommendations(studioId);
  const c: Ctx = { studioId, blocks: [] };
  const last = history[history.length - 1]?.text ?? "";
  const viaClaude = await withClaude(c, studio.name, history);
  if (viaClaude) return { reply: viaClaude, blocks: c.blocks, by: "claude" as const };
  c.blocks = [];
  return { reply: withRules(c, last), blocks: c.blocks, by: "rules" as const };
}
