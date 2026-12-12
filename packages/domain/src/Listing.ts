import { Schema } from "effect"
import { Model } from "effect/schema"
import { ListingId } from "./Ids.ts"

/** What kind of experience a listing is. Used by watches and the feed filters. */
export const Category = Schema.Literals([
  "pottery",
  "tufting",
  "art",
  "craft",
  "cooking",
  "fitness",
  "dance",
  "music",
  "comedy",
  "theater",
  "wellness",
  "social",
  "talk",
  "other"
])
export type Category = typeof Category.Type

/**
 * - `partner`: a merchant released the seats through the Open Seats merchant console.
 * - `scouted`: found on the public web by the String scanner. The event is real;
 *   the Open Seats price is our demo pricing rule, not a merchant-agreed discount.
 */
export const ListingSource = Schema.Literals(["partner", "scouted"])
export type ListingSource = typeof ListingSource.Type

/**
 * How the seat is actually secured on the merchant side after the member pays:
 * - `free_rsvp`: the merchant page is a free registration the booker can complete.
 * - `paid_ticket`: the merchant page charges money; the booker stops at its payment step.
 * - `partner_direct`: a partner listing; the merchant is told directly, no browser needed.
 */
export const BookingKind = Schema.Literals(["free_rsvp", "paid_ticket", "partner_direct"])
export type BookingKind = typeof BookingKind.Type

export const ListingStatus = Schema.Literals(["open", "sold_out", "expired", "hidden"])
export type ListingStatus = typeof ListingStatus.Type

/** One bookable session of an experience, with its Open Seats price. */
export class Listing extends Model.Class<Listing>("Listing")({
  id: Model.UuidV4Insert(ListingId),
  source: ListingSource,
  /** Where it came from: "partner", "eventbrite", "luma", ... */
  sourceName: Schema.String,
  /** Stable per-source key for one session, used to upsert on re-scan. */
  sourceKey: Schema.String,
  /** The public page for the event. */
  sourceUrl: Schema.NullOr(Schema.String),
  /** The page where a seat is booked (often the same as sourceUrl). */
  bookingUrl: Schema.NullOr(Schema.String),
  bookingKind: BookingKind,
  merchantName: Schema.String,
  title: Schema.String,
  description: Schema.String,
  category: Category,
  tags: Model.JsonFromString(Schema.Array(Schema.String)),
  imageUrl: Schema.NullOr(Schema.String),
  neighborhood: Schema.String,
  address: Schema.NullOr(Schema.String),
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  capacity: Schema.NullOr(Schema.Int),
  /** null when the source does not say how many seats remain. */
  seatsLeft: Schema.NullOr(Schema.Int),
  listPriceCents: Schema.Int,
  openSeatPriceCents: Schema.Int,
  pointsPrice: Schema.Int,
  discountPct: Schema.Int,
  status: ListingStatus,
  lastSeenAt: Schema.DateTimeUtcFromString,
  createdAt: Model.DateTimeInsert,
  updatedAt: Model.DateTimeUpdate
}) {}

/**
 * What a scout source or the merchant console produces. The marketplace adds
 * the id, the Open Seats price and the timestamps when it upserts a draft.
 */
export const ListingDraft = Schema.Struct({
  source: ListingSource,
  sourceName: Schema.String,
  sourceKey: Schema.String,
  sourceUrl: Schema.NullOr(Schema.String),
  bookingUrl: Schema.NullOr(Schema.String),
  bookingKind: BookingKind,
  merchantName: Schema.String,
  title: Schema.String,
  description: Schema.String,
  category: Category,
  tags: Schema.Array(Schema.String),
  imageUrl: Schema.NullOr(Schema.String),
  neighborhood: Schema.String,
  address: Schema.NullOr(Schema.String),
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  capacity: Schema.NullOr(Schema.Int),
  seatsLeft: Schema.NullOr(Schema.Int),
  listPriceCents: Schema.Int
})
export type ListingDraft = typeof ListingDraft.Type

/** Filters for the feed, the concierge and the Open Seats MCP `search_open_seats` tool. */
export const ListingFilter = Schema.Struct({
  q: Schema.optional(Schema.String),
  category: Schema.optional(Category),
  neighborhood: Schema.optional(Schema.String),
  /** ISO instants bounding the session start. */
  startsAfter: Schema.optional(Schema.DateTimeUtcFromString),
  startsBefore: Schema.optional(Schema.DateTimeUtcFromString),
  maxPoints: Schema.optional(Schema.Int),
  limit: Schema.optional(Schema.Int)
})
export type ListingFilter = typeof ListingFilter.Type
