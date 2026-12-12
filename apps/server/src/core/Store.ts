import { DateTime, Effect, Option, Schema } from "effect"
import { SqlClient, SqlError, SqlModel, SqlSchema } from "effect/sql"
import {
  Listing,
  type ListingId,
  type ListingStatus,
  Member,
  Order,
  type OrderId,
  type OrderStatus,
  Watch,
  type WatchId
} from "@open-seats/domain"

/** One Bilt Checkout session opened (or about to be opened) for an order. */
export const CheckoutAttempt = Schema.Struct({
  orderId: Schema.String,
  attempt: Schema.Int,
  /** The `orderId` Bilt sees: our order id for attempt 0, "<orderId>-r<n>" afterwards. */
  biltOrderId: Schema.String,
  idempotencyKey: Schema.String,
  /** The web origin the redirects point at. Part of the request body, so a replay must reuse it. */
  origin: Schema.String,
  sessionId: Schema.NullOr(Schema.String),
  createdAt: Schema.DateTimeUtcFromString
})
export type CheckoutAttempt = typeof CheckoutAttempt.Type

/** Orders in these states are keeping seats away from other members. */
export const seatHoldingStatuses: ReadonlyArray<OrderStatus> = ["held", "checkout_open", "paid", "booking", "needs_attention", "confirmed"]

const Count = Schema.Struct({ count: Schema.Int })
const ListingRef = Schema.Struct({ listingId: Schema.String })

type ListingChange = Partial<Omit<typeof Listing.update.Type, "id" | "updatedAt">>
type OrderChange = Partial<Omit<typeof Order.update.Type, "id" | "updatedAt">>
type WatchChange = Partial<Omit<typeof Watch.update.Type, "id" | "updatedAt">>
type MemberChange = Partial<Omit<typeof Member.update.Type, "id" | "updatedAt">>

/**
 * All SQL the marketplace runs. Every method dies on SQL or row-decoding
 * failures (they are bugs or a broken database, not domain errors), so the
 * callers only deal with domain errors.
 */
export const makeStore = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  const members = yield* SqlModel.makeRepository(Member, {
    tableName: "members",
    spanPrefix: "Members",
    idColumn: "id"
  })
  const listings = yield* SqlModel.makeRepository(Listing, {
    tableName: "listings",
    spanPrefix: "Listings",
    idColumn: "id"
  })
  const watches = yield* SqlModel.makeRepository(Watch, {
    tableName: "watches",
    spanPrefix: "Watches",
    idColumn: "id"
  })
  const orders = yield* SqlModel.makeRepository(Order, {
    tableName: "orders",
    spanPrefix: "Orders",
    idColumn: "id"
  })

  const iso = (instant: DateTime.Utc): string => DateTime.formatIso(instant)

  /**
   * Runs the effect in one SQLite transaction (rolled back if it fails). The
   * transaction holds the only connection, so read-check-write sequences inside
   * it cannot interleave with other fibers. Never call a vendor from inside.
   */
  const transaction = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    sql.withTransaction(effect).pipe(
      Effect.catch((error) => SqlError.isSqlError(error) ? Effect.die(error) : Effect.fail(error))
    )

  // ---- members ----

  const selectFirstMember = SqlSchema.findOneOption({
    Request: Schema.Void,
    Result: Member,
    execute: () => sql`SELECT * FROM members ORDER BY createdAt, rowid LIMIT 1`
  })
  const firstMember = selectFirstMember().pipe(Effect.orDie)

  const insertMember = (input: typeof Member.insert["~type.make.in"]) =>
    Member.insert.makeEffect(input).pipe(Effect.flatMap(members.insert), Effect.orDie)

  const updateMember = (member: Member, change: MemberChange) => {
    const { createdAt: _createdAt, updatedAt: _updatedAt, ...current } = member
    return Member.update.makeEffect({ ...current, ...change }).pipe(Effect.flatMap(members.update), Effect.orDie)
  }

  // ---- listings ----

  const findListing = (id: ListingId) => listings.findById(id).pipe(Effect.catchNoSuchElement, Effect.orDie)

  const selectListingBySource = SqlSchema.findOneOption({
    Request: Schema.Struct({ sourceName: Schema.String, sourceKey: Schema.String }),
    Result: Listing,
    execute: ({ sourceKey, sourceName }) =>
      sql`SELECT * FROM listings WHERE sourceName = ${sourceName} AND sourceKey = ${sourceKey}`
  })
  const findListingBySource = (sourceName: string, sourceKey: string) =>
    selectListingBySource({ sourceName, sourceKey }).pipe(Effect.orDie)

  const insertListing = (input: typeof Listing.insert["~type.make.in"]) =>
    Listing.insert.makeEffect(input).pipe(Effect.flatMap(listings.insert), Effect.orDie)

  const updateListing = (listing: Listing, change: ListingChange) => {
    const { createdAt: _createdAt, updatedAt: _updatedAt, ...current } = listing
    return Listing.update.makeEffect({ ...current, ...change }).pipe(Effect.flatMap(listings.update), Effect.orDie)
  }

  const selectListingsByStatus = SqlSchema.findAll({
    Request: Schema.String,
    Result: Listing,
    execute: (status) => sql`SELECT * FROM listings WHERE status = ${status} ORDER BY startsAt, rowid`
  })
  /** Listings in one status, soonest first. */
  const listingsByStatus = (status: ListingStatus) => selectListingsByStatus(status).pipe(Effect.orDie)

  const selectOpenUpcoming = SqlSchema.findAll({
    Request: Schema.String,
    Result: Listing,
    execute: (now) => sql`SELECT * FROM listings WHERE status = 'open' AND startsAt > ${now} ORDER BY startsAt, rowid`
  })
  /** Open listings that have not started, soonest first. */
  const openUpcomingListings = (now: DateTime.Utc) => selectOpenUpcoming(iso(now)).pipe(Effect.orDie)

  const selectPartnerListings = SqlSchema.findAll({
    Request: Schema.Void,
    Result: Listing,
    execute: () => sql`SELECT * FROM listings WHERE source = 'partner' ORDER BY startsAt, rowid`
  })
  const partnerListings = selectPartnerListings().pipe(Effect.orDie)

  const selectUpcomingPartnerCount = SqlSchema.findOne({
    Request: Schema.String,
    Result: Count,
    execute: (now) =>
      sql`SELECT COUNT(*) AS count FROM listings WHERE source = 'partner' AND status = 'open' AND startsAt > ${now}`
  })
  const countOpenUpcomingPartnerListings = (now: DateTime.Utc) =>
    selectUpcomingPartnerCount(iso(now)).pipe(Effect.map((row) => row.count), Effect.orDie)

  // ---- watches ----

  const findWatch = (id: WatchId) => watches.findById(id).pipe(Effect.catchNoSuchElement, Effect.orDie)

  const insertWatch = (input: typeof Watch.insert["~type.make.in"]) =>
    Watch.insert.makeEffect(input).pipe(Effect.flatMap(watches.insert), Effect.orDie)

  const updateWatch = (watch: Watch, change: WatchChange) => {
    const { createdAt: _createdAt, updatedAt: _updatedAt, ...current } = watch
    return Watch.update.makeEffect({ ...current, ...change }).pipe(Effect.flatMap(watches.update), Effect.orDie)
  }

  const selectWatches = SqlSchema.findAll({
    Request: Schema.Void,
    Result: Watch,
    execute: () => sql`SELECT * FROM watches ORDER BY createdAt DESC, rowid DESC`
  })
  /** Every watch, newest first. */
  const allWatches = selectWatches().pipe(Effect.orDie)

  const selectWatchesByStatus = SqlSchema.findAll({
    Request: Schema.String,
    Result: Watch,
    execute: (status) => sql`SELECT * FROM watches WHERE status = ${status} ORDER BY createdAt, rowid`
  })
  /** Watches in one status, oldest first (first come, first served). */
  const watchesByStatus = (status: Watch["status"]) => selectWatchesByStatus(status).pipe(Effect.orDie)

  const selectAnnounced = SqlSchema.findAll({
    Request: Schema.String,
    Result: ListingRef,
    execute: (watchId) => sql`SELECT listingId FROM watch_matches WHERE watchId = ${watchId}`
  })
  /** Listings this watch has already told the member about. */
  const announcedListingIds = (watchId: WatchId) =>
    selectAnnounced(watchId).pipe(
      Effect.map((rows): ReadonlySet<string> => new Set(rows.map((row) => row.listingId))),
      Effect.orDie
    )

  const markAnnounced = (watchId: WatchId, listingId: ListingId, now: DateTime.Utc) =>
    sql`INSERT OR IGNORE INTO watch_matches (watchId, listingId, createdAt) VALUES (${watchId}, ${listingId}, ${
      iso(now)
    })`.pipe(Effect.asVoid, Effect.orDie)

  // ---- orders ----

  const findOrder = (id: OrderId) => orders.findById(id).pipe(Effect.catchNoSuchElement, Effect.orDie)

  const insertOrder = (input: typeof Order.insert["~type.make.in"]) =>
    Order.insert.makeEffect(input).pipe(Effect.flatMap(orders.insert), Effect.orDie)

  const updateOrder = (order: Order, change: OrderChange) => {
    const { createdAt: _createdAt, updatedAt: _updatedAt, ...current } = order
    return Order.update.makeEffect({ ...current, ...change }).pipe(Effect.flatMap(orders.update), Effect.orDie)
  }

  /**
   * Moves an order to a new state only if it is still in one of `from`,
   * atomically. `none` means it was not (or does not exist), and nothing changed.
   */
  const transitionOrder = (
    id: OrderId,
    from: ReadonlyArray<OrderStatus>,
    change: (current: Order) => OrderChange
  ) =>
    transaction(
      Effect.gen(function*() {
        const current = yield* findOrder(id)
        if (Option.isNone(current) || !from.includes(current.value.status)) {
          return Option.none<Order>()
        }
        return Option.some(yield* updateOrder(current.value, change(current.value)))
      })
    )

  /** Rewrites part of an order whatever its state, re-reading it first so concurrent writers do not clobber each other. */
  const patchOrder = (id: OrderId, change: (current: Order) => OrderChange) =>
    transaction(
      Effect.gen(function*() {
        const current = yield* findOrder(id)
        if (Option.isNone(current)) return Option.none<Order>()
        return Option.some(yield* updateOrder(current.value, change(current.value)))
      })
    )

  const selectOrders = SqlSchema.findAll({
    Request: Schema.Void,
    Result: Order,
    execute: () => sql`SELECT * FROM orders ORDER BY createdAt DESC, rowid DESC`
  })
  /** Every order, newest first. */
  const allOrders = selectOrders().pipe(Effect.orDie)

  const selectOrdersByStatus = SqlSchema.findAll({
    Request: Schema.String,
    Result: Order,
    execute: (status) => sql`SELECT * FROM orders WHERE status = ${status} ORDER BY createdAt, rowid`
  })
  const ordersByStatus = (status: OrderStatus) => selectOrdersByStatus(status).pipe(Effect.orDie)

  const selectOverdueHolds = SqlSchema.findAll({
    Request: Schema.String,
    Result: Order,
    execute: (now) =>
      sql`SELECT * FROM orders WHERE status IN ('held', 'checkout_open') AND holdExpiresAt <= ${now} ORDER BY holdExpiresAt, rowid`
  })
  /** `held` and `checkout_open` orders whose hold has run out. */
  const overdueHolds = (now: DateTime.Utc) => selectOverdueHolds(iso(now)).pipe(Effect.orDie)

  const selectSeatsHeld = SqlSchema.findOne({
    Request: Schema.String,
    Result: Count,
    execute: (listingId) =>
      sql`SELECT COALESCE(SUM(quantity), 0) AS count FROM orders WHERE listingId = ${listingId} AND ${
        sql.in("status", seatHoldingStatuses)
      }`
  })
  /** Seats allocated to holds, unfinished orders and completed reservations. */
  const seatsHeld = (listingId: ListingId) =>
    selectSeatsHeld(listingId).pipe(Effect.map((row) => row.count), Effect.orDie)

  const selectWatchOrderListings = SqlSchema.findAll({
    Request: Schema.String,
    Result: ListingRef,
    execute: (watchId) => sql`SELECT DISTINCT listingId FROM orders WHERE watchId = ${watchId}`
  })
  /** Listings a watch already produced an order for (in any state). */
  const orderedListingIds = (watchId: WatchId) =>
    selectWatchOrderListings(watchId).pipe(
      Effect.map((rows): ReadonlySet<string> => new Set(rows.map((row) => row.listingId))),
      Effect.orDie
    )

  // ---- checkout attempts ----

  const selectCheckoutAttempts = SqlSchema.findAll({
    Request: Schema.String,
    Result: CheckoutAttempt,
    execute: (orderId) => sql`SELECT * FROM checkout_attempts WHERE orderId = ${orderId} ORDER BY attempt`
  })
  /** The Bilt sessions opened for an order, oldest first. */
  const checkoutAttempts = (orderId: OrderId) => selectCheckoutAttempts(orderId).pipe(Effect.orDie)

  const insertCheckoutAttempt = Effect.fnUntraced(function*(
    input: Omit<CheckoutAttempt, "createdAt" | "sessionId">
  ) {
    const attempt: CheckoutAttempt = { ...input, sessionId: null, createdAt: yield* DateTime.now }
    const row = yield* Schema.encodeEffect(CheckoutAttempt)(attempt)
    yield* sql`INSERT INTO checkout_attempts ${sql.insert(row)}`
    return attempt
  }, Effect.orDie)

  const setCheckoutAttemptSession = (orderId: OrderId, attempt: number, sessionId: string) =>
    sql`UPDATE checkout_attempts SET sessionId = ${sessionId} WHERE orderId = ${orderId} AND attempt = ${attempt}`.pipe(
      Effect.asVoid,
      Effect.orDie
    )

  const saveSupply = (id: ListingId, seats: number | null) =>
    sql`INSERT INTO listing_supply (listingId,seats) VALUES (${id},${seats})
        ON CONFLICT(listingId) DO UPDATE SET seats = excluded.seats`.pipe(Effect.asVoid, Effect.orDie)
  const selectSupply = SqlSchema.findOneOption({
    Request: Schema.String,
    Result: Schema.Struct({ seats: Schema.NullOr(Schema.Int) }),
    execute: (id) => sql`SELECT seats FROM listing_supply WHERE listingId = ${id}`
  })
  const supply = (id: ListingId) => selectSupply(id).pipe(Effect.orDie)
  return {
    deleteUnusedAttempt: (orderId: OrderId, attempt: number) =>
      sql`DELETE FROM checkout_attempts WHERE orderId = ${orderId} AND attempt = ${attempt} AND sessionId IS NULL`.pipe(Effect.asVoid, Effect.orDie),
    supply,
    saveSupply,
    transaction,
    firstMember,
    insertMember,
    updateMember,
    findListing,
    findListingBySource,
    insertListing,
    updateListing,
    listingsByStatus,
    openUpcomingListings,
    partnerListings,
    countOpenUpcomingPartnerListings,
    findWatch,
    insertWatch,
    updateWatch,
    allWatches,
    watchesByStatus,
    announcedListingIds,
    markAnnounced,
    findOrder,
    insertOrder,
    updateOrder,
    transitionOrder,
    patchOrder,
    allOrders,
    ordersByStatus,
    overdueHolds,
    seatsHeld,
    orderedListingIds,
    checkoutAttempts,
    insertCheckoutAttempt,
    setCheckoutAttemptSession
  } as const
})

export type Store = Effect.Success<typeof makeStore>
