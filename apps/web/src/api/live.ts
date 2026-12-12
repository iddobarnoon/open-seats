/**
 * The typed client for the Open Seats server.
 *
 * `HttpApiClient.make(Api)` derives every call (path, params, query, payload,
 * success and error types) from the one `HttpApi` definition in
 * `@open-seats/domain`, so this file stops compiling when the API changes.
 * Each call is an Effect; `run` turns it into a Promise for TanStack Query and
 * turns a typed failure into an `ApiError` with a readable message.
 */
import { Activity, Api } from "@open-seats/domain"
import type { ListingId, OrderId, WatchId } from "@open-seats/domain"
import { Cause, Context, Effect, Exit, Layer, ManagedRuntime, Option, Schema } from "effect"
import type { DateTime } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { ApiError, type ClientFailure } from "./errors.ts"
import type {
  ActivitySubscription,
  Category,
  ChatMessage,
  ListingStatus,
  MemberUpdate,
  MerchantRelease
} from "./types.ts"

type Client = HttpApiClient.ForApi<typeof Api>

const apiOrigin = (): string => import.meta.env.VITE_API_ORIGIN ?? globalThis.location.origin

class ApiClient extends Context.Service<ApiClient, Client>()("open-seats/web/ApiClient") {
  static readonly layer = Layer.effect(ApiClient, HttpApiClient.make(Api, { baseUrl: apiOrigin() })).pipe(
    Layer.provide(FetchHttpClient.layer)
  )
}

const runtime = ManagedRuntime.make(ApiClient.layer)

/**
 * Run one client call. `E` is bounded by `ClientFailure`, so an endpoint that
 * gains an error this site has no message for fails to compile.
 */
const run = <A, E extends ClientFailure>(call: (client: Client) => Effect.Effect<A, E>): Promise<A> =>
  runtime.runPromiseExit(ApiClient.use(call)).then((exit) => {
    if (Exit.isSuccess(exit)) return exit.value
    const failure = Option.getOrNull(Cause.findErrorOption(exit.cause))
    if (failure !== null) throw new ApiError(failure)
    throw new ApiError(null, Cause.hasInterruptsOnly(exit.cause) ? "The request was cancelled." : Cause.pretty(exit.cause))
  })

export interface ListingQuery {
  readonly q?: string
  readonly category?: Category
  readonly neighborhood?: string
  readonly startsAfter?: DateTime.Utc
  readonly startsBefore?: DateTime.Utc
  readonly maxPoints?: number
  readonly limit?: number
}

export interface HoldRequest {
  readonly listingId: ListingId
  readonly watchId?: WatchId | null
  readonly quantity?: number
}

export interface ListingPatch {
  readonly seatsLeft?: number
  readonly status?: ListingStatus
}

const decodeActivity = Schema.decodeUnknownOption(Schema.fromJsonString(Activity.json))

/**
 * `GET /api/activity/stream` is server-sent events, outside the typed API:
 * `event: activity`, `data` is one JSON-encoded `Activity.json`. EventSource
 * reconnects by itself; lines that do not decode are skipped.
 */
const subscribeToActivity = (subscription: ActivitySubscription): () => void => {
  subscription.onStatus?.("connecting")
  const source = new EventSource(`${apiOrigin()}/api/activity/stream`)
  const onActivity = (event: MessageEvent<unknown>): void => {
    const decoded = decodeActivity(event.data)
    if (Option.isSome(decoded)) subscription.onActivity(decoded.value)
  }
  source.addEventListener("activity", onActivity)
  source.addEventListener("open", () => subscription.onStatus?.("live"))
  source.addEventListener("error", () => subscription.onStatus?.("reconnecting"))
  return () => {
    source.removeEventListener("activity", onActivity)
    source.close()
  }
}

export const makeLiveApi = () => ({
  system: {
    config: () => run((client) => client.system.config())
  },
  listings: {
    list: (query: ListingQuery = {}) => run((client) => client.listings.list({ query })),
    get: (id: ListingId) => run((client) => client.listings.get({ params: { id } }))
  },
  me: {
    get: () => run((client) => client.me.get()),
    update: (payload: MemberUpdate) => run((client) => client.me.update({ payload }))
  },
  bilt: {
    signIn: () => run((client) => client.bilt.signIn()),
    complete: (redirectUrl: string) => run((client) => client.bilt.complete({ payload: { redirectUrl } })),
    disconnect: () => run((client) => client.bilt.disconnect()),
    tools: () => run((client) => client.bilt.tools()),
    refreshProfile: () => run((client) => client.bilt.refreshProfile())
  },
  watches: {
    list: () => run((client) => client.watches.list()),
    create: (text: string) => run((client) => client.watches.create({ payload: { text } })),
    pause: (id: WatchId) => run((client) => client.watches.pause({ params: { id } })),
    resume: (id: WatchId) => run((client) => client.watches.resume({ params: { id } })),
    cancel: (id: WatchId) => run((client) => client.watches.cancel({ params: { id } }))
  },
  orders: {
    list: () => run((client) => client.orders.list()),
    get: (id: OrderId) => run((client) => client.orders.get({ params: { id } })),
    hold: (payload: HoldRequest) => run((client) => client.orders.hold({ payload })),
    checkout: (id: OrderId, returnOrigin: string) =>
      run((client) => client.orders.checkout({ params: { id }, payload: { returnOrigin } })),
    confirm: (id: OrderId) => run((client) => client.orders.confirm({ params: { id } })),
    cancel: (id: OrderId) => run((client) => client.orders.cancel({ params: { id } })),
    retryBooking: (id: OrderId) => run((client) => client.orders.retryBooking({ params: { id } }))
  },
  agent: {
    chat: (messages: ReadonlyArray<ChatMessage>) => run((client) => client.agent.chat({ payload: { messages } }))
  },
  activity: {
    recent: (limit?: number) =>
      run((client) => client.activity.recent({ query: limit === undefined ? {} : { limit } })),
    subscribe: subscribeToActivity
  },
  merchant: {
    listings: () => run((client) => client.merchant.listings()),
    release: (payload: MerchantRelease) => run((client) => client.merchant.release({ payload })),
    updateListing: (id: ListingId, payload: ListingPatch) =>
      run((client) => client.merchant.updateListing({ params: { id }, payload })),
    sources: () => run((client) => client.merchant.sources()),
    scan: (source?: string) =>
      run((client) => client.merchant.scan({ payload: source === undefined ? {} : { source } }))
  },
  files: {
    /** Booking screenshots are plain images at `/api/files/<BookingInfo.screenshotPath>`. */
    url: (path: string): string => `${apiOrigin()}/api/files/${path.replace(/^\/+/, "")}`
  }
})

/** The interface every screen talks to. The fixtures folder implements the same one. */
export type OpenSeatsApi = ReturnType<typeof makeLiveApi>
