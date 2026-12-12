import { Predicate } from "effect"

/**
 * Turns raw Bilt MCP tool results into profile fields without a model: a deep
 * search of the JSON for keys that mean points, tier, Bilt Cash, name and home,
 * with a few patterns for results that are prose. Used when Claude is not
 * configured or fails. The key lists are guesses until someone signs in:
 * `scripts/bilt-inspect.ts` prints what the real tools return.
 */

/** The parts of a `BiltProfile` that come from Bilt. */
export interface ProfileFields {
  readonly displayName: string | null
  readonly pointsBalance: number | null
  readonly statusTier: string | null
  readonly biltCashCents: number | null
  readonly homeNeighborhood: string | null
  readonly homeCity: string | null
}

export const emptyProfileFields: ProfileFields = {
  displayName: null,
  pointsBalance: null,
  statusTier: null,
  biltCashCents: null,
  homeNeighborhood: null,
  homeCity: null
}

/** One tool's answer, as `BiltMember.callTool` returns it. */
export interface ProfileSource {
  readonly tool: string
  readonly text: string
  readonly data: unknown
}

// ---- flattening ---------------------------------------------------------------

interface Leaf {
  /** Normalised keys from the root of the result down to this value (array indexes left out). */
  readonly path: ReadonlyArray<string>
  readonly key: string
  /** The keys above `key`, joined: where in the result this value lives. */
  readonly inside: string
  /** The tool's name, normalised: context when the result itself is terse (`{ "balance": 5 }`). */
  readonly tool: string
  readonly value: string | number | boolean
  readonly depth: number
  readonly order: number
}

const normaliseKey = (key: string): string => key.toLowerCase().replace(/[^a-z0-9]/g, "")

const maxDepth = 8
const maxLeaves = 5000

const flatten = (sources: ReadonlyArray<ProfileSource>): { leaves: Array<Leaf>; objects: Array<ObjectNode> } => {
  const leaves: Array<Leaf> = []
  const objects: Array<ObjectNode> = []
  let order = 0
  const walk = (value: unknown, path: ReadonlyArray<string>, tool: string): void => {
    if (leaves.length >= maxLeaves || path.length > maxDepth) return
    if (Array.isArray(value)) {
      for (const item of value) walk(item, path, tool)
      return
    }
    if (Predicate.isObject(value)) {
      const fields = new Map<string, unknown>()
      for (const [key, child] of Object.entries(value)) {
        const normalised = normaliseKey(key)
        if (normalised.length === 0) continue
        fields.set(normalised, child)
        walk(child, [...path, normalised], tool)
      }
      objects.push({ inside: path.join("/"), tool, fields, depth: path.length, order: order++ })
      return
    }
    if (Predicate.isString(value) || Predicate.isNumber(value) || Predicate.isBoolean(value)) {
      const key = path[path.length - 1]
      if (key === undefined) return
      leaves.push({
        path,
        key,
        inside: path.slice(0, -1).join("/"),
        tool,
        value,
        depth: path.length,
        order: order++
      })
    }
  }
  for (const source of sources) walk(source.data, [], normaliseKey(source.tool))
  return { leaves, objects }
}

interface ObjectNode {
  readonly inside: string
  readonly tool: string
  readonly fields: ReadonlyMap<string, unknown>
  readonly depth: number
  readonly order: number
}

interface Candidate<A> {
  readonly value: A
  readonly score: number
  readonly depth: number
  readonly order: number
}

/** Highest score wins; ties go to the value nearest the top of the result, then the first seen. */
const best = <A>(candidates: ReadonlyArray<Candidate<A>>): A | null => {
  let winner: Candidate<A> | undefined
  for (const candidate of candidates) {
    if (
      winner === undefined ||
      candidate.score > winner.score ||
      (candidate.score === winner.score &&
        (candidate.depth < winner.depth || (candidate.depth === winner.depth && candidate.order < winner.order)))
    ) {
      winner = candidate
    }
  }
  return winner === undefined ? null : winner.value
}

// ---- value parsing ------------------------------------------------------------

/** `12345`, `"12,345"`, `"$12.50"` → a non-negative number. */
const toAmount = (value: string | number | boolean): number | null => {
  if (Predicate.isNumber(value)) return Number.isFinite(value) && value >= 0 ? value : null
  if (!Predicate.isString(value)) return null
  const match = /^\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*$/.exec(value)
  if (match === null || match[1] === undefined) return null
  const parsed = Number(match[1].replace(/,/g, ""))
  return Number.isFinite(parsed) ? parsed : null
}

const toText = (value: string | number | boolean, maxLength: number): string | null => {
  if (!Predicate.isString(value)) return null
  const text = value.trim()
  return text.length > 0 && text.length <= maxLength && /\p{L}/u.test(text) ? text : null
}

// ---- points -------------------------------------------------------------------

const pointsKeys = new Set([
  "pointsbalance",
  "pointbalance",
  "availablepoints",
  "pointsavailable",
  "currentpoints",
  "totalpoints",
  "pointstotal",
  "biltpoints",
  "rewardspoints",
  "rewardpoints",
  "currentpointsbalance",
  "availablepointsbalance",
  "biltpointsbalance"
])
const balanceKeys = new Set([
  "balance",
  "available",
  "availablebalance",
  "currentbalance",
  "total",
  "amount",
  "value",
  "current"
])
/** Numbers near points that are not the balance. */
const notTheBalance =
  /cash|dollar|cents|price|cost|fee|payment|spend|multiplier|rate|percent|expir|pending|lifetime|earn|history|transaction|bonus|transfer|tonext|needed|required|remaining|threshold|goal|progress|next|redeem|credit|limit|(?<!cur)rent/

const pointsCandidates = (leaves: ReadonlyArray<Leaf>): Array<Candidate<number>> => {
  const out: Array<Candidate<number>> = []
  for (const leaf of leaves) {
    const amount = toAmount(leaf.value)
    if (amount === null) continue
    if (notTheBalance.test(leaf.key) || notTheBalance.test(leaf.inside)) continue
    let score = 0
    if (pointsKeys.has(leaf.key)) score = 10
    else if (leaf.key.includes("points") && leaf.key.includes("balance")) score = 9
    else if (leaf.key === "points") score = 8
    else if (balanceKeys.has(leaf.key) && leaf.inside.includes("point")) score = 7
    else if (balanceKeys.has(leaf.key) && leaf.tool.includes("point") && !leaf.inside.includes("tier")) score = 5
    if (score > 0) out.push({ value: Math.round(amount), score, depth: leaf.depth, order: leaf.order })
  }
  return out
}

// ---- status tier --------------------------------------------------------------

const tierNames = /^(blue|silver|gold|platinum)$/i
const tierKeys = new Set([
  "statustier",
  "tier",
  "tiername",
  "currenttier",
  "currenttiername",
  "elitetier",
  "membertier",
  "membershiptier",
  "tierlevel",
  "statuslevel",
  "elitestatus",
  "memberstatus",
  "biltstatus",
  "currentstatus",
  "rewardstier",
  "statusname"
])
const labelKeys = new Set(["name", "label", "displayname", "title", "level", "value", "code"])
/** Statuses and tiers of other things: the next tier, a card, a lease, another loyalty programme. */
const notTheTier =
  /next|previous|upcoming|target|goal|card|payment|autopay|lease|order|reservation|booking|transfer|partner|program|match|airline|hotel|linked/

const titleCase = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()

const tierCandidates = (leaves: ReadonlyArray<Leaf>): Array<Candidate<string>> => {
  const out: Array<Candidate<string>> = []
  for (const leaf of leaves) {
    const text = toText(leaf.value, 40)
    if (text === null) continue
    if (notTheTier.test(leaf.key) || notTheTier.test(leaf.inside)) continue
    const known = tierNames.test(text)
    const parent = leaf.path[leaf.path.length - 2] ?? ""
    let score = 0
    if (tierKeys.has(leaf.key)) score = known ? 10 : 7
    else if (labelKeys.has(leaf.key) && /tier|status|elite/.test(parent)) score = known ? 9 : 6
    // A bare "status" is usually ACTIVE or PENDING; only believe it when it names a tier.
    else if ((leaf.key === "status" || leaf.key === "level") && known) score = 8
    if (score > 0) out.push({ value: known ? titleCase(text) : text, score, depth: leaf.depth, order: leaf.order })
  }
  return out
}

// ---- Bilt Cash ----------------------------------------------------------------

const cashKeys = new Set([
  "biltcash",
  "biltcashbalance",
  "cashbalance",
  "availablebiltcash",
  "biltcashavailable",
  "cash",
  "availablecash",
  "biltcashamount"
])
const notTheCash =
  /cashback|cashadvance|earn|expir|pending|history|transaction|lifetime|redeem|spent|used|limit|percent|rate|multiplier|point|(?<!cur)rent|card|payment/

const cashCandidates = (leaves: ReadonlyArray<Leaf>): Array<Candidate<number>> => {
  const out: Array<Candidate<number>> = []
  for (const leaf of leaves) {
    const amount = toAmount(leaf.value)
    if (amount === null) continue
    if (notTheCash.test(leaf.key) || notTheCash.test(leaf.inside)) continue
    const aboutCash = leaf.key.includes("cash") || leaf.inside.includes("cash")
    const toolAboutCash = leaf.tool.includes("cash")
    if (!aboutCash && !toolAboutCash) continue
    const inCents = leaf.key.endsWith("cents") || leaf.key.endsWith("minor") || leaf.key === "minorunits"
    const cents = Math.round(inCents ? amount : amount * 100)
    let score = 0
    if (inCents && aboutCash) score = 10
    else if (cashKeys.has(leaf.key)) score = 9
    else if (balanceKeys.has(leaf.key) && aboutCash) score = 8
    else if (inCents && toolAboutCash) score = 6
    else if (balanceKeys.has(leaf.key) && toolAboutCash) score = 5
    if (score > 0) out.push({ value: cents, score, depth: leaf.depth, order: leaf.order })
  }
  return out
}

// ---- name ---------------------------------------------------------------------

/** Names of other things. */
const notTheMember =
  /tier|status|restaurant|property|building|merchant|program|partner|card|unit|lease|studio|class|offer|hotel|airline|landlord|management|company|neighbo|city|community|loyalty|benefit|venue|bank|reservation|booking|trip|category|plan|product/
const aboutTheMember = /member|profile|user|customer|person|owner|account|holder|resident/

const firstString = (fields: ReadonlyMap<string, unknown>, keys: ReadonlyArray<string>): string | null => {
  for (const key of keys) {
    const value = fields.get(key)
    if (Predicate.isString(value)) {
      const text = toText(value, 60)
      if (text !== null) return text
    }
  }
  return null
}

const nameCandidates = (
  leaves: ReadonlyArray<Leaf>,
  objects: ReadonlyArray<ObjectNode>
): Array<Candidate<string>> => {
  const out: Array<Candidate<string>> = []
  for (const node of objects) {
    if (notTheMember.test(node.inside)) continue
    const first = firstString(node.fields, ["firstname", "givenname", "preferredfirstname"])
    const last = firstString(node.fields, ["lastname", "familyname", "surname"])
    if (first !== null && last !== null) {
      out.push({ value: `${first} ${last}`, score: 10, depth: node.depth, order: node.order })
    } else if (first !== null) {
      out.push({ value: first, score: 5, depth: node.depth, order: node.order })
    }
  }
  for (const leaf of leaves) {
    const text = toText(leaf.value, 80)
    if (text === null || tierNames.test(text) || notTheMember.test(leaf.inside)) continue
    let score = 0
    if (["displayname", "fullname", "membername", "preferredname", "legalname"].includes(leaf.key)) score = 9
    else if (leaf.key === "name") {
      const parent = leaf.path[leaf.path.length - 2] ?? ""
      if (aboutTheMember.test(parent)) score = 7
      else if (leaf.depth <= 2 && /profile|whoami/.test(leaf.tool)) score = 6
    }
    if (score > 0) out.push({ value: text, score, depth: leaf.depth, order: leaf.order })
  }
  return out
}

// ---- home ---------------------------------------------------------------------

/** Places that are not where the member lives. */
const notHome =
  /restaurant|merchant|studio|hotel|airport|flight|trip|venue|class|offer|partner|dining|fitness|travel|billing|mailing|shipping|landlord|management|office|origin|destination|previous|former|past/
const aboutHome = /home|address|residence|unit|lease|property|building|rent|housing|apartment/

const neighborhoodKeys = new Set(["neighborhood", "neighbourhood", "neighborhoodname", "neighbourhoodname"])
const cityKeys = new Set(["city", "cityname", "locality", "town", "addresscity", "homecity"])
const addressKeys = /address|formatted|street|location/

/** `…, Brooklyn, NY 11201` → `Brooklyn`. */
const cityFromAddress = (address: string): string | null => {
  const match = /,\s*([A-Za-z][A-Za-z .'-]{1,40}?)\s*,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/.exec(address)
  return match?.[1]?.trim() ?? null
}

const placeCandidates = (
  leaves: ReadonlyArray<Leaf>,
  keys: ReadonlySet<string>,
  fromAddress: boolean
): Array<Candidate<string>> => {
  const out: Array<Candidate<string>> = []
  for (const leaf of leaves) {
    if (notHome.test(leaf.inside) || notHome.test(leaf.key)) continue
    const homeBonus = aboutHome.test(leaf.inside) || aboutHome.test(leaf.tool) ? 2 : 0
    if (keys.has(leaf.key)) {
      const text = toText(leaf.value, 60)
      if (text !== null) out.push({ value: text, score: 8 + homeBonus, depth: leaf.depth, order: leaf.order })
    } else if (fromAddress && addressKeys.test(leaf.key) && Predicate.isString(leaf.value)) {
      const city = cityFromAddress(leaf.value)
      if (city !== null) out.push({ value: city, score: 4 + homeBonus, depth: leaf.depth, order: leaf.order })
    }
  }
  return out
}

// ---- prose --------------------------------------------------------------------

const firstGroup = (text: string, patterns: ReadonlyArray<RegExp>): string | null => {
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (match?.[1] !== undefined) return match[1]
  }
  return null
}

const fromProse = (text: string): ProfileFields => {
  const points = firstGroup(text, [
    /points?\s+balance\D{0,20}(\d[\d,]*)/i,
    /(?:you have|balance of|available)\D{0,30}?(\d[\d,]*)\s*(?:bilt\s+)?points\b/i,
    /\b(\d[\d,]{2,})\s+bilt\s+points\b/i
  ])
  const tier = firstGroup(text, [
    /\b(blue|silver|gold|platinum)\b\s+(?:status|tier|member)\b/i,
    /\b(?:status|tier)\b[^.\n]{0,24}?\b(blue|silver|gold|platinum)\b/i
  ])
  const cash = firstGroup(text, [/bilt cash[^$\d\n]{0,30}\$?\s*(\d[\d,]*(?:\.\d{1,2})?)/i])
  const pointsValue = points === null ? null : Number(points.replace(/,/g, ""))
  const cashValue = cash === null ? null : Number(cash.replace(/,/g, ""))
  return {
    ...emptyProfileFields,
    pointsBalance: pointsValue !== null && Number.isFinite(pointsValue) ? Math.round(pointsValue) : null,
    statusTier: tier === null ? null : titleCase(tier),
    biltCashCents: cashValue !== null && Number.isFinite(cashValue) ? Math.round(cashValue * 100) : null
  }
}

// ---- entry point --------------------------------------------------------------

/** The deterministic read: structured data first, then prose for whatever is still missing. */
export const extractProfileFields = (sources: ReadonlyArray<ProfileSource>): ProfileFields => {
  const { leaves, objects } = flatten(sources)
  const structured: ProfileFields = {
    displayName: best(nameCandidates(leaves, objects)),
    pointsBalance: best(pointsCandidates(leaves)),
    statusTier: best(tierCandidates(leaves)),
    biltCashCents: best(cashCandidates(leaves)),
    homeNeighborhood: best(placeCandidates(leaves, neighborhoodKeys, false)),
    homeCity: best(placeCandidates(leaves, cityKeys, true))
  }
  const prose = fromProse(sources.filter((source) => source.data === null).map((source) => source.text).join("\n"))
  return {
    displayName: structured.displayName,
    pointsBalance: structured.pointsBalance ?? prose.pointsBalance,
    statusTier: structured.statusTier ?? prose.statusTier,
    biltCashCents: structured.biltCashCents ?? prose.biltCashCents,
    homeNeighborhood: structured.homeNeighborhood,
    homeCity: structured.homeCity
  }
}
