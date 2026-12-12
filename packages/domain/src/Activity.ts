import { Schema } from "effect"
import { Model } from "effect/schema"
import { ActivityId, ListingId, MemberId, OrderId, WatchId } from "./Ids.ts"

export const ActivityKind = Schema.Literals([
  "scan",
  "listing",
  "watch",
  "match",
  "hold",
  "checkout",
  "payment",
  "booking",
  "bilt",
  "agent",
  "error"
])
export type ActivityKind = typeof ActivityKind.Type

/** One line in the agent activity feed (also streamed over SSE). */
export class Activity extends Model.Class<Activity>("Activity")({
  id: Model.UuidV4Insert(ActivityId),
  memberId: Schema.NullOr(MemberId),
  kind: ActivityKind,
  message: Schema.String,
  orderId: Schema.NullOr(OrderId),
  listingId: Schema.NullOr(ListingId),
  watchId: Schema.NullOr(WatchId),
  /** Small extra payload, e.g. { watchUrl } for a live browser session. */
  data: Model.JsonFromString(Schema.NullOr(Schema.Record(Schema.String, Schema.Unknown))),
  createdAt: Model.DateTimeInsert
}) {}

/** What callers pass to ActivityFeed.publish. */
export interface ActivityInput {
  readonly kind: ActivityKind
  readonly message: string
  readonly memberId?: MemberId | null
  readonly orderId?: OrderId | null
  readonly listingId?: ListingId | null
  readonly watchId?: WatchId | null
  readonly data?: Record<string, unknown> | null
}
