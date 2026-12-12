/**
 * The shapes the site works with, all taken from the shared contract in
 * `@open-seats/domain` (the decoded side of each schema: dates are `DateTime.Utc`,
 * ids are branded strings).
 */
import type {
  Activity as ActivityModel,
  ActivityKind,
  BiltConnection,
  BiltProfile,
  BookingInfo,
  BookingOutcome,
  BookingStep,
  Category,
  ChatMessage,
  CheckoutLaunch,
  ConciergeAction,
  ConciergeReply,
  Listing as ListingModel,
  ListingSource,
  ListingStatus,
  Member as MemberModel,
  MemberUpdate,
  MerchantRelease,
  MeView,
  Order as OrderModel,
  OrderStatus,
  OrderView,
  PublicConfig,
  ScoutSourceInfo,
  TimeWindow,
  Watch as WatchModel,
  WatchRule,
  WatchStatus
} from "@open-seats/domain"

export type Listing = typeof ListingModel.json.Type
export type Order = typeof OrderModel.json.Type
export type Watch = typeof WatchModel.json.Type
export type Member = typeof MemberModel.json.Type
export type Activity = typeof ActivityModel.json.Type

export type {
  ActivityKind,
  BiltConnection,
  BiltProfile,
  BookingInfo,
  BookingOutcome,
  BookingStep,
  Category,
  ChatMessage,
  CheckoutLaunch,
  ConciergeAction,
  ConciergeReply,
  ListingSource,
  ListingStatus,
  MemberUpdate,
  MerchantRelease,
  MeView,
  OrderStatus,
  OrderView,
  PublicConfig,
  ScoutSourceInfo,
  TimeWindow,
  WatchRule,
  WatchStatus
}

/** State of the live activity connection, for the small "Live" indicator. */
export type StreamStatus = "connecting" | "live" | "reconnecting"

export interface ActivitySubscription {
  readonly onActivity: (activity: Activity) => void
  readonly onStatus?: (status: StreamStatus) => void
}
