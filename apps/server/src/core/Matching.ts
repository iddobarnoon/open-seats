import { DateTime } from "effect"
import type { Listing, ListingFilter, WatchRule } from "@open-seats/domain"

/**
 * The pure rules behind search and the watch matcher. No I/O, so they are easy
 * to test and to read next to the contract comments in `Watch.ts`.
 */

const normalize = (text: string): string => text.trim().toLowerCase()

/**
 * Every listing is in New York City, so a "neighbourhood" that only names the
 * city (the default home of a new member) must not filter anything out.
 */
const cityWide: ReadonlySet<string> = new Set(["new york", "new york city", "new york, ny", "nyc", "ny"])

/** Case-insensitive substring match on the listing's neighbourhood (or its address). */
export const neighborhoodMatches = (wanted: string, listing: Pick<Listing, "neighborhood" | "address">): boolean => {
  const needle = normalize(wanted)
  if (needle.length === 0 || cityWide.has(needle)) return true
  if (normalize(listing.neighborhood).includes(needle)) return true
  return listing.address !== null && normalize(listing.address).includes(needle)
}

const within = (instant: DateTime.Utc, from: DateTime.Utc, to: DateTime.Utc): boolean => {
  const at = DateTime.toEpochMillis(instant)
  return at >= DateTime.toEpochMillis(from) && at <= DateTime.toEpochMillis(to)
}

/** A rule without windows means "any time". */
export const startsInsideWindow = (rule: WatchRule, startsAt: DateTime.Utc): boolean =>
  rule.windows.length === 0 || rule.windows.some((window) => within(startsAt, window.startsAt, window.endsAt))

/** True when the rule has windows and every one of them has ended. */
export const windowsAllPast = (rule: WatchRule, now: DateTime.Utc): boolean =>
  rule.windows.length > 0 &&
  rule.windows.every((window) => DateTime.toEpochMillis(window.endsAt) <= DateTime.toEpochMillis(now))

/** Category listed OR a keyword in the title / description / tags; no categories and no keywords means anything. */
export const topicMatches = (
  rule: Pick<WatchRule, "categories" | "keywords">,
  listing: Pick<Listing, "category" | "title" | "description" | "tags">
): boolean => {
  const keywords = rule.keywords.map(normalize).filter((keyword) => keyword.length > 0)
  if (rule.categories.length === 0 && keywords.length === 0) return true
  if (rule.categories.includes(listing.category)) return true
  const text = normalize([listing.title, listing.description, ...listing.tags].join("\n"))
  return keywords.some((keyword) => text.includes(keyword))
}

/** Seats a watch asks for; a rule with a nonsensical party size still means one seat. */
export const partySize = (rule: Pick<WatchRule, "partySize">): number => Math.max(1, Math.trunc(rule.partySize))

/** Whether an open listing satisfies a watch rule (see the `WatchRule` comment in the domain package). */
export const matchesRule = (rule: WatchRule, listing: Listing): boolean =>
  listing.status === "open" &&
  startsInsideWindow(rule, listing.startsAt) &&
  topicMatches(rule, listing) &&
  (rule.neighborhoods.length === 0 || rule.neighborhoods.some((wanted) => neighborhoodMatches(wanted, listing))) &&
  (rule.maxPoints === null || listing.pointsPrice <= rule.maxPoints) &&
  (listing.seatsLeft === null || listing.seatsLeft >= partySize(rule))

/** Best first: the highest discount, then the soonest start. */
export const rankCandidates = (listings: ReadonlyArray<Listing>): Array<Listing> =>
  [...listings].sort((a, b) =>
    b.discountPct - a.discountPct || DateTime.toEpochMillis(a.startsAt) - DateTime.toEpochMillis(b.startsAt)
  )

/** The feed filters. `q` is split into words; every word must appear somewhere in the listing's text. */
export const matchesFilter = (filter: ListingFilter, listing: Listing): boolean => {
  if (filter.category !== undefined && listing.category !== filter.category) return false
  if (filter.neighborhood !== undefined && !neighborhoodMatches(filter.neighborhood, listing)) return false
  if (filter.maxPoints !== undefined && listing.pointsPrice > filter.maxPoints) return false
  const startsAt = DateTime.toEpochMillis(listing.startsAt)
  if (filter.startsAfter !== undefined && startsAt < DateTime.toEpochMillis(filter.startsAfter)) return false
  if (filter.startsBefore !== undefined && startsAt > DateTime.toEpochMillis(filter.startsBefore)) return false
  if (filter.q !== undefined) {
    const words = normalize(filter.q).split(/\s+/).filter((word) => word.length > 0)
    const text = normalize(
      [
        listing.title,
        listing.description,
        listing.merchantName,
        listing.category,
        listing.neighborhood,
        ...listing.tags
      ].join("\n")
    )
    if (!words.every((word) => text.includes(word))) return false
  }
  return true
}
