import { Schema } from "effect"
import { Model } from "effect/schema"
import { ListingId, MemberId, OrderId, WatchId } from "./Ids.ts"
import { Listing } from "./Listing.ts"

export const OrderStatus = Schema.Literals([
  "held",
  "checkout_open",
  "paid",
  "booking",
  "confirmed",
  "needs_attention",
  "refunded",
  "expired",
  "cancelled"
])
export type OrderStatus = typeof OrderStatus.Type

export const BookingMode = Schema.Literals(["dry_run", "live"])
export type BookingMode = typeof BookingMode.Type

export const BookingOutcome = Schema.Literals([
  "confirmed",
  "ready_for_merchant_payment",
  "dry_run_complete",
  "failed"
])
export type BookingOutcome = typeof BookingOutcome.Type

export const BookingStep = Schema.Struct({
  at: Schema.DateTimeUtcFromString,
  text: Schema.String
})
export type BookingStep = typeof BookingStep.Type

export const BookingInfo = Schema.Struct({
  mode: BookingMode,
  outcome: Schema.NullOr(BookingOutcome),
  browserSessionId: Schema.NullOr(Schema.String),
  watchUrl: Schema.NullOr(Schema.String),
  replayUrl: Schema.NullOr(Schema.String),
  confirmationCode: Schema.NullOr(Schema.String),
  summary: Schema.NullOr(Schema.String),
  screenshotPath: Schema.NullOr(Schema.String),
  steps: Schema.Array(BookingStep)
})
export type BookingInfo = typeof BookingInfo.Type

export class Order extends Model.Class<Order>("Order")({
  id: Model.UuidV4Insert(OrderId),
  memberId: MemberId,
  listingId: ListingId,
  watchId: Schema.NullOr(WatchId),
  quantity: Schema.Int,
  status: OrderStatus,
  holdExpiresAt: Schema.DateTimeUtcFromString,
  amountCents: Schema.Int,
  pointsPrice: Schema.Int,
  checkoutSessionId: Schema.NullOr(Schema.String),
  checkoutPaymentId: Schema.NullOr(Schema.String),
  booking: Model.JsonFromString(Schema.NullOr(BookingInfo)),
  failureReason: Schema.NullOr(Schema.String),
  createdAt: Model.DateTimeInsert,
  updatedAt: Model.DateTimeUpdate
}) {}

export const OrderView = Schema.Struct({
  order: Order.json,
  listing: Listing.json
})
export type OrderView = typeof OrderView.Type

export const CheckoutLaunch = Schema.Struct({
  order: Order.json,
  launchUrl: Schema.String,
  launchExpiresAt: Schema.NullOr(Schema.DateTimeUtcFromString)
})
export type CheckoutLaunch = typeof CheckoutLaunch.Type
