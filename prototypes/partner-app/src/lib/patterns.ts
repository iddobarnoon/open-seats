// Rule sets that start from what's happening in the studio's week, not a blank form.
//
// Two ways in:
//   - findPatterns: looks at how full each weekly class usually finishes and finds groups
//     (weekday mornings, weeknights, quiet classes...) that sell differently from the rest.
//   - describePattern: the owner says what they see ("Sunday evenings never fill") and
//     Claude, or a keyword fallback without a key, turns it into the same kind of proposal.
// Both return a SetProposal. Nothing changes until the owner applies one, and then it's
// only a draft until they save.
import { interpretPattern } from "./claude";
import { LIMITS, STANDARD, pickSet, validateRules, type Plan, type Rules, type SetRules, type WeeklySlot } from "./pricing";
import { DAY_NAMES, POINT_VALUE_USD, hourLabel } from "./time";

export type SetProposal = {
  id: string;
  name: string;
  /** What we saw, one short line. The card draws the classes and rules, so this doesn't list them. */
  observation: string;
  /** Why these rules fit it. */
  why: string;
  keys: string[];
  rules: SetRules;
  /** Classes in `keys` not on Open Seats yet; applying puts them on. */
  adds: number;
  by: "pattern" | "claude" | "rules";
};

const avg = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;
const round100 = (n: number) => Math.round(n / 100) * 100;
const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, n));
export const slotLabel = (s: WeeklySlot) => `${DAY_NAMES[s.dow].slice(0, 3)} ${hourLabel(s.hour)} ${s.title}`;

/** Rules for a group of classes that usually finish `fill`% full, starting from the Standard set. */
export function rulesForFill(base: SetRules, fill: number): SetRules {
  const quiet = fill < 40, busy = fill >= 60;
  return {
    ...base,
    releaseWindowHours: quiet ? 48 : busy ? 12 : 24,
    releaseBelowPct: clamp(Math.round((fill + 25) / 5) * 5, [50, 90]) / 100,
    maxSeats: clamp(base.maxSeats + (quiet ? 2 : busy ? -2 : 0), LIMITS.maxSeats),
    floorPoints: clamp(round100(base.floorPoints * (quiet ? 0.9 : busy ? 1.1 : 1)), LIMITS.floorPoints),
  };
}

function whyFor(fill: number) {
  if (fill < 40) return "They need time and a little more room to sell: seats open two days ahead, a couple more of them, and the floor comes down 10%.";
  if (fill >= 60) return "They mostly fill on their own: seats open late, only a few, and the floor goes up 10% so you don't discount people who'd pay full price.";
  return "They sell about like the rest of your week, so the rules stay close to Standard.";
}

type Group = { name: string; noun: string; test: (s: WeeklySlot) => boolean };
const weekday = (s: WeeklySlot) => s.dow >= 1 && s.dow <= 5;
const GROUPS: Group[] = [
  { name: "Weekday mornings", noun: "weekday morning classes", test: (s) => weekday(s) && s.hour < 12 },
  { name: "Weekday afternoons", noun: "weekday afternoon classes", test: (s) => weekday(s) && s.hour >= 12 && s.hour < 17 },
  { name: "Weeknights", noun: "weeknight classes", test: (s) => weekday(s) && s.hour >= 17 },
  { name: "Weekend mornings", noun: "weekend morning classes", test: (s) => !weekday(s) && s.hour < 12 },
  { name: "Weekend afternoons", noun: "weekend afternoon and evening classes", test: (s) => !weekday(s) && s.hour >= 12 },
  { name: "Quiet classes", noun: "quietest classes", test: (s) => s.avgFillPct != null && s.avgFillPct < 40 },
  { name: "Busy classes", noun: "busiest classes", test: (s) => s.avgFillPct != null && s.avgFillPct >= 65 },
];

/**
 * Groups of classes that finish noticeably fuller or emptier than the rest of the week,
 * best first, at most three, not overlapping much, and not ones the owner already set up.
 */
export function findPatterns(week: WeeklySlot[], plan: Plan): SetProposal[] {
  const known = week.filter((s) => s.avgFillPct != null);
  if (known.length < 4) return [];
  const offered = new Set(plan.slots);
  const inCustom = (k: string) => (plan.assign[k]?.set ?? STANDARD) !== STANDARD;
  const base = pickSet(plan.rules);

  const found: { p: SetProposal; score: number }[] = [];
  for (const g of GROUPS) {
    const members = known.filter(g.test);
    const rest = known.filter((s) => !g.test(s));
    if (members.length < 2 || rest.length < 2) continue;
    const fill = avg(members.map((s) => s.avgFillPct!));
    const diff = fill - avg(rest.map((s) => s.avgFillPct!));
    if (Math.abs(diff) < 12) continue;
    // Busy classes only need rules if they're on Open Seats; there's nothing to fill otherwise.
    const busy = fill >= 60;
    const keys = members.map((s) => s.key).filter((k) => !busy || offered.has(k));
    if (!keys.length) continue;
    // Already handled: most of these classes are in a rule set of their own.
    if (keys.filter(inCustom).length * 2 >= keys.length) continue;
    const f = Math.round(fill);
    found.push({
      score: Math.abs(diff) * Math.sqrt(members.length),
      p: {
        id: `pattern_${g.name.toLowerCase().replace(/\W+/g, "_")}`, name: g.name, by: "pattern",
        observation: `Usually ${f}% full. The rest of your week fills to ${Math.round(fill - diff)}%.`,
        why: whyFor(fill), keys, rules: rulesForFill(base, fill), adds: keys.filter((k) => !offered.has(k)).length,
      },
    });
  }
  // Best first; skip a group that mostly repeats one already picked.
  const out: SetProposal[] = [];
  for (const { p } of found.sort((a, b) => b.score - a.score)) {
    if (out.some((o) => p.keys.filter((k) => o.keys.includes(k)).length * 2 > Math.min(p.keys.length, o.keys.length))) continue;
    out.push(p);
    if (out.length === 3) break;
  }
  return out;
}

// ---- Plain language -----------------------------------------------------------------------

export class DescribeError extends Error {}

/** Turn "my Sunday evening classes never fill" into a proposed rule set, or a question back. */
export async function describePattern(text: string, week: WeeklySlot[], plan: Plan): Promise<{ proposal: SetProposal } | { question: string }> {
  const ask = text.trim().slice(0, 500);
  if (ask.length < 4) throw new DescribeError("Describe the classes and what you see");
  const base = pickSet(plan.rules);
  const offered = new Set(plan.slots);

  const ai = await interpretPattern(ask, week.map((s) => ({
    key: s.key, label: slotLabel(s), avgFillPct: s.avgFillPct, onOpenSeats: offered.has(s.key),
  })), {
    floorUsd: Math.round(base.floorPoints * POINT_VALUE_USD), releaseWindowHours: base.releaseWindowHours,
    maxSeats: base.maxSeats, releaseBelowPct: Math.round(base.releaseBelowPct * 100),
  });
  if (ai && "question" in ai) return ai;
  const parsed = ai ?? fallbackParse(ask, week);
  if ("question" in parsed) return parsed;

  const known = new Set(week.map((s) => s.key));
  const keys = [...new Set(parsed.keys)].filter((k) => known.has(k));
  if (!keys.length) return { question: "Which classes do you mean? Try a day or time, like \"Tuesday and Thursday mornings\"." };
  const members = week.filter((s) => keys.includes(s.key));
  const fills = members.map((s) => s.avgFillPct).filter((n): n is number => n != null);
  const history = fills.length ? avg(fills) : 50;
  // The owner's words win over history: "never fill" means treat them as quiet.
  const fill = parsed.lean === "quiet" ? Math.min(history, 35) : parsed.lean === "busy" ? Math.max(history, 65) : history;

  // Start from what their fill suggests, then take any values the owner named.
  const patch: Partial<Rules> = {};
  if (parsed.floorUsd != null) patch.floorPoints = clamp(round100(parsed.floorUsd / POINT_VALUE_USD), LIMITS.floorPoints);
  if (parsed.releaseWindowHours != null) patch.releaseWindowHours = clamp(Math.round(parsed.releaseWindowHours), LIMITS.releaseWindowHours);
  if (parsed.maxSeats != null) patch.maxSeats = clamp(Math.round(parsed.maxSeats), LIMITS.maxSeats);
  if (parsed.releaseBelowPct != null) patch.releaseBelowPct = clamp(parsed.releaseBelowPct / 100, LIMITS.releaseBelowPct);
  const rules = pickSet(validateRules(patch, { ...plan.rules, ...rulesForFill(base, fill) }));

  return {
    proposal: {
      id: `described_${Date.now().toString(36)}`, by: parsed.by, keys,
      name: parsed.name.trim().slice(0, 40) || "My pattern",
      observation: parsed.observation || (fills.length ? `Usually ${Math.round(history)}% full.` : "New classes, no history yet."),
      why: parsed.why || whyFor(fill),
      rules, adds: keys.filter((k) => !offered.has(k)).length,
    },
  };
}

type Parsed = {
  name: string; keys: string[]; observation: string; why: string; by: "claude" | "rules";
  floorUsd?: number; releaseWindowHours?: number; maxSeats?: number; releaseBelowPct?: number;
  /** The owner said these classes struggle or sell out, whatever their history shows. */
  lean?: "quiet" | "busy";
};

/** Without Claude: pick classes by day and time words, and read any numbers given. */
function fallbackParse(text: string, week: WeeklySlot[]): Parsed | { question: string } {
  const t = text.toLowerCase();
  const days = DAY_NAMES.map((d, i) => ({ i, hit: new RegExp(`\\b${d.toLowerCase().slice(0, 3)}(${d.toLowerCase().slice(3)}|s)?\\b`).test(t) })).filter((d) => d.hit).map((d) => d.i);
  const dayOk = (s: WeeklySlot) =>
    days.length ? days.includes(s.dow) : /weekend/.test(t) ? s.dow === 0 || s.dow === 6 : /weekday/.test(t) ? weekday(s) : true;
  const timeOk = (s: WeeklySlot) =>
    /morning/.test(t) ? s.hour < 12 : /afternoon|midday|lunch/.test(t) ? s.hour >= 12 && s.hour < 17 : /evening|night/.test(t) ? s.hour >= 17 : true;
  const fillOk = (s: WeeklySlot) =>
    /never fill|empty|quiet|slow|struggl|half/.test(t) && !days.length && !/morning|afternoon|evening|night|weekend|weekday/.test(t)
      ? (s.avgFillPct ?? 100) < 45
      : /sell out|always full|busy|packed/.test(t) && !days.length ? (s.avgFillPct ?? 0) >= 65 : true;
  const keys = week.filter((s) => dayOk(s) && timeOk(s) && fillOk(s)).map((s) => s.key);
  if (keys.length === week.length || !keys.length) {
    return { question: "Which classes do you mean? Name a day or time, like \"Sunday evenings\" or \"weekday mornings\"." };
  }
  const num = (re: RegExp) => { const m = t.match(re); return m ? Number(m[1]) : undefined; };
  const hours = num(/(\d+)\s*(?:h\b|hours?|hrs?)/) ?? (num(/(\d+)\s*days?/) != null ? num(/(\d+)\s*days?/)! * 24 : /two days|2 days/.test(t) ? 48 : undefined);
  const timeWord = /morning/.test(t) ? "mornings" : /afternoon/.test(t) ? "afternoons" : /evening|night/.test(t) ? "evenings" : "";
  const dayWord = days.length ? days.map((d) => DAY_NAMES[d]).join(" and ") : /weekend/.test(t) ? "Weekend" : /weekday/.test(t) ? "Weekday" : "";
  const name = `${dayWord} ${timeWord}`.trim() || (/quiet|empty|never fill|slow/.test(t) ? "Quiet classes" : /busy|full/.test(t) ? "Busy classes" : "My pattern");
  return {
    by: "rules", keys, name: name[0].toUpperCase() + name.slice(1), observation: "", why: "",
    ...(/never fill|empty|quiet|slow|struggl|half/.test(t) ? { lean: "quiet" as const } : /sell out|always full|busy|packed/.test(t) ? { lean: "busy" as const } : {}),
    floorUsd: num(/\$\s*(\d+)/), releaseWindowHours: hours, maxSeats: num(/(\d+)\s*seats?/), releaseBelowPct: num(/(\d+)\s*%/),
  };
}
