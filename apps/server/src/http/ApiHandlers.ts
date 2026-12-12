/**
 * Handlers for every group of the Open Seats `Api`. Each one decodes the
 * request (done by HttpApi), makes one call into a service and returns the
 * result for HttpApi to encode; errors declared on the endpoint pass through.
 */
import { Api, type OrderView, type PublicConfig } from "@open-seats/domain"
import { Effect, Layer, Option } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { ActivityFeed } from "../ActivityFeed.ts"
import { Concierge } from "../agent/Concierge.ts"
import { AppConfig } from "../AppConfig.ts"
import { BiltMember } from "../bilt/BiltMember.ts"
import { Marketplace, type OrderWithListing } from "../core/Marketplace.ts"
import { makeBiltSignIn } from "./BiltSignIn.ts"

const toOrderView = ({ listing, order }: OrderWithListing): OrderView => ({ order, listing })

export const SystemHandlers = HttpApiBuilder.group(
  Api,
  "system",
  Effect.fn(function*(handlers) {
    const config = yield* AppConfig
    const publicConfig: PublicConfig = {
      bookerMode: config.bookerMode,
      holdMinutes: config.holdMinutes,
      pointsPerDollar: config.pointsPerDollar,
      timeZone: config.timeZone,
      services: {
        claude: Option.isSome(config.anthropic.apiKey),
        string: Option.isSome(config.string.apiKey),
        biltCheckout: Option.isSome(config.biltCheckout.clientSecret)
      }
    }
    return handlers.handleAll({
      health: () => Effect.succeed({ ok: true }),
      config: () => Effect.succeed(publicConfig)
    })
  })
)

export const ListingsHandlers = HttpApiBuilder.group(
  Api,
  "listings",
  Effect.fn(function*(handlers) {
    const marketplace = yield* Marketplace
    return handlers.handleAll({
      list: ({ query }) => marketplace.searchListings(query),
      get: ({ params }) => marketplace.getListing(params.id)
    })
  })
)

export const MeHandlers = HttpApiBuilder.group(
  Api,
  "me",
  Effect.fn(function*(handlers) {
    const marketplace = yield* Marketplace
    const bilt = yield* BiltMember

    // The account page must load even when Bilt is slow, rate-limited or down.
    const profileOrNull = bilt.profile().pipe(
      Effect.catchCause((cause) => Effect.logWarning("Bilt profile unavailable", cause).pipe(Effect.as(null)))
    )

    return handlers.handleAll({
      get: Effect.fn("Api.me.get")(function*() {
        const member = yield* marketplace.currentMember
        const connection = yield* bilt.connection
        const profile = connection.connected ? yield* profileOrNull : null
        return { member, bilt: connection, profile }
      }),
      update: ({ payload }) => marketplace.updateMember(payload)
    })
  })
)

export const BiltHandlers = HttpApiBuilder.group(
  Api,
  "bilt",
  Effect.fn(function*(handlers) {
    const bilt = yield* BiltMember
    const signIn = yield* makeBiltSignIn
    return handlers.handleAll({
      signIn: () => bilt.beginSignIn,
      complete: ({ payload }) => signIn.completeFromRedirectUrl(payload.redirectUrl),
      disconnect: () => bilt.disconnect,
      tools: () => bilt.listTools,
      refreshProfile: () => bilt.profile({ refresh: true })
    })
  })
)

export const WatchesHandlers = HttpApiBuilder.group(
  Api,
  "watches",
  Effect.fn(function*(handlers) {
    const marketplace = yield* Marketplace
    return handlers.handleAll({
      list: () => marketplace.listWatches,
      create: ({ payload }) => marketplace.createWatch(payload.text),
      pause: ({ params }) => marketplace.setWatchStatus(params.id, "paused"),
      resume: ({ params }) => marketplace.setWatchStatus(params.id, "active"),
      cancel: ({ params }) => marketplace.setWatchStatus(params.id, "cancelled")
    })
  })
)

export const OrdersHandlers = HttpApiBuilder.group(
  Api,
  "orders",
  Effect.fn(function*(handlers) {
    const marketplace = yield* Marketplace
    return handlers.handleAll({
      list: () => Effect.map(marketplace.listOrders, (orders) => orders.map(toOrderView)),
      get: ({ params }) => Effect.map(marketplace.getOrder(params.id), toOrderView),
      hold: ({ payload }) => Effect.map(marketplace.hold(payload), toOrderView),
      checkout: ({ params, payload }) => marketplace.startCheckout(params.id, { returnOrigin: payload.returnOrigin }),
      confirm: ({ params }) => Effect.map(marketplace.confirmPayment(params.id), toOrderView),
      cancel: ({ params }) => Effect.map(marketplace.cancelOrder(params.id), toOrderView),
      retryBooking: ({ params }) => Effect.map(marketplace.retryBooking(params.id), toOrderView)
    })
  })
)

export const AgentHandlers = HttpApiBuilder.group(
  Api,
  "agent",
  Effect.fn(function*(handlers) {
    const concierge = yield* Concierge
    return handlers.handleAll({
      chat: ({ payload }) => concierge.chat({ messages: payload.messages })
    })
  })
)

export const ActivityHandlers = HttpApiBuilder.group(
  Api,
  "activity",
  Effect.fn(function*(handlers) {
    const feed = yield* ActivityFeed
    return handlers.handleAll({
      recent: ({ query }) => feed.recent(query.limit === undefined ? undefined : { limit: query.limit })
    })
  })
)

export const MerchantHandlers = HttpApiBuilder.group(
  Api,
  "merchant",
  Effect.fn(function*(handlers) {
    const marketplace = yield* Marketplace
    return handlers.handleAll({
      listings: () => marketplace.partnerListings,
      release: ({ payload }) => marketplace.releaseSeats(payload),
      updateListing: ({ params, payload }) => marketplace.updateListing(params.id, payload),
      sources: () => marketplace.scoutSources,
      scan: ({ payload }) => Effect.as(marketplace.startScan(payload.source), { started: true })
    })
  })
)

/** Every group of the `Api`, implemented. */
export const ApiHandlersLive = Layer.mergeAll(
  SystemHandlers,
  ListingsHandlers,
  MeHandlers,
  BiltHandlers,
  WatchesHandlers,
  OrdersHandlers,
  AgentHandlers,
  ActivityHandlers,
  MerchantHandlers
)
