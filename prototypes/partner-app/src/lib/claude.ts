import { services } from "../integration/services";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";

// Claude is used for language only: phrasing recommendations, writing the
// member plan message, and choosing among listings the code already filtered.
// Every call has a deterministic fallback, so the demo works without a key.

// In the workspace, use the same configured client and model as member chat.
// Only the standalone Next demo owns its own client.
let client: Anthropic | null = null;
export function modelProvider() {
  const runtime = services.getStore();
  if (runtime) return runtime.claude;
  if (!process.env.ANTHROPIC_API_KEY) return undefined;
  const sdk = client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
  return {
    model: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5",
    use: <A>(run: (client: Anthropic, signal: AbortSignal) => Promise<A>) => run(sdk, AbortSignal.timeout(45_000)),
  };
}

export function claudeEnabled() {
  return Boolean(modelProvider());
}

async function parse<T extends z.ZodType>(schema: T, system: string, user: string): Promise<z.infer<T> | null> {
  const c = modelProvider();
  if (!c) return null;
  try {
    const res = await c.use((sdk, signal) => sdk.messages.parse({
      model: c.model,
      max_tokens: 4000,
      system,
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      messages: [{ role: "user", content: user }],
    }, { signal, timeout: 25_000, maxRetries: 1 }));
    if (res.stop_reason === "refusal") return null;
    return (res.parsed_output as z.infer<T> | null) ?? null;
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.warn("[claude] rate limited");
    else if (err instanceof Anthropic.APIError) console.warn(`[claude] API error ${err.status}`);
    else console.warn("[claude] request failed:", (err as Error).message);
    return null;
  }
}

// ---------- Partner: phrase recommendation cards ----------

export async function phraseRecommendations(
  studio: { name: string; category: string },
  drafts: { type: string; topReason: string; template: string; payload: Record<string, unknown> }[],
): Promise<string[] | null> {
  const schema = z.object({ cards: z.array(z.object({ index: z.number().int(), text: z.string() })) });
  const out = await parse(
    schema,
    "You write the headline of a recommendation card for a busy independent studio owner: one short question, " +
      "under 14 words, that names the action (e.g. \"Post 4 seats in tomorrow's 7pm wheel class at 2,800 pts?\"). " +
      "The card already shows the estimate and the reason, so leave both out. Use exactly the numbers given; never " +
      "invent a number or fact. No exclamation marks, no emoji.",
    `Studio: ${studio.name} (${studio.category}).\n\n` +
      drafts.map((d, i) => `#${i} type=${d.type}\nfacts: ${d.topReason}\ndraft: ${d.template}\ndata: ${JSON.stringify(d.payload)}`).join("\n\n") +
      `\n\nReturn one card per #index.`,
  );
  if (!out) return null;
  return drafts.map((d, i) => out.cards.find((c) => c.index === i)?.text?.trim() || d.template);
}

// ---------- Member: plan and chat ----------

export type ListingForAgent = {
  listingId: string; studio: string; category: string; title: string; when: string; startsAt: string;
  distanceMi: number; pointsPrice: number; priceUsd: number; seatsLeft: number;
};

export type Balances = { points: number; biltCashUsd: number; unusedCreditsUsd: number };

const PlanSchema = z.object({
  message: z.string(),
  picks: z.array(z.object({ listingId: z.string(), why: z.string() })),
  reasoning: z.string(),
});
export type Plan = z.infer<typeof PlanSchema> & { by: "claude" | "rules" };

export async function planWeek(balances: Balances, items: ListingForAgent[]): Promise<Plan> {
  const fallback = rulePlan(balances, items);
  if (!items.length) return fallback;
  const out = await parse(
    PlanSchema,
    "You are the Open Seats agent inside the Bilt app. You help a member turn points and Bilt Cash into local " +
      "classes this week. Pick 2 or 3 listings from the list ONLY (use their listingId). Prefer: a total the balance " +
      "covers, a mix of categories (one creative, one fitness when possible), sooner and closer classes, and no two " +
      "classes at overlapping times. The message is one or two sentences in second person that names the balance, " +
      "e.g. \"You have $60 of Bilt Cash and 14,000 points. Here's a plan for this week.\" `why` is under 12 words per " +
      "pick. `reasoning` explains the choice in 2-3 short sentences for a 'Why these?' expander. Never invent prices.",
    `Balances: ${JSON.stringify(balances)}\nListings: ${JSON.stringify(items)}`,
  );
  if (!out) return fallback;
  const valid = out.picks.filter((p) => items.some((i) => i.listingId === p.listingId)).slice(0, 3);
  if (!valid.length) return fallback;
  return { ...out, picks: valid, by: "claude" };
}

const QuerySchema = z.object({
  categories: z.array(z.enum(["fitness", "pottery", "tufting", "printmaking", "cooking", "creative"])),
  dayOfWeek: z.number().int().nullable(),
  maxPoints: z.number().int().nullable(),
  timeOfDay: z.enum(["morning", "afternoon", "evening", "any"]),
});
export type ParsedQuery = z.infer<typeof QuerySchema>;

export async function parseQuery(q: string, todayName: string): Promise<{ query: ParsedQuery; by: "claude" | "rules" }> {
  const out = await parse(
    QuerySchema,
    "Turn a member's request for a local class into filters. dayOfWeek: 0=Sunday..6=Saturday, null if not said. " +
      "'creative' means any of pottery, tufting, printmaking, cooking. maxPoints from phrases like 'under 3,000 points'.",
    `Today is ${todayName}. Request: ${q}`,
  );
  if (out) return { query: out, by: "claude" };
  return { query: ruleQuery(q), by: "rules" };
}

export async function answerChat(q: string, balances: Balances, items: ListingForAgent[]) {
  const schema = z.object({ reply: z.string(), listingIds: z.array(z.string()) });
  const out = await parse(
    schema,
    "You are the Open Seats agent in the Bilt app. Answer the member in one or two friendly sentences and choose up " +
      "to 3 listings from the given list only (by listingId). If none match, say so and suggest the closest option " +
      "from the list. Never invent classes or prices.",
    `Member asked: ${q}\nBalances: ${JSON.stringify(balances)}\nMatching listings: ${JSON.stringify(items)}`,
  );
  if (out) {
    const ids = out.listingIds.filter((id) => items.some((i) => i.listingId === id)).slice(0, 3);
    return { reply: out.reply, listingIds: ids, by: "claude" as const };
  }
  return {
    reply: items.length ? `Found ${Math.min(3, items.length)} that fit.` : "Nothing matches that yet. Try a different day or a higher points limit.",
    listingIds: items.slice(0, 3).map((i) => i.listingId),
    by: "rules" as const,
  };
}

// ---------- MCP balance extraction (unknown result shapes) ----------

const BalanceSchema = z.object({
  points: z.number().nullable(),
  biltCashUsd: z.number().nullable(),
  unusedCreditsUsd: z.number().nullable(),
  statusTier: z.string().nullable(),
});

/** Last resort when the MCP result shape didn't match known keys. Only numbers come back. */
export async function extractBalances(rawToolText: string) {
  return parse(
    BalanceSchema,
    "Extract the member's current values from these Bilt account tool results. points = Bilt Points balance; " +
      "biltCashUsd = Bilt Cash balance in dollars; unusedCreditsUsd = this month's unused credits in dollars (fitness, " +
      "dining, travel or similar monthly credits), null if not present; statusTier = status name. Use null when absent.",
    rawToolText.slice(0, 20000),
  );
}

// ---------- deterministic fallbacks ----------

function rulePlan(b: Balances, items: ListingForAgent[]): Plan {
  const sorted = [...items].sort((a, x) => a.startsAt.localeCompare(x.startsAt) || a.distanceMi - x.distanceMi);
  const picks: ListingForAgent[] = [];
  let budget = b.points;
  for (const i of sorted) {
    if (picks.length >= 3) break;
    if (picks.some((p) => p.category === i.category)) continue;
    if (i.pointsPrice > budget && i.priceUsd > b.biltCashUsd) continue;
    picks.push(i);
    budget -= i.pointsPrice;
  }
  for (const i of sorted) {
    if (picks.length >= 2) break;
    if (!picks.includes(i)) picks.push(i);
  }
  return {
    message: `You have $${b.biltCashUsd.toLocaleString()} of Bilt Cash and ${b.points.toLocaleString()} points. Here's a plan for this week.`,
    picks: picks.map((p) => ({ listingId: p.listingId, why: `${p.when}, ${p.distanceMi} mi away` })),
    reasoning: "Picked the soonest classes your balance covers, one per category, closest first.",
    by: "rules",
  };
}

function ruleQuery(q: string): ParsedQuery {
  const s = q.toLowerCase();
  const cats = (["fitness", "pottery", "tufting", "printmaking", "cooking", "creative"] as const).filter((c) => s.includes(c));
  if (/yoga|pilates|ride|spin|strength|hiit|workout/.test(s)) cats.push("fitness");
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const d = days.findIndex((x) => s.includes(x));
  const m = s.replace(/,/g, "").match(/under\s+(\d+)\s*k?/);
  let maxPoints: number | null = m ? Number(m[1]) : null;
  if (maxPoints && /under\s+\d+\s*k/.test(s.replace(/,/g, ""))) maxPoints *= 1000;
  return {
    categories: cats,
    dayOfWeek: d >= 0 ? d : null,
    maxPoints,
    timeOfDay: /morning/.test(s) ? "morning" : /afternoon/.test(s) ? "afternoon" : /evening|tonight|night/.test(s) ? "evening" : "any",
  };
}

// ---------- Partner: a pattern the owner describes → a rule set ----------

export type PatternClass = { key: string; label: string; avgFillPct: number | null; onOpenSeats: boolean };
export type PatternStandard = { floorUsd: number; releaseWindowHours: number; maxSeats: number; releaseBelowPct: number };
export type InterpretedPattern = {
  name: string; keys: string[]; observation: string; why: string;
  floorUsd?: number; releaseWindowHours?: number; maxSeats?: number; releaseBelowPct?: number; by: "claude";
  lean?: "quiet" | "busy";
};

/**
 * Read what the owner sees ("Sunday evenings never fill, open them earlier") and pick the
 * classes it means plus any rule values it names. Null without a key or on failure; the
 * caller falls back to keyword matching. Numbers are checked against limits by the caller.
 */
export async function interpretPattern(text: string, classes: PatternClass[], standard: PatternStandard): Promise<InterpretedPattern | { question: string } | null> {
  const schema = z.object({
    clear: z.boolean(),
    question: z.string(),
    name: z.string(),
    classKeys: z.array(z.string()),
    observation: z.string(),
    why: z.string(),
    floorUsd: z.number().nullable(),
    releaseWindowHours: z.number().nullable(),
    maxSeats: z.number().nullable(),
    releaseBelowPct: z.number().nullable(),
    lean: z.enum(["quiet", "busy", "neither"]),
  });
  const out = await parse(
    schema,
    "A studio owner describes a pattern in their weekly classes that they want Open Seats (discounted last-minute seats " +
      "for Bilt members) to handle differently. Pick the classes they mean from the list, by key, and set up a rule set for them.\n" +
      "Rules: floorUsd = lowest a seat can go, in dollars. releaseWindowHours = how long before class seats go on sale (2-168). " +
      "maxSeats = most seats per class at the Open Seats price (1-20). releaseBelowPct = only release seats while the class is " +
      "less full than this percent (30-100).\n" +
      "lean: \"quiet\" if the owner says these classes struggle to fill, \"busy\" if they say they sell out, else \"neither\".\n" +
      "Set a rule only if the owner asked for it or the pattern clearly calls for it (\"needs more time to sell\" → a longer " +
      "window; \"don't undercut regulars\" → fewer seats or a higher floor). Leave the rest null; they'll be worked out from the " +
      "classes' fill. Use only numbers the owner gave or that follow directly from what they said.\n" +
      "name: 2-3 words, sentence case, naming the classes (\"Sunday evenings\"). observation: one line under 10 words with the " +
      "classes' real fill (\"Usually 40% full, and slower in winter.\"); the card already shows which classes and the rules, so don't list them. why: one sentence on why the rules fit. Speak to the owner as \"your\".\n" +
      "If you can't tell which classes they mean, set clear=false and ask one short question; otherwise question is \"\".",
    `Standard rules now: ${JSON.stringify(standard)}\n\nClasses (key | when and title | usual fill | on Open Seats):\n` +
      classes.map((c) => `${c.key} | ${c.label} | ${c.avgFillPct == null ? "new" : `${c.avgFillPct}%`} | ${c.onOpenSeats ? "yes" : "no"}`).join("\n") +
      `\n\nOwner: ${text}`,
  );
  if (!out) return null;
  if (!out.clear) return { question: out.question || "Which classes do you mean?" };
  return {
    by: "claude", name: out.name, keys: out.classKeys, observation: out.observation, why: out.why,
    ...(out.floorUsd != null ? { floorUsd: out.floorUsd } : {}),
    ...(out.releaseWindowHours != null ? { releaseWindowHours: out.releaseWindowHours } : {}),
    ...(out.maxSeats != null ? { maxSeats: out.maxSeats } : {}),
    ...(out.releaseBelowPct != null ? { releaseBelowPct: out.releaseBelowPct } : {}),
    ...(out.lean !== "neither" ? { lean: out.lean } : {}),
  };
}

// ---------- Partner: a marketing automation the owner describes → a draft flow ----------

export type DraftTrigger = { key: string; label: string; source: string; description: string; params: { key: string; label: string; kind: string; options?: { value: string; label: string }[]; min?: number; max?: number; unit?: string; default: number | string }[] };
export type DraftedAutomation = {
  name: string; triggerKey: string; triggerParams: Record<string, number | string>;
  steps: ({ type: "wait"; hours: number } | { type: "send"; channel: "bilt" | "sms" | "email" | "instagram"; message: string; offerPoints: number | null; biltCashBonusPct: number | null } | { type: "branch"; if: "not_booked" | "not_opened"; else: "stop" })[];
};

/**
 * Turn "text people with expiring Bilt Cash when it rains on a Saturday" into a trigger + steps.
 * Null without a key or on failure; the caller validates the result and falls back to keyword matching.
 */
export async function draftAutomation(text: string, studio: { name: string; category: string; neighborhood: string }, triggers: DraftTrigger[]): Promise<DraftedAutomation | null> {
  const schema = z.object({
    name: z.string(),
    triggerKey: z.enum(triggers.map((t) => t.key) as [string, ...string[]]),
    params: z.array(z.object({ key: z.string(), value: z.union([z.number(), z.string()]) })),
    steps: z.array(z.object({
      type: z.enum(["wait", "send", "branch"]),
      hours: z.number().int().nullable(),
      channel: z.enum(["bilt", "sms", "email", "instagram"]).nullable(),
      message: z.string().nullable(),
      offerPoints: z.number().int().nullable(),
      biltCashBonusPct: z.number().nullable(),
      condition: z.enum(["not_booked", "not_opened"]).nullable(),
    })),
  });
  const out = await parse(
    schema,
    "You set up a marketing automation for an independent studio owner on Bilt's Neighborhood OS. Pick exactly one trigger " +
      "from the catalog (by key) and set its params using only the param keys and allowed values listed. Then write a short " +
      "linear flow: wait steps (hours 0-336), send steps (channel bilt | sms | email | instagram; message 1-320 characters, " +
      "friendly, no emoji; offerPoints only if the owner mentions points or an offer; biltCashBonusPct 0-0.25 only if they " +
      "mention a Bilt Cash bonus), and branch steps (condition not_booked or not_opened: later steps only run if it holds). " +
      "At least one send, at most 8 steps, a branch only between two sends. Messages may use {studio}, {class}, {when}, " +
      "{points}, {seats}. If the owner combines a condition and an audience (\"people with expiring Bilt Cash when it rains\"), " +
      "pick the condition as the trigger and set its audience param. name: 2-5 words, sentence case. Leave unused fields null.",
    `Studio: ${studio.name} (${studio.category}, ${studio.neighborhood}).\n\nTrigger catalog:\n${JSON.stringify(triggers.map((t) => ({ key: t.key, label: t.label, source: t.source, description: t.description, params: t.params })))}\n\nOwner: ${text}`,
  );
  if (!out) return null;
  return {
    name: out.name,
    triggerKey: out.triggerKey,
    triggerParams: Object.fromEntries(out.params.map((p) => [p.key, p.value])),
    steps: out.steps.map((s) => s.type === "wait" ? { type: "wait" as const, hours: s.hours ?? 0 }
      : s.type === "branch" ? { type: "branch" as const, if: s.condition ?? "not_booked", else: "stop" as const }
      : { type: "send" as const, channel: s.channel ?? "bilt", message: s.message ?? "", offerPoints: s.offerPoints, biltCashBonusPct: s.biltCashBonusPct }),
  };
}

// ---------- Partner: one guest's personal campaign ----------

export type CampaignFacts = Record<string, unknown> & { canEmail: boolean; isBiltMember: boolean };

/**
 * Up to three messages for one guest, written from everything the studio knows about them. Uses only the facts
 * given. Null without a key or on failure; the caller has a template fallback.
 */
export async function personalCampaign(facts: CampaignFacts) {
  const schema = z.object({
    headline: z.string(),
    steps: z.array(z.object({
      day: z.number().int(),
      channel: z.enum(["sms", "email", "bilt"]),
      title: z.string(),
      message: z.string(),
      offer: z.string().nullable(),
    })),
  });
  return parse(
    schema,
    "You write a personal campaign from an independent studio owner to one guest: two or three touches over about a " +
      "week. Make every message obviously written for this one person: name their class, their usual day, how long " +
      "it's been, the seat being held, the points they have. Sound like the owner texting, warm and short, never like " +
      "marketing. Texts under 220 characters; Bilt app messages under 120 characters; emails under 400. " +
      "Start with a plain text from the owner (no offer, or just the held seat). Escalate only after: a Bilt Points " +
      "offer in the Bilt app (only if isBiltMember, using offerPoints exactly), then an email with a friend pass (only " +
      "if canEmail). Never guilt them, never mention that you track their spending elsewhere, never invent a fact or " +
      "number not given. Title is 2 to 4 words saying what the touch is. Headline is one line for the owner: the " +
      "situation in plain words with the key numbers (e.g. \"Maya came every 8 days and has been gone 26\"). No emoji.",
    JSON.stringify(facts, null, 2),
  );
}
