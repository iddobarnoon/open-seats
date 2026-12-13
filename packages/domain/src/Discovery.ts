import { DateTime } from "effect"
import type { ConciergeReply } from "./Api.ts"
import type { Category, Listing } from "./Listing.ts"
import type { Member } from "./Member.ts"
import { formatDollars } from "./Pricing.ts"

const topics: Record<string, Category> = {
  "live music": "music", "supper clubs": "social", "author talks": "talk"
}

export function matchesInterests(listing: Pick<Listing, "title" | "category" | "tags" | "description">, interests: readonly string[]) {
  const text = [listing.title, ...listing.tags, listing.description].join(" ").toLowerCase()
  return interests.some((item) => {
    const term = item.trim().toLowerCase()
    return term && (listing.category === (topics[term] ?? term) || text.includes(term))
  })
}

export const DATE_NIGHT_PROMPT = "Date night ideas this week"

type Experience = Pick<Listing, "id" | "title" | "category" | "tags" | "description" | "neighborhood" |
  "status" | "seatsLeft" | "startsAt" | "openSeatPriceCents">

export function dateNightIdeas(
  upcoming: readonly Experience[],
  member: Pick<Member, "interests" | "preferences" | "homeNeighborhood">,
  now: DateTime.Utc,
  zone: DateTime.TimeZone
): ConciergeReply {
  const end = DateTime.endOf(DateTime.setZone(now, zone), "week", { weekStartsOn: 1 })
  const prefs = member.preferences
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  const candidates = upcoming.filter(l => {
    if (l.status !== "open" || l.seatsLeft === null || l.seatsLeft < 2) return false
    if (DateTime.isLessThanOrEqualTo(l.startsAt, now) || DateTime.isGreaterThan(l.startsAt, end)) return false
    const { hour, weekDay } = DateTime.toParts(DateTime.setZone(l.startsAt, zone))
    if (hour < 17) return false
    const slot = `${days[weekDay]}-${hour < 20 ? "Evening" : "Late"}`
    if (prefs?.availability.length && !prefs.availability.includes(slot)) return false
    if (prefs?.budgetDollars != null && l.openSeatPriceCents > prefs.budgetDollars * 100) return false
    return !matchesInterests(l, prefs?.less ?? [])
  })
  const score = (l: Experience) =>
    Number(matchesInterests(l, member.interests)) +
    Number(l.neighborhood === member.homeNeighborhood) +
    Number(/date[ -]night|couples/i.test([l.title, ...l.tags].join(" ")))
  candidates.sort((a, b) => score(b) - score(a) || DateTime.toEpochMillis(a.startsAt) - DateTime.toEpochMillis(b.startsAt))

  const picks: Experience[] = []
  for (const l of candidates) {
    if (picks.some(p => p.category === l.category || p.title === l.title)) continue
    picks.push(l)
    if (picks.length === 3) break
  }
  if (!picks.length) return {
    reply: "I couldn’t find an evening option with two seats that fits this week. Want to try next week?",
    actions: []
  }
  const lines = picks.map(l => {
    const cost = l.openSeatPriceCents === 0 ? "free" : formatDollars(2 * l.openSeatPriceCents)
    return `${l.title} in ${l.neighborhood} · ${cost} for two`
  })
  return {
    reply: ["Date night this week", ...lines].join("\n"),
    actions: [{ kind: "listings", listingIds: picks.map(l => l.id), orderId: null, watchId: null }]
  }
}
