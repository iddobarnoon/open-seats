import { createHash } from "node:crypto"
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

export const CheckoutAttempt = Schema.Struct({
  orderId: Schema.String,
  attempt: Schema.Int,
  biltOrderId: Schema.String,
  idempotencyKey: Schema.String,
  origin: Schema.String,
  sessionId: Schema.NullOr(Schema.String),
  createdAt: Schema.DateTimeUtcFromString
})
export type CheckoutAttempt = typeof CheckoutAttempt.Type

export const seatHoldingStatuses: ReadonlyArray<OrderStatus> = ["held", "checkout_open", "paid", "booking", "needs_attention", "confirmed"]

const Count = Schema.Struct({ count: Schema.Int })
const ListingRef = Schema.Struct({ listingId: Schema.String })

type ListingChange = Partial<Omit<typeof Listing.update.Type, "id" | "updatedAt">>
type OrderChange = Partial<Omit<typeof Order.update.Type, "id" | "updatedAt">>
type WatchChange = Partial<Omit<typeof Watch.update.Type, "id" | "updatedAt">>
type MemberChange = Partial<Omit<typeof Member.update.Type, "id" | "updatedAt">>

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

  const transaction = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    sql.withTransaction(effect).pipe(
      Effect.catch((error) => SqlError.isSqlError(error) ? Effect.die(error) : Effect.fail(error))
    )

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
  const listingsByStatus = (status: ListingStatus) => selectListingsByStatus(status).pipe(Effect.orDie)

  const selectOpenUpcoming = SqlSchema.findAll({
    Request: Schema.String,
    Result: Listing,
    execute: (now) => sql`SELECT * FROM listings WHERE status = 'open' AND startsAt > ${now} ORDER BY startsAt, rowid`
  })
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
  const allWatches = selectWatches().pipe(Effect.orDie)

  const selectWatchesByStatus = SqlSchema.findAll({
    Request: Schema.String,
    Result: Watch,
    execute: (status) => sql`SELECT * FROM watches WHERE status = ${status} ORDER BY createdAt, rowid`
  })
  const watchesByStatus = (status: Watch["status"]) => selectWatchesByStatus(status).pipe(Effect.orDie)

  const selectAnnounced = SqlSchema.findAll({
    Request: Schema.String,
    Result: ListingRef,
    execute: (watchId) => sql`SELECT listingId FROM watch_matches WHERE watchId = ${watchId}`
  })
  const announcedListingIds = (watchId: WatchId) =>
    selectAnnounced(watchId).pipe(
      Effect.map((rows): ReadonlySet<string> => new Set(rows.map((row) => row.listingId))),
      Effect.orDie
    )

  const markAnnounced = (watchId: WatchId, listingId: ListingId, now: DateTime.Utc) =>
    sql`INSERT OR IGNORE INTO watch_matches (watchId, listingId, createdAt) VALUES (${watchId}, ${listingId}, ${
      iso(now)
    })`.pipe(Effect.asVoid, Effect.orDie)

  const findOrder = (id: OrderId) => orders.findById(id).pipe(Effect.catchNoSuchElement, Effect.orDie)

  const insertOrder = (input: typeof Order.insert["~type.make.in"]) =>
    Order.insert.makeEffect(input).pipe(Effect.flatMap(orders.insert), Effect.orDie)

  const updateOrder = (order: Order, change: OrderChange) => {
    const { createdAt: _createdAt, updatedAt: _updatedAt, ...current } = order
    return Order.update.makeEffect({ ...current, ...change }).pipe(Effect.flatMap(orders.update), Effect.orDie)
  }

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
  const overdueHolds = (now: DateTime.Utc) => selectOverdueHolds(iso(now)).pipe(Effect.orDie)

  const selectSeatsHeld = SqlSchema.findOne({
    Request: Schema.String,
    Result: Count,
    execute: (listingId) =>
      sql`SELECT COALESCE(SUM(quantity), 0) AS count FROM orders WHERE listingId = ${listingId} AND ${
        sql.in("status", seatHoldingStatuses)
      }`
  })
  const seatsHeld = (listingId: ListingId) =>
    selectSeatsHeld(listingId).pipe(Effect.map((row) => row.count), Effect.orDie)

  const selectWatchOrderListings = SqlSchema.findAll({
    Request: Schema.String,
    Result: ListingRef,
    execute: (watchId) => sql`SELECT DISTINCT listingId FROM orders WHERE watchId = ${watchId}`
  })
  const orderedListingIds = (watchId: WatchId) =>
    selectWatchOrderListings(watchId).pipe(
      Effect.map((rows): ReadonlySet<string> => new Set(rows.map((row) => row.listingId))),
      Effect.orDie
    )

  const selectCheckoutAttempts = SqlSchema.findAll({
    Request: Schema.String,
    Result: CheckoutAttempt,
    execute: (orderId) => sql`SELECT * FROM checkout_attempts WHERE orderId = ${orderId} ORDER BY attempt`
  })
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

  const bookingLimit = (id: ListingId) =>
    sql<{ max: number }>`SELECT p.max_per_booking AS max FROM partner_setup p
      JOIN class_session c ON c.studio_id = p.studio_id JOIN listing l ON l.session_id = c.id
      WHERE l.id = ${id}`.pipe(Effect.map(rows => rows[0]?.max ?? Infinity), Effect.orDie)

  // Partner reports count a booking per seat. Only the successful transition
  // to confirmed writes these rows, in the same transaction as the order.
  const recordPartnerSale = Effect.fn("Store.recordPartnerSale")(function*(order: Order) {
    const [release] = yield* sql<{ studioId: string; sessionId: string }>`
      SELECT c.studio_id AS studioId, c.id AS sessionId FROM class_session c
      JOIN listing l ON l.session_id = c.id WHERE l.id = ${order.listingId}`
    if (!release) return yield* Effect.die(new Error("Partner release missing for confirmed order"))
    const ref = createHash("sha256").update(release.studioId + ":" + order.memberId).digest("hex").slice(0, 16)
    const unit = order.amountCents / order.quantity / 100
    const now = iso(yield* DateTime.now)
    for (let i = 0; i < order.quantity; i++) {
      yield* sql`INSERT INTO booking(id, listing_id, studio_id, member_ref, price_paid, paid_with, points_used,
        bilt_cash_used, card_usd, is_new_customer, checkout_session_id, checkout_mode, created_at)
        VALUES (${order.id + ":" + i}, ${order.listingId}, ${release.studioId}, ${ref}, ${unit}, 'card', 0, 0, ${unit},
          NOT EXISTS (SELECT 1 FROM booking WHERE studio_id = ${release.studioId} AND member_ref = ${ref}),
          ${order.checkoutSessionId}, ${order.checkoutSessionId ? "bilt-staging" : "free"}, ${now})`
    }
    yield* sql`UPDATE listing SET seats = seats - ${order.quantity},
      status = CASE WHEN seats = ${order.quantity} THEN 'sold-out' ELSE 'live' END WHERE id = ${order.listingId}`
    yield* sql`UPDATE class_session SET booked = booked + ${order.quantity} WHERE id = ${release.sessionId}`
  }, Effect.orDie)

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
    bookingLimit,
    recordPartnerSale,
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
