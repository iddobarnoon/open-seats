import { Schema } from "effect"
import { Model } from "effect/schema"
import { ListingId, MemberId, OrderId, WatchId } from "./Ids.ts"
import { Category } from "./Listing.ts"

export const TimeWindow = Schema.Struct({
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.DateTimeUtcFromString
})
export type TimeWindow = typeof TimeWindow.Type

export const WatchRule = Schema.Struct({
  summary: Schema.String,
  excludeListingId: Schema.optionalKey(ListingId),
  windows: Schema.Array(TimeWindow),
  categories: Schema.Array(Category),
  keywords: Schema.Array(Schema.String),
  neighborhoods: Schema.Array(Schema.String),
  maxPoints: Schema.NullOr(Schema.Int),
  partySize: Schema.Int,
  autoHold: Schema.Boolean
})
export type WatchRule = typeof WatchRule.Type

export const WatchStatus = Schema.Literals(["active", "paused", "fulfilled", "expired", "cancelled"])
export type WatchStatus = typeof WatchStatus.Type

export class Watch extends Model.Class<Watch>("Watch")({
  id: Model.UuidV4Insert(WatchId),
  memberId: MemberId,
  prompt: Schema.String,
  rule: Model.JsonFromString(WatchRule),
  status: WatchStatus,
  fulfilledOrderId: Schema.NullOr(OrderId),
  createdAt: Model.DateTimeInsert,
  updatedAt: Model.DateTimeUpdate
}) {}
