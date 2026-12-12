import { Schema } from "effect"
import { Model } from "effect/schema"
import { MemberId, OrderId, WatchId } from "./Ids.ts"
import { Category } from "./Listing.ts"

export const TimeWindow = Schema.Struct({
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.DateTimeUtcFromString
})
export type TimeWindow = typeof TimeWindow.Type

/**
 * A standing instruction in structured form, e.g. "free Thursday 5–9pm, something
 * artsy, pottery or tufting". A listing matches when its start falls inside one
 * of the windows AND (its category is listed OR a keyword appears in its text),
 * AND it passes the neighbourhood and points limits. Empty arrays mean "any".
 */
export const WatchRule = Schema.Struct({
  /** One line a person can read back, e.g. "Pottery or tufting, Thu Dec 17, 5–9pm". */
  summary: Schema.String,
  windows: Schema.Array(TimeWindow),
  categories: Schema.Array(Category),
  keywords: Schema.Array(Schema.String),
  neighborhoods: Schema.Array(Schema.String),
  maxPoints: Schema.NullOr(Schema.Int),
  partySize: Schema.Int,
  /** When true the agent holds the first match and sends a one-tap checkout link. */
  autoHold: Schema.Boolean
})
export type WatchRule = typeof WatchRule.Type

export const WatchStatus = Schema.Literals(["active", "paused", "fulfilled", "expired", "cancelled"])
export type WatchStatus = typeof WatchStatus.Type

export class Watch extends Model.Class<Watch>("Watch")({
  id: Model.UuidV4Insert(WatchId),
  memberId: MemberId,
  /** The member's own words. */
  prompt: Schema.String,
  rule: Model.JsonFromString(WatchRule),
  status: WatchStatus,
  fulfilledOrderId: Schema.NullOr(OrderId),
  createdAt: Model.DateTimeInsert,
  updatedAt: Model.DateTimeUpdate
}) {}
