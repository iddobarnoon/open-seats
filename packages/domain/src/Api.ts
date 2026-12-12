/**
 * The Open Seats HTTP API, defined once and shared by the server (handlers)
 * and the web app (typed client via `HttpApiClient.make(Api)`).
 *
 * Two routes live outside this definition because they are not JSON request /
 * response: `GET /api/activity/stream` (server-sent events of Activity.json)
 * and `GET /callback` (the Bilt OAuth redirect target), plus `/mcp` for the
 * Open Seats MCP server.
 */
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { Activity } from "./Activity.ts"
import { BiltConnection, BiltProfile, BiltTool } from "./Bilt.ts"
import {
  BiltAuthError,
  BiltCheckoutError,
  BiltMcpError,
  BiltNotConnected,
  BiltRateLimited,
  IntentError,
  InvalidOrderState,
  ListingNotFound,
  ListingUnavailable,
  LlmError,
  OrderNotFound,
  PaymentNotCompleted,
  ServiceNotConfigured,
  WatchNotFound
} from "./Errors.ts"
import { ListingId, OrderId, WatchId } from "./Ids.ts"
import { Category, Listing, ListingStatus } from "./Listing.ts"
import { Member, MemberUpdate } from "./Member.ts"
import { BookingMode, CheckoutLaunch, OrderView } from "./Order.ts"
import { Watch } from "./Watch.ts"

// ---- view schemas ----------------------------------------------------------

export const MeView = Schema.Struct({
  member: Member.json,
  bilt: BiltConnection,
  profile: Schema.NullOr(BiltProfile)
})
export type MeView = typeof MeView.Type

export const PublicConfig = Schema.Struct({
  bookerMode: BookingMode,
  holdMinutes: Schema.Int,
  pointsPerDollar: Schema.Int,
  timeZone: Schema.String,
  services: Schema.Struct({
    claude: Schema.Boolean,
    string: Schema.Boolean,
    biltCheckout: Schema.Boolean
  })
})
export type PublicConfig = typeof PublicConfig.Type

export const ChatMessage = Schema.Struct({
  role: Schema.Literals(["user", "assistant"]),
  content: Schema.String
})
export type ChatMessage = typeof ChatMessage.Type

/** Things the concierge did or found during a turn, so the UI can render cards. */
export const ConciergeAction = Schema.Struct({
  kind: Schema.Literals(["listings", "watch_created", "order_held", "info"]),
  listingIds: Schema.Array(ListingId),
  watchId: Schema.NullOr(WatchId),
  orderId: Schema.NullOr(OrderId)
})
export type ConciergeAction = typeof ConciergeAction.Type

export const ConciergeReply = Schema.Struct({
  reply: Schema.String,
  actions: Schema.Array(ConciergeAction)
})
export type ConciergeReply = typeof ConciergeReply.Type

/** What a merchant submits to release unsold seats. */
export const MerchantRelease = Schema.Struct({
  merchantName: Schema.String,
  title: Schema.String,
  description: Schema.String,
  category: Category,
  neighborhood: Schema.String,
  address: Schema.optional(Schema.NullOr(Schema.String)),
  imageUrl: Schema.optional(Schema.NullOr(Schema.String)),
  startsAt: Schema.DateTimeUtcFromString,
  endsAt: Schema.optional(Schema.NullOr(Schema.DateTimeUtcFromString)),
  capacity: Schema.Int,
  seatsLeft: Schema.Int,
  listPriceCents: Schema.Int
})
export type MerchantRelease = typeof MerchantRelease.Type

export const ScoutSourceInfo = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  lastScanAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  lastFound: Schema.NullOr(Schema.Int),
  lastError: Schema.NullOr(Schema.String)
})
export type ScoutSourceInfo = typeof ScoutSourceInfo.Type

// ---- groups ----------------------------------------------------------------

export class SystemGroup extends HttpApiGroup.make("system")
  .add(
    HttpApiEndpoint.get("health", "/health", {
      success: Schema.Struct({ ok: Schema.Boolean })
    }),
    HttpApiEndpoint.get("config", "/config", {
      success: PublicConfig
    })
  )
  .prefix("/api")
{}

export class ListingsGroup extends HttpApiGroup.make("listings")
  .add(
    HttpApiEndpoint.get("list", "/", {
      query: {
        q: Schema.optional(Schema.String),
        category: Schema.optional(Category),
        neighborhood: Schema.optional(Schema.String),
        startsAfter: Schema.optional(Schema.DateTimeUtcFromString),
        startsBefore: Schema.optional(Schema.DateTimeUtcFromString),
        maxPoints: Schema.optional(Schema.Int),
        limit: Schema.optional(Schema.Int)
      },
      success: Schema.Array(Listing.json)
    }),
    HttpApiEndpoint.get("get", "/:id", {
      params: { id: ListingId },
      success: Listing.json,
      error: ListingNotFound
    })
  )
  .prefix("/api/listings")
{}

export class MeGroup extends HttpApiGroup.make("me")
  .add(
    HttpApiEndpoint.get("get", "/", {
      success: MeView
    }),
    HttpApiEndpoint.patch("update", "/", {
      payload: MemberUpdate,
      success: Member.json
    })
  )
  .prefix("/api/me")
{}

export class BiltGroup extends HttpApiGroup.make("bilt")
  .add(
    // Returns the Bilt sign-in URL to open in the member's browser.
    HttpApiEndpoint.post("signIn", "/sign-in", {
      success: Schema.Struct({ authorizationUrl: Schema.String })
    }),
    // Fallback for when the browser could not reach http://localhost:45454/callback:
    // the member pastes the full redirected URL and the server finishes sign-in.
    HttpApiEndpoint.post("complete", "/complete", {
      payload: Schema.Struct({ redirectUrl: Schema.String }),
      success: BiltConnection,
      error: BiltAuthError
    }),
    HttpApiEndpoint.post("disconnect", "/disconnect", {
      success: BiltConnection
    }),
    HttpApiEndpoint.get("tools", "/tools", {
      success: Schema.Array(BiltTool),
      error: [BiltNotConnected, BiltMcpError, BiltRateLimited]
    }),
    HttpApiEndpoint.post("refreshProfile", "/profile/refresh", {
      success: BiltProfile,
      error: [BiltNotConnected, BiltMcpError, BiltRateLimited]
    })
  )
  .prefix("/api/bilt")
{}

export class WatchesGroup extends HttpApiGroup.make("watches")
  .add(
    HttpApiEndpoint.get("list", "/", {
      success: Schema.Array(Watch.json)
    }),
    // Turns the member's sentence into a structured watch with Claude.
    HttpApiEndpoint.post("create", "/", {
      payload: Schema.Struct({ text: Schema.String }),
      success: Watch.json,
      error: [IntentError, LlmError, ServiceNotConfigured]
    }),
    HttpApiEndpoint.post("pause", "/:id/pause", {
      params: { id: WatchId },
      success: Watch.json,
      error: WatchNotFound
    }),
    HttpApiEndpoint.post("resume", "/:id/resume", {
      params: { id: WatchId },
      success: Watch.json,
      error: WatchNotFound
    }),
    HttpApiEndpoint.delete("cancel", "/:id", {
      params: { id: WatchId },
      success: Watch.json,
      error: WatchNotFound
    })
  )
  .prefix("/api/watches")
{}

export class OrdersGroup extends HttpApiGroup.make("orders")
  .add(
    HttpApiEndpoint.get("list", "/", {
      success: Schema.Array(OrderView)
    }),
    HttpApiEndpoint.get("get", "/:id", {
      params: { id: OrderId },
      success: OrderView,
      error: OrderNotFound
    }),
    // Hold a seat for HOLD_MINUTES.
    HttpApiEndpoint.post("hold", "/", {
      payload: Schema.Struct({
        listingId: ListingId,
        watchId: Schema.optional(Schema.NullOr(WatchId)),
        quantity: Schema.optional(Schema.Int)
      }),
      success: OrderView,
      error: [ListingNotFound, ListingUnavailable]
    }),
    // Open (or re-open) Bilt Checkout for a held order.
    HttpApiEndpoint.post("checkout", "/:id/checkout", {
      params: { id: OrderId },
      // `returnOrigin` is the web app's own origin (window.location.origin), so
      // Bilt sends the member back to wherever they are actually using the app.
      payload: Schema.Struct({ returnOrigin: Schema.optional(Schema.String) }),
      success: CheckoutLaunch,
      error: [OrderNotFound, InvalidOrderState, BiltCheckoutError, ServiceNotConfigured]
    }),
    // Called when the member returns from Bilt Checkout: verifies the payment
    // with Bilt and, if paid, starts the booking in the background.
    HttpApiEndpoint.post("confirm", "/:id/confirm", {
      params: { id: OrderId },
      success: OrderView,
      error: [OrderNotFound, InvalidOrderState, PaymentNotCompleted, BiltCheckoutError, ServiceNotConfigured]
    }),
    HttpApiEndpoint.post("cancel", "/:id/cancel", {
      params: { id: OrderId },
      success: OrderView,
      error: [OrderNotFound, InvalidOrderState]
    }),
    HttpApiEndpoint.post("retryBooking", "/:id/retry-booking", {
      params: { id: OrderId },
      success: OrderView,
      error: [OrderNotFound, InvalidOrderState]
    })
  )
  .prefix("/api/orders")
{}

export class AgentGroup extends HttpApiGroup.make("agent")
  .add(
    HttpApiEndpoint.post("chat", "/chat", {
      payload: Schema.Struct({ messages: Schema.Array(ChatMessage) }),
      success: ConciergeReply,
      error: [LlmError, ServiceNotConfigured]
    })
  )
  .prefix("/api/agent")
{}

export class ActivityGroup extends HttpApiGroup.make("activity")
  .add(
    HttpApiEndpoint.get("recent", "/", {
      query: { limit: Schema.optional(Schema.Int) },
      success: Schema.Array(Activity.json)
    })
  )
  .prefix("/api/activity")
{}

export class MerchantGroup extends HttpApiGroup.make("merchant")
  .add(
    HttpApiEndpoint.get("listings", "/listings", {
      success: Schema.Array(Listing.json)
    }),
    HttpApiEndpoint.post("release", "/listings", {
      payload: MerchantRelease,
      success: Listing.json
    }),
    HttpApiEndpoint.patch("updateListing", "/listings/:id", {
      params: { id: ListingId },
      payload: Schema.Struct({
        seatsLeft: Schema.optional(Schema.Int),
        status: Schema.optional(ListingStatus)
      }),
      success: Listing.json,
      error: ListingNotFound
    }),
    HttpApiEndpoint.get("sources", "/sources", {
      success: Schema.Array(ScoutSourceInfo)
    }),
    // Starts a scan in the background; progress arrives on the activity stream.
    HttpApiEndpoint.post("scan", "/scan", {
      payload: Schema.Struct({ source: Schema.optional(Schema.String) }),
      success: Schema.Struct({ started: Schema.Boolean })
    })
  )
  .prefix("/api/merchant")
{}

export class Api extends HttpApi.make("open-seats")
  .add(SystemGroup)
  .add(ListingsGroup)
  .add(MeGroup)
  .add(BiltGroup)
  .add(WatchesGroup)
  .add(OrdersGroup)
  .add(AgentGroup)
  .add(ActivityGroup)
  .add(MerchantGroup)
  .annotateMerge(OpenApi.annotations({
    title: "Open Seats API",
    description: "Last-minute local experiences for Bilt members, booked by an agent."
  }))
{}
