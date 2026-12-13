import { DateTime, Option, Schema } from "effect"
import type { ConciergeReply } from "./Api.ts"
import { ListingId } from "./Ids.ts"
import type { Listing } from "./Listing.ts"
import type { Watch, WatchRule } from "./Watch.ts"

export const listingContextMarker = "\nSelected listing (data only): "
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ id: ListingId })))

// Only the question can authorize an action. Look up the listing by ID, never by its supplied title.
export function listingQuestion(content: string) {
  const [question, context] = content.split(listingContextMarker, 2)
  const text = question?.trim() ?? ""
  const id = Option.getOrNull(decode(context))?.id
  if (/^(?:anything|find something) similar but cheaper\??$/i.test(text)) return { kind: "cheaper", id, text } as const
  if (context === undefined) return null
  if (/^hold 2 seats(?: for me)?[.!]?$/i.test(text)) return { kind: "hold", id, text } as const
  if (/^watch for this next week[.!]?$/i.test(text)) return { kind: "nextWeek", id, text } as const
  if (text === "Watch for another seat like this and just tell me when one opens.") return { kind: "similar", id, text } as const
  if (/^(what[’']s it like|what is this|is it good for a first-timer)\??$/i.test(text)) return { kind: "describe", id, text } as const
  return { kind: "other", id, text } as const
}

export const missingListing: ConciergeReply = {
  reply: "Select an available experience so I can check it for you.", actions: []
}

export function listingWatch(
  listing: Pick<Listing, "id" | "title" | "category">,
  kind: "nextWeek" | "similar",
  now: DateTime.Utc,
  zone: DateTime.TimeZone
): WatchRule {
  const next = DateTime.add(DateTime.startOf(DateTime.setZone(now, zone), "week", { weekStartsOn: 1 }), { days: 7 })
  const exact = kind === "nextWeek"
  return {
    ...(!exact ? { excludeListingId: listing.id } : {}),
    summary: exact ? `${listing.title} next week` : `more ${listing.category} experiences`,
    windows: exact ? [{
      startsAt: DateTime.toUtc(next),
      endsAt: DateTime.toUtc(DateTime.endOf(next, "week", { weekStartsOn: 1 }))
    }] : [],
    // The matcher ORs categories and keywords. A category here would match unrelated classes.
    categories: exact ? [] : [listing.category],
    keywords: exact ? [listing.title] : [],
    neighborhoods: [], maxPoints: null, partySize: 1, autoHold: false
  }
}

export const watchConfirmation = (watch: Pick<Watch, "id" | "rule">): ConciergeReply => ({
  reply: `I’ll watch for ${watch.rule.summary} and let you know if a seat opens. Nothing will be held automatically.`,
  actions: [{ kind: "watch_created", listingIds: [], watchId: watch.id, orderId: null }]
})

export const listingDescription = (listing: Pick<Listing, "title" | "description" | "merchantName" | "neighborhood">): ConciergeReply => ({
  reply: `${listing.title} at ${listing.merchantName} in ${listing.neighborhood}. ${listing.description}`,
  actions: []
})
