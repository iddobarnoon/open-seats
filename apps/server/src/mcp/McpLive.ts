import type {
  IntentError,
  Listing,
  ListingNotFound,
  ListingUnavailable,
  LlmError,
  OrderNotFound,
  ServiceNotConfigured,
  Watch,
  WatchNotFound
} from "@open-seats/domain"
import { DateTime, Effect, Layer } from "effect"
import { McpProtocol, McpServer, Toolkit } from "effect/ai"
import { AppConfig } from "../AppConfig.ts"
import { Marketplace, type OrderWithListing } from "../core/Marketplace.ts"
import {
  GetListing,
  HoldSeat,
  SearchOpenSeats,
  type HoldResult,
  type ListingDetail,
  type ListingView,
  type OrderView,
  OpenSeatsToolError,
  OpenSeatsToolkit,
  type WatchView
} from "./OpenSeatsTools.ts"

export const mcpServerName = "open-seats"
export const mcpServerVersion = "0.1.0"
export const mcpPath = "/mcp"

const defaultSearchLimit = 10

const instructions = [
  "Open Seats sells unsold seats at local classes and events in New York at a discount, priced in dollars and",
  "Bilt points, for one Bilt member (the person you are helping).",
  "To find something now: search_open_seats, then get_listing for details, then hold_seat and give the member the",
  "payUrl from the result. To keep looking for them: create_watch with their own sentence about when they are",
  "free and what they like.",
  "These tools never pay. A seat is paid for only when the member opens payUrl and completes Bilt Checkout;",
  "after that Open Seats books the seat on the merchant's site, and get_order shows how that went.",
  "Times ending in 'Local' are New York time; other times are ISO 8601 in UTC. Money is in US cents."
].join(" ")

const dollars = (cents: number): string => `$${(cents / 100).toFixed(2)}`

const priceLine = (listing: Listing): string =>
  listing.listPriceCents <= 0
    ? "Free"
    : `${dollars(listing.openSeatPriceCents)}, estimated ${listing.pointsPrice.toLocaleString("en-US")} Bilt points ` +
      `(${listing.discountPct}% off the ${dollars(listing.listPriceCents)} list price)`

type ToolFailure =
  | ListingNotFound
  | ListingUnavailable
  | OrderNotFound
  | WatchNotFound
  | IntentError
  | LlmError
  | ServiceNotConfigured

const toToolError = (error: ToolFailure): OpenSeatsToolError => {
  switch (error._tag) {
    case "ListingNotFound":
      return new OpenSeatsToolError({
        message: `There is no listing with the id "${error.id}". Use search_open_seats to find current listings.`
      })
    case "ListingUnavailable":
      return new OpenSeatsToolError({ message: `That seat cannot be held: ${error.reason}` })
    case "OrderNotFound":
      return new OpenSeatsToolError({
        message: `There is no order with the id "${error.id}". Use list_orders to see the member's orders.`
      })
    case "WatchNotFound":
      return new OpenSeatsToolError({
        message: `There is no watch with the id "${error.id}". Use list_watches to see the member's watches.`
      })
    case "IntentError":
      return new OpenSeatsToolError({ message: `That could not be turned into a watch: ${error.message}` })
    case "LlmError":
      return new OpenSeatsToolError({ message: `Open Seats could not read that sentence just now: ${error.message}` })
    case "ServiceNotConfigured":
      return new OpenSeatsToolError({ message: `Open Seats is not set up for this yet: ${error.message}` })
  }
}

const ToolHandlersLive = OpenSeatsToolkit.toLayer(Effect.gen(function*() {
  const config = yield* AppConfig
  const marketplace = yield* Marketplace

  const localTime = DateTime.format({
    locale: "en-US",
    timeZone: config.timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short"
  })

  const listingView = (listing: Listing): ListingView => ({
    id: listing.id,
    title: listing.title,
    merchant: listing.merchantName,
    category: listing.category,
    neighborhood: listing.neighborhood,
    startsAt: DateTime.formatIso(listing.startsAt),
    startsAtLocal: localTime(listing.startsAt),
    seatsLeft: listing.seatsLeft,
    listPriceCents: listing.listPriceCents,
    openSeatsPriceCents: listing.openSeatPriceCents,
    pointsPrice: listing.pointsPrice,
    discountPct: listing.discountPct,
    price: priceLine(listing),
    source: listing.source,
    sourceName: listing.sourceName,
    url: listing.sourceUrl ?? listing.bookingUrl
  })

  const listingDetail = (listing: Listing): ListingDetail => ({
    ...listingView(listing),
    description: listing.description,
    tags: listing.tags,
    address: listing.address,
    endsAt: listing.endsAt === null ? null : DateTime.formatIso(listing.endsAt),
    capacity: listing.capacity,
    status: listing.status,
    imageUrl: listing.imageUrl
  })

  const watchView = (watch: Watch): WatchView => ({
    id: watch.id,
    status: watch.status,
    prompt: watch.prompt,
    rule: watch.rule,
    fulfilledOrderId: watch.fulfilledOrderId,
    createdAt: DateTime.formatIso(watch.createdAt)
  })

  const payUrl = (orderId: string): string => `${config.webOrigin}/pay/${orderId}`

  const orderView = ({ listing, order }: OrderWithListing): OrderView => ({
    id: order.id,
    status: order.status,
    quantity: order.quantity,
    amountCents: order.amountCents,
    pointsPrice: order.pointsPrice,
    holdExpiresAt: DateTime.formatIso(order.holdExpiresAt),
    holdExpiresAtLocal: localTime(order.holdExpiresAt),
    payUrl: order.status === "held" || order.status === "checkout_open" ? payUrl(order.id) : null,
    bookingOutcome: order.booking?.outcome ?? null,
    bookingSummary: order.booking?.summary ?? null,
    confirmationCode: order.booking?.confirmationCode ?? null,
    failureReason: order.failureReason,
    listing: listingView(listing)
  })

  const holdResult = (held: OrderWithListing): HoldResult => {
    const order = orderView(held)
    const url = payUrl(held.order.id)
    const action = order.amountCents === 0 ? "confirm the free seat" : "continue to Bilt staging checkout"
    return {
      order,
      holdExpiresAt: order.holdExpiresAt,
      holdExpiresAtLocal: order.holdExpiresAtLocal,
      payUrl: url,
      nextStep: `The seat is held until ${order.holdExpiresAtLocal} and nothing has been charged. ` +
        `Ask the member to open this link to ${action}: ${url}`
    }
  }

  return OpenSeatsToolkit.of({
    search_open_seats: (filter) =>
      marketplace.searchListings({ ...filter, limit: filter.limit ?? defaultSearchLimit }).pipe(
        Effect.map((listings) => ({ count: listings.length, listings: listings.map(listingView) }))
      ),
    get_listing: ({ id }) =>
      marketplace.getListing(id).pipe(
        Effect.map(listingDetail),
        Effect.mapError(toToolError)
      ),
    create_watch: ({ text }) =>
      marketplace.createWatch(text).pipe(
        Effect.map(watchView),
        Effect.mapError(toToolError)
      ),
    list_watches: () =>
      marketplace.listWatches.pipe(
        Effect.map((watches) => ({ count: watches.length, watches: watches.map(watchView) }))
      ),
    cancel_watch: ({ id }) =>
      marketplace.setWatchStatus(id, "cancelled").pipe(
        Effect.map(watchView),
        Effect.mapError(toToolError)
      ),
    hold_seat: ({ listingId, quantity }) =>
      marketplace.hold({ listingId, quantity }).pipe(
        Effect.map(holdResult),
        Effect.mapError(toToolError)
      ),
    list_orders: () =>
      marketplace.listOrders.pipe(
        Effect.map((orders) => ({ count: orders.length, orders: orders.map(orderView) }))
      ),
    get_order: ({ id }) =>
      marketplace.getOrder(id).pipe(
        Effect.map(orderView),
        Effect.mapError(toToolError)
      )
  })
}))

export const OpenSeatsMcpTools = McpServer.toolkit(OpenSeatsToolkit).pipe(Layer.provide(ToolHandlersLive))

const bookingTools = McpServer.toolkit(Toolkit.make(SearchOpenSeats, GetListing, HoldSeat)).pipe(
  Layer.provide(ToolHandlersLive)
)

const connectorInstructions = [
  "Search NYC experiences with search_open_seats and inspect a result with get_listing.",
  "Only call hold_seat when the member asks to hold a particular listing and quantity.",
  "A hold reserves Open Seats inventory until the deadline. Give the member the returned payUrl.",
  "The member opens that link to continue to hosted staging checkout or confirm a free seat.",
  "A hold is not a merchant ticket. Prices are in US cents and points are estimates."
].join(" ")

const routes = (audience: "local" | "connector") => Layer.unwrap(Effect.gen(function*() {
  const config = yield* AppConfig
  return McpServer.layerHttp({
    name: mcpServerName,
    version: mcpServerVersion,
    instructions: audience === "connector" ? connectorInstructions : instructions,
    path: mcpPath,
    protocols: [
      McpProtocol.v2026_07_28,
      McpProtocol.v2025_11_25,
      McpProtocol.v2025_06_18,
      McpProtocol.v2025_03_26,
      McpProtocol.v2024_11_05
    ],
    allowedOrigins: audience === "connector" ? [] : [
      config.webOrigin,
      `http://localhost:${config.port}`,
      `http://127.0.0.1:${config.port}`
    ],
    registrations: audience === "connector" ? bookingTools : OpenSeatsMcpTools
  })
})).pipe(Layer.orDie, (server) => Layer.provide(Layer.empty, server))

export const McpLive = routes("local")
export const ConnectorMcpRoutes = routes("connector")
