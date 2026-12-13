import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";

// Claude is used for language only: phrasing recommendations, writing the
// member plan message, and choosing among listings the code already filtered.
// Every call has a deterministic fallback, so the demo works without a key.

const MODEL = "claude-opus-5-5";

let client: Anthropic | null = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
  return client;
}

export function claudeEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

async function parse<T extends z.ZodType>(schema: T, system: string, user: string): Promise<z.infer<T> | null> {
  const c = getClient();
  if (!c) return null;
  try {
    const res = await c.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system,
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      messages: [{ role: "user", content: user }],
    });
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
    "You write recommendation cards for a busy independent studio owner. Each card is one or two short sentences, " +
      "plain and specific, like a text from a sharp operations friend. Use exactly the numbers given (times, " +
      "percentages, seats, points, dollars); never invent a number, member, or fact. End with the question the owner " +
      "answers (approve or not). No exclamation marks, no emoji.",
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
