/**
 * In-memory stand-ins for the services behind the HTTP surface and the MCP
 * server. `makeWorld()` returns one layer providing all of them, plus handles
 * the tests use to look at what was called and to change how the fakes behave.
 * State is plain mutable data, so a test can use it from outside the server's
 * own runtime.
 */
import {
  Activity,
  type ActivityInput,
  ActivityId,
  BiltAuthError,
  type BiltConnection,
  type BiltMcpError,
  BiltNotConnected,
  type BiltProfile,
  type BiltRateLimited,
  type ConciergeReply,
  IntentError,
  InvalidOrderState,
  Listing,
  type ListingFilter,
  ListingId,
  ListingNotFound,
  ListingUnavailable,
  LlmError,
  Member,
  MemberId,
  Order,
  OrderId,
  OrderNotFound,
  type OrderStatus,
  Watch,
  WatchId,
  WatchNotFound,
  type WatchRule
} from "@open-seats/domain"
import { ConfigProvider, DateTime, Effect, Layer, PubSub, Stream } from "effect"
import { ActivityFeed } from "../../src/ActivityFeed.ts"
import { Concierge } from "../../src/agent/Concierge.ts"
import { AppConfig } from "../../src/AppConfig.ts"
import { BiltMember } from "../../src/bilt/BiltMember.ts"
import { Marketplace, type OrderWithListing } from "../../src/core/Marketplace.ts"

/** "Now" for everything the fakes create. */
export const now = DateTime.makeUnsafe("2026-12-12T15:00:00.000Z")

export const potteryId = ListingId.make("lst-pottery")
export const comedyId = ListingId.make("lst-comedy")

const pottery = new Listing({
  id: potteryId,
  source: "partner",
  sourceName: "partner",
  sourceKey: "mud-club-2026-12-17",
  sourceUrl: "https://mudclub.example/classes/wheel",
  bookingUrl: "https://mudclub.example/classes/wheel/book",
  bookingKind: "partner_direct",
  merchantName: "Mud Club",
  title: "Wheel Throwing for Beginners",
  description: "Two hours at the wheel with an instructor. Clay and firing included.",
  category: "pottery",
  tags: ["beginner", "hands-on"],
  imageUrl: null,
  neighborhood: "Williamsburg",
  address: "12 Kiln St, Brooklyn",
  // Thursday 6:00 PM in New York.
  startsAt: DateTime.makeUnsafe("2026-12-17T23:00:00.000Z"),
  endsAt: DateTime.makeUnsafe("2026-12-18T01:00:00.000Z"),
  capacity: 10,
  seatsLeft: 4,
  listPriceCents: 8000,
  openSeatPriceCents: 4000,
  pointsPrice: 4000,
  discountPct: 50,
  status: "open",
  lastSeenAt: now,
  createdAt: now,
  updatedAt: now
})

const comedy = new Listing({
  id: comedyId,
  source: "scouted",
  sourceName: "eventbrite",
  sourceKey: "eb-991",
  sourceUrl: "https://eventbrite.example/e/991",
  bookingUrl: "https://eventbrite.example/e/991",
  bookingKind: "free_rsvp",
  merchantName: "The Cellar",
  title: "Late Show Stand-up",
  description: "Five comics, one hour.",
  category: "comedy",
  tags: [],
  imageUrl: null,
  neighborhood: "East Village",
  address: null,
  startsAt: DateTime.makeUnsafe("2026-12-13T02:30:00.000Z"),
  endsAt: null,
  capacity: null,
  seatsLeft: 0,
  listPriceCents: 0,
  openSeatPriceCents: 0,
  pointsPrice: 0,
  discountPct: 0,
  status: "sold_out",
  lastSeenAt: now,
  createdAt: now,
  updatedAt: now
})

const thursdayEvening: WatchRule = {
  summary: "Pottery or tufting, Thu Dec 17, 5-9pm",
  windows: [{
    startsAt: DateTime.makeUnsafe("2026-12-17T22:00:00.000Z"),
    endsAt: DateTime.makeUnsafe("2026-12-18T02:00:00.000Z")
  }],
  categories: ["pottery", "tufting"],
  keywords: [],
  neighborhoods: [],
  maxPoints: null,
  partySize: 1,
  autoHold: true
}

// ---- Marketplace -------------------------------------------------------------

const makeMarketplace = () => {
  const memberId = MemberId.make("mem-1")
  const state: {
    member: Member
    readonly listings: Map<ListingId, Listing>
    readonly watches: Map<WatchId, Watch>
    readonly orders: Map<OrderId, Order>
    /** Arguments the server passed in, for the tests to check. */
    readonly filters: Array<ListingFilter>
    readonly scans: Array<string | undefined>
    readonly checkouts: Array<{ readonly id: OrderId; readonly returnOrigin: string | undefined }>
    readonly holds: Array<{ readonly listingId: ListingId; readonly quantity: number | undefined }>
  } = {
    member: new Member({
      id: memberId,
      displayName: "Sam",
      email: null,
      phone: null,
      homeNeighborhood: "New York",
      interests: ["pottery"],
      createdAt: now,
      updatedAt: now
    }),
    listings: new Map([[potteryId, pottery], [comedyId, comedy]]),
    watches: new Map(),
    orders: new Map(),
    filters: [],
    scans: [],
    checkouts: [],
    holds: []
  }

  const findListing = (id: ListingId) => {
    const listing = state.listings.get(id)
    return listing === undefined ? Effect.fail(new ListingNotFound({ id })) : Effect.succeed(listing)
  }

  const findWatch = (id: WatchId) => {
    const watch = state.watches.get(id)
    return watch === undefined ? Effect.fail(new WatchNotFound({ id })) : Effect.succeed(watch)
  }

  const findOrder = (id: OrderId): Effect.Effect<OrderWithListing, OrderNotFound> => {
    const order = state.orders.get(id)
    const listing = order === undefined ? undefined : state.listings.get(order.listingId)
    return order === undefined || listing === undefined
      ? Effect.fail(new OrderNotFound({ id }))
      : Effect.succeed({ order, listing })
  }

  /** Moves an order to `to` when it is in one of `from`, else fails like the real marketplace. */
  const transition = (id: OrderId, action: string, from: ReadonlyArray<OrderStatus>, change: Partial<Order>) =>
    Effect.gen(function*() {
      const { listing, order } = yield* findOrder(id)
      if (!from.includes(order.status)) {
        return yield* new InvalidOrderState({ orderId: id, status: order.status, action })
      }
      const next = new Order({ ...order, ...change, updatedAt: now })
      state.orders.set(id, next)
      return { order: next, listing }
    })

  const storeWatch = (prompt: string, rule: WatchRule) => {
    const watch = new Watch({
      id: WatchId.make(`wat-${state.watches.size + 1}`),
      memberId,
      prompt,
      rule,
      status: "active",
      fulfilledOrderId: null,
      createdAt: now,
      updatedAt: now
    })
    state.watches.set(watch.id, watch)
    return watch
  }

  const service = Marketplace.of({
    currentMember: Effect.sync(() => state.member),
    updateMember: (update) =>
      Effect.sync(() => {
        state.member = new Member({
          ...state.member,
          ...(update.displayName !== undefined ? { displayName: update.displayName } : {}),
          ...(update.email !== undefined ? { email: update.email } : {}),
          ...(update.phone !== undefined ? { phone: update.phone } : {}),
          ...(update.homeNeighborhood !== undefined ? { homeNeighborhood: update.homeNeighborhood } : {}),
          ...(update.interests !== undefined ? { interests: update.interests } : {})
        })
        return state.member
      }),

    searchListings: (filter) =>
      Effect.sync(() => {
        state.filters.push(filter)
        const q = filter.q?.toLowerCase()
        const matches = [...state.listings.values()].filter((listing) =>
          listing.status === "open" &&
          (q === undefined || `${listing.title} ${listing.description}`.toLowerCase().includes(q)) &&
          (filter.category === undefined || listing.category === filter.category) &&
          (filter.neighborhood === undefined || listing.neighborhood === filter.neighborhood) &&
          (filter.maxPoints === undefined || listing.pointsPrice <= filter.maxPoints)
        )
        return filter.limit === undefined ? matches : matches.slice(0, filter.limit)
      }),
    getListing: findListing,
    upsertDrafts: () => Effect.succeed({ inserted: 0, updated: 0, listings: [] }),
    releaseSeats: (input) =>
      Effect.sync(() => {
        const listing = new Listing({
          id: ListingId.make(`lst-${state.listings.size + 1}`),
          source: "partner",
          sourceName: "partner",
          sourceKey: `${input.merchantName}:${input.title}`,
          sourceUrl: null,
          bookingUrl: null,
          bookingKind: "partner_direct",
          merchantName: input.merchantName,
          title: input.title,
          description: input.description,
          category: input.category,
          tags: [],
          imageUrl: input.imageUrl ?? null,
          neighborhood: input.neighborhood,
          address: input.address ?? null,
          startsAt: input.startsAt,
          endsAt: input.endsAt ?? null,
          capacity: input.capacity,
          seatsLeft: input.seatsLeft,
          listPriceCents: input.listPriceCents,
          openSeatPriceCents: Math.round(input.listPriceCents / 2),
          pointsPrice: Math.round(input.listPriceCents / 2),
          discountPct: 50,
          status: "open",
          lastSeenAt: now,
          createdAt: now,
          updatedAt: now
        })
        state.listings.set(listing.id, listing)
        return listing
      }),
    updateListing: (id, patch) =>
      Effect.map(findListing(id), (listing) => {
        const next = new Listing({
          ...listing,
          ...(patch.seatsLeft !== undefined ? { seatsLeft: patch.seatsLeft } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {})
        })
        state.listings.set(id, next)
        return next
      }),
    partnerListings: Effect.sync(() => [...state.listings.values()].filter((listing) => listing.source === "partner")),

    listWatches: Effect.sync(() => [...state.watches.values()]),
    createWatch: Effect.fnUntraced(function*(text) {
      // The real marketplace asks Claude; the fake needs a day of the week to be mentioned.
      if (text.includes("claude is down")) return yield* new LlmError({ message: "Claude did not answer" })
      if (!/mon|tue|wed|thu|fri|sat|sun|tonight|tomorrow/i.test(text)) {
        return yield* new IntentError({ message: "Tell me when you are free, e.g. Thursday 5-9pm." })
      }
      return storeWatch(text, thursdayEvening)
    }),
    createWatchFromRule: (prompt, rule) => Effect.sync(() => storeWatch(prompt, rule)),
    setWatchStatus: (id, status) =>
      Effect.map(findWatch(id), (watch) => {
        const next = new Watch({ ...watch, status })
        state.watches.set(id, next)
        return next
      }),

    listOrders: Effect.sync(() =>
      [...state.orders.values()].flatMap((order) => {
        const listing = state.listings.get(order.listingId)
        return listing === undefined ? [] : [{ order, listing }]
      })
    ),
    getOrder: findOrder,
    hold: (input) =>
      Effect.gen(function*() {
        state.holds.push({ listingId: input.listingId, quantity: input.quantity })
        const listing = yield* findListing(input.listingId)
        const quantity = input.quantity ?? 1
        if (listing.status !== "open" || (listing.seatsLeft !== null && listing.seatsLeft < quantity)) {
          return yield* new ListingUnavailable({ id: listing.id, reason: "There are no seats left." })
        }
        const order = new Order({
          id: OrderId.make(`ord-${state.orders.size + 1}`),
          memberId,
          listingId: listing.id,
          watchId: input.watchId ?? null,
          quantity,
          status: "held",
          holdExpiresAt: DateTime.add(now, { minutes: 10 }),
          amountCents: listing.openSeatPriceCents * quantity,
          pointsPrice: listing.pointsPrice * quantity,
          checkoutSessionId: null,
          checkoutPaymentId: null,
          booking: null,
          failureReason: null,
          createdAt: now,
          updatedAt: now
        })
        state.orders.set(order.id, order)
        return { order, listing }
      }),
    startCheckout: (id, options) =>
      Effect.gen(function*() {
        state.checkouts.push({ id, returnOrigin: options?.returnOrigin })
        const { order } = yield* transition(id, "checkout", ["held", "checkout_open"], {
          status: "checkout_open",
          checkoutSessionId: "cs_test_1"
        })
        return {
          order,
          launchUrl: "https://staging.biltrewards.com/checkout/cs_test_1#launchCode=abc",
          launchExpiresAt: DateTime.add(now, { minutes: 5 })
        }
      }),
    confirmPayment: (id) =>
      transition(id, "confirm", ["checkout_open"], {
        status: "confirmed",
        checkoutPaymentId: "pay_test_1",
        booking: {
          mode: "dry_run",
          outcome: "dry_run_complete",
          browserSessionId: "bs_1",
          watchUrl: null,
          replayUrl: null,
          confirmationCode: null,
          summary: "Filled in the form and stopped before the final Register click.",
          screenshotPath: "screenshots/ord-1.png",
          steps: [{ at: now, text: "Opened the booking page" }]
        }
      }),
    cancelOrder: (id) => transition(id, "cancel", ["held", "checkout_open"], { status: "cancelled" }),
    retryBooking: (id) => transition(id, "retry booking", ["needs_attention"], { status: "booking" }),

    runMatcher: Effect.succeed({ matches: 0, holds: 0 }),
    startScan: (source) =>
      Effect.sync(() => {
        state.scans.push(source)
      }),
    scoutSources: Effect.succeed([{
      name: "eventbrite",
      description: "Events on Eventbrite with tickets still on sale",
      lastScanAt: now,
      lastFound: 3,
      lastError: null
    }])
  })

  return { service, state }
}

// ---- BiltMember --------------------------------------------------------------

export const biltProfile: BiltProfile = {
  displayName: "Sam Rivera",
  pointsBalance: 48250,
  statusTier: "Gold",
  biltCashCents: 1500,
  homeNeighborhood: "Williamsburg",
  homeCity: "Brooklyn",
  fetchedAt: now
}

const makeBilt = () => {
  const state: {
    connected: boolean
    /** What `profile()` answers with once connected. */
    profile: Effect.Effect<BiltProfile, BiltMcpError | BiltRateLimited>
    readonly signIns: Array<{ readonly code: string; readonly state: string }>
    readonly profileCalls: Array<{ readonly refresh: boolean }>
  } = {
    connected: false,
    profile: Effect.succeed(biltProfile),
    signIns: [],
    profileCalls: []
  }

  const connection = (): BiltConnection => ({
    connected: state.connected,
    accessTokenExpiresAt: state.connected ? DateTime.add(now, { minutes: 15 }) : null,
    refreshTokenExpiresAt: state.connected ? DateTime.add(now, { days: 5 }) : null,
    toolCount: state.connected ? 2 : null
  })

  const whenConnected = Effect.fnUntraced(function*<A, E>(effect: Effect.Effect<A, E>) {
    if (!state.connected) return yield* new BiltNotConnected({ message: "Connect your Bilt account first." })
    return yield* effect
  })

  const service = BiltMember.of({
    beginSignIn: Effect.succeed({
      authorizationUrl: "https://www.bilt.com/realms/BILT/protocol/openid-connect/auth?client_id=hackathon-connector"
    }),
    completeSignIn: Effect.fnUntraced(function*(input) {
      state.signIns.push(input)
      if (input.code === "bad-code") {
        return yield* new BiltAuthError({ message: "Bilt did not accept the sign-in code." })
      }
      state.connected = true
      return connection()
    }),
    connection: Effect.sync(connection),
    disconnect: Effect.sync(() => {
      state.connected = false
      return connection()
    }),
    listTools: whenConnected(Effect.succeed([
      { name: "get_points_balance", description: "The member's points", mutates: false },
      { name: "freeze_bilt_card", description: null, mutates: true }
    ])),
    callTool: () => whenConnected(Effect.succeed({ isError: false, text: "", data: null })),
    profile: (options) =>
      whenConnected(Effect.suspend(() => {
        state.profileCalls.push({ refresh: options?.refresh === true })
        return state.profile
      }))
  })

  return { service, state }
}

// ---- ActivityFeed ------------------------------------------------------------

const makeFeed = () => {
  const pubsub = Effect.runSync(PubSub.unbounded<Activity>())
  const state: {
    readonly entries: Array<Activity>
    /** How many consumers of `stream` are subscribed right now. */
    subscribers: number
  } = { entries: [], subscribers: 0 }

  const publish = (input: ActivityInput) =>
    Effect.gen(function*() {
      const activity = new Activity({
        id: ActivityId.make(`act-${state.entries.length + 1}`),
        memberId: input.memberId ?? null,
        kind: input.kind,
        message: input.message,
        orderId: input.orderId ?? null,
        listingId: input.listingId ?? null,
        watchId: input.watchId ?? null,
        data: input.data ?? null,
        createdAt: now
      })
      state.entries.push(activity)
      yield* PubSub.publish(pubsub, activity)
      return activity
    })

  const service = ActivityFeed.of({
    publish,
    recent: (options) => Effect.sync(() => state.entries.slice(-(options?.limit ?? 50)).reverse()),
    stream: Stream.unwrap(Effect.gen(function*() {
      const subscription = yield* PubSub.subscribe(pubsub)
      state.subscribers += 1
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          state.subscribers -= 1
        })
      )
      return Stream.fromSubscription(subscription)
    }))
  })

  return { service, state, publish }
}

// ---- Concierge ---------------------------------------------------------------

const makeConcierge = () =>
  Concierge.of({
    chat: Effect.fnUntraced(function*({ messages }) {
      const last = messages.at(-1)?.content ?? ""
      if (last.includes("claude is down")) return yield* new LlmError({ message: "Claude did not answer" })
      const reply: ConciergeReply = {
        reply: `I found a pottery class for "${last}".`,
        actions: [{ kind: "listings", listingIds: [potteryId], watchId: null, orderId: null }]
      }
      return reply
    })
  })

// ---- AppConfig ---------------------------------------------------------------

/** The real `AppConfig.layer`, reading these variables instead of the process environment. */
export const appConfigLayer = (env: Record<string, string>) =>
  AppConfig.layer.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env))),
    Layer.orDie
  )

export const testEnv = {
  PORT: "45454",
  WEB_ORIGIN: "http://localhost:5173",
  ANTHROPIC_API_KEY: "test-anthropic-key",
  BILT_CHECKOUT_CLIENT_SECRET: "test-checkout-secret"
  // STRING_API_KEY is left out on purpose: `system.config` must report it as not configured.
}

// ---- the world ---------------------------------------------------------------

export const makeWorld = (options?: { readonly env?: Record<string, string> }) => {
  const marketplace = makeMarketplace()
  const bilt = makeBilt()
  const feed = makeFeed()
  const layer = Layer.mergeAll(
    Layer.succeed(Marketplace, marketplace.service),
    Layer.succeed(BiltMember, bilt.service),
    Layer.succeed(ActivityFeed, feed.service),
    Layer.succeed(Concierge, makeConcierge()),
    appConfigLayer({ ...testEnv, ...options?.env })
  )
  return { layer, marketplace: marketplace.state, bilt: bilt.state, feed }
}
export type World = ReturnType<typeof makeWorld>
