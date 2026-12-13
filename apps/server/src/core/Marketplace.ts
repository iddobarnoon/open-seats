import { Context, type Effect } from "effect"
import type {
  BiltCheckoutError,
  CheckoutLaunch,
  IntentError,
  InvalidOrderState,
  Listing,
  ListingDraft,
  ListingFilter,
  ListingId,
  ListingNotFound,
  ListingStatus,
  ListingUnavailable,
  LlmError,
  Member,
  MemberUpdate,
  MerchantRelease,
  Order,
  OrderId,
  OrderNotFound,
  PaymentNotCompleted,
  ScoutSourceInfo,
  ServiceNotConfigured,
  Watch,
  WatchId,
  WatchNotFound,
  WatchRule
} from "@open-seats/domain"

export interface OrderWithListing {
  readonly order: Order
  readonly listing: Listing
}

export class Marketplace extends Context.Service<Marketplace, {
  readonly currentMember: Effect.Effect<Member>
  updateMember(update: MemberUpdate): Effect.Effect<Member>

  searchListings(filter: ListingFilter): Effect.Effect<ReadonlyArray<Listing>>
  getListing(id: ListingId): Effect.Effect<Listing, ListingNotFound>
  upsertDrafts(
    drafts: ReadonlyArray<ListingDraft>
  ): Effect.Effect<{ readonly inserted: number; readonly updated: number; readonly listings: ReadonlyArray<Listing> }>
  releaseSeats(input: MerchantRelease): Effect.Effect<Listing>
  updateListing(
    id: ListingId,
    patch: { readonly seatsLeft?: number | undefined; readonly status?: ListingStatus | undefined }
  ): Effect.Effect<Listing, ListingNotFound>
  readonly partnerListings: Effect.Effect<ReadonlyArray<Listing>>

  readonly listWatches: Effect.Effect<ReadonlyArray<Watch>>
  createWatch(text: string, autoHold?: boolean): Effect.Effect<Watch, IntentError | LlmError | ServiceNotConfigured>
  createWatchFromRule(prompt: string, rule: WatchRule): Effect.Effect<Watch>
  setAutoHold(id: WatchId, autoHold: boolean): Effect.Effect<Watch, WatchNotFound>
  setWatchStatus(id: WatchId, status: "active" | "paused" | "cancelled"): Effect.Effect<Watch, WatchNotFound>

  readonly listOrders: Effect.Effect<ReadonlyArray<OrderWithListing>>
  getOrder(id: OrderId): Effect.Effect<OrderWithListing, OrderNotFound>
  hold(input: {
    readonly listingId: ListingId
    readonly watchId?: WatchId | null | undefined
    readonly quantity?: number | undefined
  }): Effect.Effect<OrderWithListing, ListingNotFound | ListingUnavailable>
  startCheckout(
    id: OrderId,
    options?: { readonly returnOrigin?: string | undefined }
  ): Effect.Effect<CheckoutLaunch, OrderNotFound | InvalidOrderState | BiltCheckoutError | ServiceNotConfigured>
  confirmPayment(
    id: OrderId
  ): Effect.Effect<
    OrderWithListing,
    OrderNotFound | InvalidOrderState | PaymentNotCompleted | BiltCheckoutError | ServiceNotConfigured
  >
  cancelOrder(id: OrderId): Effect.Effect<OrderWithListing, OrderNotFound | InvalidOrderState>
  retryBooking(id: OrderId): Effect.Effect<OrderWithListing, OrderNotFound | InvalidOrderState>

  readonly runMatcher: Effect.Effect<{ readonly matches: number; readonly holds: number }>
  startScan(source?: string): Effect.Effect<void>
  readonly scoutSources: Effect.Effect<ReadonlyArray<ScoutSourceInfo>>
}>()("open-seats/Marketplace") {}
