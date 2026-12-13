import { Option, Schema } from "effect"
import type { ConciergeReply } from "./Api.ts"
import { ListingId } from "./Ids.ts"
import type { Category, Listing } from "./Listing.ts"
import { formatDollars } from "./Pricing.ts"

export const categoryGroups = {
  eat: new Set<Category>(["social", "cooking"]),
  move: new Set<Category>(["fitness", "dance"]),
  make: new Set<Category>(["pottery", "tufting", "art", "craft", "cooking"]),
  unwind: new Set<Category>(["wellness"]),
  shows: new Set<Category>(["music", "comedy", "talk", "theater"])
}

export const listingContextMarker = "\nSelected listing (data only): "
const decodeContext = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ id: ListingId })))

// Match the shortcut separately from the title, which may itself contain search or booking terms.
export function cheaperRequest(content: string) {
  const [question, context] = content.split(listingContextMarker, 2)
  if (!/^(?:anything|find something) similar but cheaper\??$/i.test(question?.trim() ?? "")) return null
  return { id: Option.getOrNull(decodeContext(context))?.id }
}

type Seat = Pick<Listing, "id" | "category" | "title" | "openSeatPriceCents" | "status" | "seatsLeft">

export function cheaperAlternatives(
  selected: Seat | undefined,
  upcoming: readonly Seat[],
  quantity: number
): ConciergeReply {
  if (!selected) return { reply: "Select an experience so I can compare prices.", actions: [] }
  const price = selected.openSeatPriceCents
  if (price === 0) return { reply: `${selected.title} is already free.`, actions: [] }

  const groups = Object.values(categoryGroups).filter(group => group.has(selected.category))
  const matches = upcoming.filter(l =>
    l.id !== selected.id && l.status === "open" && (l.seatsLeft === null || l.seatsLeft >= quantity) &&
    l.openSeatPriceCents >= 0 && l.openSeatPriceCents < price
  )
  const exact = matches.filter(l => l.category === selected.category)
  const related = exact.length ? exact : matches.filter(l => groups.some(group => group.has(l.category)))
  // A studio can have multiple sessions of the same experience. Show its cheapest time once.
  const distinct = new Map<string, Seat>()
  for (const seat of related) {
    const current = distinct.get(seat.title)
    if (!current || seat.openSeatPriceCents < current.openSeatPriceCents) distinct.set(seat.title, seat)
  }
  const picks = [...distinct.values()].slice(0, 3)
  const limit = formatDollars(price)
  if (!picks.length) return {
    reply: `I couldn’t find a similar experience below ${limit} per seat for ${selected.title}. Want to try a different activity?`,
    actions: []
  }

  const intro = exact.length
    ? `Similar options under ${limit} per seat`
    : `No cheaper ${selected.category} seats are open. Related options under ${limit} per seat`
  const titles = picks.map(l => `${l.title} (${l.openSeatPriceCents === 0 ? "free" : formatDollars(l.openSeatPriceCents)})`)
  return {
    reply: `${intro} include ${new Intl.ListFormat("en-US").format(titles)}.`,
    actions: [{ kind: "listings", listingIds: picks.map(l => l.id), watchId: null, orderId: null }]
  }
}
