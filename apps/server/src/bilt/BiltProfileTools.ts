/**
 * Which Bilt MCP tools `BiltMember.profile()` may call.
 *
 * Bilt publishes the names of the six tools that change the account and
 * nothing else, so the read tools are discovered from `tools/list` by what
 * their names and descriptions say. Everything here is pure, so the choice can
 * be tested and printed (`scripts/bilt-inspect.ts`) without a login.
 */

/** A listed tool, with what selection needs beyond the public `BiltTool`. */
export interface ListedTool {
  readonly name: string
  readonly description: string | null
  readonly mutates: boolean
  /** Names of the arguments the tool's input schema requires. */
  readonly requiredArguments: ReadonlyArray<string>
}

/** The tools Bilt documents as changing the account. */
export const knownMutatingTools: ReadonlySet<string> = new Set([
  "make_reservation",
  "cancel_dining_reservation",
  "book_fitness_class",
  "cancel_fitness_classes_booking",
  "freeze_bilt_card",
  "unfreeze_bilt_card"
])

/** `getPointsBalance`, `get-points-balance` and `get_points_balance` all become `get_points_balance`. */
const normaliseName = (name: string): string =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

/**
 * A second line of defence for tools Bilt adds later without annotations: a
 * name with a word that changes something is never called by `profile()` and
 * never sent twice, whatever `mutates` says. Deliberately broad; a false hit
 * only means a tool is skipped.
 */
const mutatingVerb =
  /(^|_)(make|book|cancel|freeze|unfreeze|lock|unlock|create|update|delete|remove|add|set|edit|change|modify|submit|pay|transfer|redeem|enroll|unenroll|activate|deactivate|send|schedule|reschedule|reserve|purchase|buy|order|apply|accept|decline|confirm|link|unlink|register|upload|start|stop|close|open|reset|revoke|approve|dispute|report|replace|request)(_|$)/

/** A name that reads like a lookup: safe to send again if the connection drops mid-call. */
const readVerb = /^(get|list|search|find|check|lookup|look_up|browse|view|show|read|fetch|describe|query)(_|$)/

export const looksMutating = (name: string): boolean =>
  knownMutatingTools.has(name) || mutatingVerb.test(normaliseName(name))

export const looksReadOnly = (name: string): boolean => !looksMutating(name) && readVerb.test(normaliseName(name))

export type ProfileTopic = "profile" | "points" | "cash" | "home"

interface TopicRule {
  readonly topic: ProfileTopic
  /** Names that are plainly about the topic. */
  readonly strong: ReadonlyArray<RegExp>
  /** Names that may well cover it. */
  readonly weak: ReadonlyArray<RegExp>
  /** Matched against the lower-cased description. */
  readonly description: ReadonlyArray<RegExp>
  /** Rent tools are about the home, and beside the point for everything else. */
  readonly rentIsOnTopic: boolean
}

const topics: ReadonlyArray<TopicRule> = [
  {
    topic: "profile",
    strong: [
      /(^|_)profile(_|$)/,
      /(^|_)(member|user|account|customer)_(info|details|summary|overview)(_|$)/,
      /(^|_)who_?am_?i(_|$)/,
      /^(get_)?(me|member|user|account)$/
    ],
    weak: [/(^|_)(member|account)(_|$)/],
    description: [/\b(member|account|user)('s)? (profile|details|summary|overview)\b/, /\bprofile\b/],
    rentIsOnTopic: false
  },
  {
    topic: "points",
    strong: [
      /(^|_)points?(_|$)/,
      /(^|_)(status_tier|tier|tiers|elite_status|member_status|membership_status|rewards_status|loyalty_status)(_|$)/,
      /(^|_)(rewards?|loyalty)_(summary|balance|overview)(_|$)/,
      /^(get_)?(my_)?status$/
    ],
    weak: [/(^|_)(rewards?|loyalty|balances)(_|$)/],
    description: [/\bpoints? balance\b/, /\bstatus tier\b/, /\b(current|elite) (tier|status)\b/],
    rentIsOnTopic: false
  },
  {
    topic: "cash",
    strong: [/(^|_)bilt_cash(_|$)/, /(^|_)cash(_balance)?(_|$)/],
    weak: [/(^|_)(wallet|balances)(_|$)/],
    description: [/\bbilt cash\b/],
    rentIsOnTopic: false
  },
  {
    topic: "home",
    strong: [
      /(^|_)(lease|leases|unit|units|home|homes|residence|residences|property|properties|address|addresses)(_|$)/,
      /(^|_)housing_(summary|details|info|overview)(_|$)/
    ],
    weak: [/(^|_)(rent|rental|housing)_(summary|details|info|overview)(_|$)/, /(^|_)housing(_|$)/],
    description: [/\b(lease|leases|units?|home address|residence)\b/],
    rentIsOnTopic: true
  }
]

/**
 * Names about something else, or about history rather than the current state.
 * A hit outweighs a topic hit: `get_points_earning_history` is not where the
 * balance is.
 */
const offTopic =
  /(^|_)(history|histories|transactions?|statements?|activity|activities|earning|earnings|earned|search|availability|offers?|perks?|benefits?|bonus|bonuses|partners?|referrals?|matches|match|linked|dining|restaurants?|reservations?|fitness|classes|class|studios?|bookings?|travel|trips?|flights?|hotels?|lounges?|airlines?|airports?|receipts?|refunds?|delivery|tracking|invoices?|mortgage|loans?|autopay|payments?|scheduled|spend|spending|credits?|expiring|expiration|sign_up|signup|cards?)(_|$)/

const rentTopic = /(^|_)(rent|rental)(_|$)/

export interface ScoredTool {
  readonly tool: ListedTool
  readonly topic: ProfileTopic
  readonly score: number
}

/** How well a tool fits one topic; 0 or less means "do not call it for this". */
const scoreFor = (tool: ListedTool, rule: TopicRule): number => {
  const name = normaliseName(tool.name)
  const description = (tool.description ?? "").toLowerCase()
  let score = 0
  if (rule.strong.some((pattern) => pattern.test(name))) score += 4
  else if (rule.weak.some((pattern) => pattern.test(name))) score += 2
  if (rule.description.some((pattern) => pattern.test(description))) score += 1
  if (score === 0) return 0
  if (offTopic.test(name)) score -= 5
  if (!rule.rentIsOnTopic && rentTopic.test(name)) score -= 5
  // Short, plain names ("get_points", "get_profile") are the summary tools.
  if (name.split("_").length <= 3) score += 1
  return score
}

/** Every eligible tool with its best topic, best first. Exposed for `bilt-inspect`. */
export const scoreProfileTools = (tools: ReadonlyArray<ListedTool>): ReadonlyArray<ScoredTool> => {
  const scored: Array<ScoredTool> = []
  for (const tool of tools) {
    if (tool.mutates || looksMutating(tool.name)) continue
    // A tool that needs arguments cannot be called blind.
    if (tool.requiredArguments.length > 0) continue
    let best: ScoredTool | undefined
    for (const rule of topics) {
      const score = scoreFor(tool, rule)
      if (score > 0 && (best === undefined || score > best.score)) best = { tool, topic: rule.topic, score }
    }
    if (best !== undefined) scored.push(best)
  }
  return scored.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
}

/** At most this many tools are called for one profile read. */
export const maxProfileTools = 6
const maxPerTopic = 2

/**
 * The read-only tools to call for a profile: the best one per topic (profile,
 * points and tier, Bilt Cash, home), then runners-up, at most six in total and
 * two per topic. Never a tool that mutates.
 */
export const selectProfileTools = (tools: ReadonlyArray<ListedTool>): ReadonlyArray<ScoredTool> => {
  const scored = scoreProfileTools(tools)
  const perTopic = new Map<ProfileTopic, number>()
  const chosen: Array<ScoredTool> = []
  const take = (candidate: ScoredTool) => {
    chosen.push(candidate)
    perTopic.set(candidate.topic, (perTopic.get(candidate.topic) ?? 0) + 1)
  }
  for (const rule of topics) {
    const best = scored.find((candidate) => candidate.topic === rule.topic)
    if (best !== undefined) take(best)
  }
  for (const candidate of scored) {
    if (chosen.length >= maxProfileTools) break
    if (chosen.includes(candidate)) continue
    if ((perTopic.get(candidate.topic) ?? 0) >= maxPerTopic) continue
    take(candidate)
  }
  return chosen.slice(0, maxProfileTools)
}
