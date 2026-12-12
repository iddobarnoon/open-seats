export interface ListedTool {
  readonly name: string
  readonly description: string | null
  readonly mutates: boolean
  readonly requiredArguments: ReadonlyArray<string>
}

export const knownMutatingTools: ReadonlySet<string> = new Set([
  "make_reservation",
  "cancel_dining_reservation",
  "book_fitness_class",
  "cancel_fitness_classes_booking",
  "freeze_bilt_card",
  "unfreeze_bilt_card"
])

const normaliseName = (name: string): string =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

const mutatingVerb =
  /(^|_)(make|book|cancel|freeze|unfreeze|lock|unlock|create|update|delete|remove|add|set|edit|change|modify|submit|pay|transfer|redeem|enroll|unenroll|activate|deactivate|send|schedule|reschedule|reserve|purchase|buy|order|apply|accept|decline|confirm|link|unlink|register|upload|start|stop|close|open|reset|revoke|approve|dispute|report|replace|request)(_|$)/

const readVerb = /^(get|list|search|find|check|lookup|look_up|browse|view|show|read|fetch|describe|query)(_|$)/

export const looksMutating = (name: string): boolean =>
  knownMutatingTools.has(name) || mutatingVerb.test(normaliseName(name))

export const looksReadOnly = (name: string): boolean => !looksMutating(name) && readVerb.test(normaliseName(name))

export type ProfileTopic = "profile" | "points" | "cash" | "home"

interface TopicRule {
  readonly topic: ProfileTopic
  readonly strong: ReadonlyArray<RegExp>
  readonly weak: ReadonlyArray<RegExp>
  readonly description: ReadonlyArray<RegExp>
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

const offTopic =
  /(^|_)(history|histories|transactions?|statements?|activity|activities|earning|earnings|earned|search|availability|offers?|perks?|benefits?|bonus|bonuses|partners?|referrals?|matches|match|linked|dining|restaurants?|reservations?|fitness|classes|class|studios?|bookings?|travel|trips?|flights?|hotels?|lounges?|airlines?|airports?|receipts?|refunds?|delivery|tracking|invoices?|mortgage|loans?|autopay|payments?|scheduled|spend|spending|credits?|expiring|expiration|sign_up|signup|cards?)(_|$)/

const rentTopic = /(^|_)(rent|rental)(_|$)/

export interface ScoredTool {
  readonly tool: ListedTool
  readonly topic: ProfileTopic
  readonly score: number
}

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
  if (name.split("_").length <= 3) score += 1
  return score
}

export const scoreProfileTools = (tools: ReadonlyArray<ListedTool>): ReadonlyArray<ScoredTool> => {
  const scored: Array<ScoredTool> = []
  for (const tool of tools) {
    if (tool.mutates || looksMutating(tool.name)) continue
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

export const maxProfileTools = 6
const maxPerTopic = 2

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
