import { Schema } from "effect"
import { Model } from "effect/schema"
import { ListingId } from "./Ids.ts"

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

export const ListingSource = Schema.Literals(["partner", "scouted"])
export type ListingSource = typeof ListingSource.Type

export const BookingKind = Schema.Literals(["free_rsvp", "paid_ticket", "partner_direct"])
export type BookingKind = typeof BookingKind.Type

export const ListingStatus = Schema.Literals(["open", "sold_out", "expired", "hidden"])
export type ListingStatus = typeof ListingStatus.Type

export class Listing extends Model.Class<Listing>("Listing")({
  id: Model.UuidV4Insert(ListingId),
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
  tags: Model.JsonFromString(Schema.Array(Schema.String)),
  imageUrl: Schema.NullOr(Schema.String),
  neighborhood: Schema.String,
  address: Schema.NullOr(Schema.String),
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  capacity: Schema.NullOr(Schema.Int),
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

export const ListingFilter = Schema.Struct({
  q: Schema.optional(Schema.String),
  category: Schema.optional(Category),
  neighborhood: Schema.optional(Schema.String),
  startsAfter: Schema.optional(Schema.DateTimeUtcFromString),
  startsBefore: Schema.optional(Schema.DateTimeUtcFromString),
  maxPoints: Schema.optional(Schema.Int),
  limit: Schema.optional(Schema.Int)
})
export type ListingFilter = typeof ListingFilter.Type
