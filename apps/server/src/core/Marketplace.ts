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

/** An order with its listing (domain objects; encode with `OrderView` for JSON). */
export interface OrderWithListing {
  readonly order: Order
  readonly listing: Listing
}

/**
 * The heart of Open Seats: listings, watches, holds, checkout and booking
 * orchestration. The HTTP API, the concierge and the Open Seats MCP server are
 * all thin layers over this service. The demo has a single local member, so no
 * method takes a member id.
 *
 * Implemented in core/MarketplaceLive.ts.
 */
export class Marketplace extends Context.Service<Marketplace, {
  // ---- member ----
  readonly currentMember: Effect.Effect<Member>
  updateMember(update: MemberUpdate): Effect.Effect<Member>

  // ---- listings ----
  /** Open listings that have not started yet, soonest first. */
  searchListings(filter: ListingFilter): Effect.Effect<ReadonlyArray<Listing>>
  getListing(id: ListingId): Effect.Effect<Listing, ListingNotFound>
  /** Prices and stores scouted / partner drafts, matching existing rows by (sourceName, sourceKey). */
  upsertDrafts(
    drafts: ReadonlyArray<ListingDraft>
  ): Effect.Effect<{ readonly inserted: number; readonly updated: number; readonly listings: ReadonlyArray<Listing> }>
  /** Merchant console: release unsold seats as a partner listing. */
  releaseSeats(input: MerchantRelease): Effect.Effect<Listing>
  updateListing(
    id: ListingId,
    patch: { readonly seatsLeft?: number | undefined; readonly status?: ListingStatus | undefined }
  ): Effect.Effect<Listing, ListingNotFound>
  readonly partnerListings: Effect.Effect<ReadonlyArray<Listing>>

  // ---- watches ----
  readonly listWatches: Effect.Effect<ReadonlyArray<Watch>>
  /** Parses the member's sentence with the IntentParser, stores the watch and runs the matcher once. */
  createWatch(text: string): Effect.Effect<Watch, IntentError | LlmError | ServiceNotConfigured>
  /** For callers that already have a structured rule (the concierge, the MCP server). */
  createWatchFromRule(prompt: string, rule: WatchRule): Effect.Effect<Watch>
  setWatchStatus(id: WatchId, status: "active" | "paused" | "cancelled"): Effect.Effect<Watch, WatchNotFound>

  // ---- orders ----
  readonly listOrders: Effect.Effect<ReadonlyArray<OrderWithListing>>
  getOrder(id: OrderId): Effect.Effect<OrderWithListing, OrderNotFound>
  /** Holds a seat for HOLD_MINUTES and decrements seatsLeft when it is known. */
  hold(input: {
    readonly listingId: ListingId
    readonly watchId?: WatchId | null | undefined
    readonly quantity?: number | undefined
  }): Effect.Effect<OrderWithListing, ListingNotFound | ListingUnavailable>
  /** Opens (or re-opens) Bilt Checkout for a held order. `returnOrigin` is the web app origin to come back to. */
  startCheckout(
    id: OrderId,
    options?: { readonly returnOrigin?: string | undefined }
  ): Effect.Effect<CheckoutLaunch, OrderNotFound | InvalidOrderState | BiltCheckoutError | ServiceNotConfigured>
  /** Verifies payment with Bilt; when paid, starts the booking in the background. */
  confirmPayment(
    id: OrderId
  ): Effect.Effect<
    OrderWithListing,
    OrderNotFound | InvalidOrderState | PaymentNotCompleted | BiltCheckoutError | ServiceNotConfigured
  >
  cancelOrder(id: OrderId): Effect.Effect<OrderWithListing, OrderNotFound | InvalidOrderState>
  retryBooking(id: OrderId): Effect.Effect<OrderWithListing, OrderNotFound | InvalidOrderState>

  // ---- background work ----
  /** Runs every active watch against open listings; holds a seat for each autoHold match. */
  readonly runMatcher: Effect.Effect<{ readonly matches: number; readonly holds: number }>
  /** Starts a scan of one source (or all) in the background. */
  startScan(source?: string): Effect.Effect<void>
  readonly scoutSources: Effect.Effect<ReadonlyArray<ScoutSourceInfo>>
}>()("open-seats/Marketplace") {}
