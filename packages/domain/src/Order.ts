import { Schema } from "effect"
import { Model } from "effect/schema"
import { ListingId, MemberId, OrderId, WatchId } from "./Ids.ts"
import { Listing } from "./Listing.ts"

/**
 * held -> checkout_open -> paid -> booking -> confirmed
 *                                         \-> needs_attention -> refunded
 * held / checkout_open -> expired | cancelled
 */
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

/**
 * - `confirmed`: the merchant confirmed the seat (free RSVP completed, or a partner listing).
 * - `ready_for_merchant_payment`: the booker reached the merchant's payment step and stopped.
 * - `dry_run_complete`: dry-run mode; every step up to the final confirm click was done.
 * - `failed`: the booker could not finish.
 */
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

/** What the String stealth-browser booker did for an order. */
export const BookingInfo = Schema.Struct({
  mode: BookingMode,
  outcome: Schema.NullOr(BookingOutcome),
  browserSessionId: Schema.NullOr(Schema.String),
  /** String live-view link, embeddable in an iframe while the session runs. */
  watchUrl: Schema.NullOr(Schema.String),
  replayUrl: Schema.NullOr(Schema.String),
  confirmationCode: Schema.NullOr(Schema.String),
  summary: Schema.NullOr(Schema.String),
  /** Path under /api/files/ of the last screenshot, if one was saved. */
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

/** An order together with the listing it is for, as the API returns it. */
export const OrderView = Schema.Struct({
  order: Order.json,
  listing: Listing.json
})
export type OrderView = typeof OrderView.Type

/** Returned when checkout is opened: where to send the member to pay. */
export const CheckoutLaunch = Schema.Struct({
  order: Order.json,
  /** Bilt hosted checkout page. Single use; expires in about five minutes. */
  launchUrl: Schema.String,
  launchExpiresAt: Schema.NullOr(Schema.DateTimeUtcFromString)
})
export type CheckoutLaunch = typeof CheckoutLaunch.Type
