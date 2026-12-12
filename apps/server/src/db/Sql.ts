import { SqliteClient, SqliteMigrator } from "@effect/sql-sqlite-node"
import { Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import * as Fs from "node:fs"
import * as Path from "node:path"
import { AppConfig } from "../AppConfig.ts"

/**
 * Column names are the model field names (camelCase), so `SELECT *` rows decode
 * straight into the `Model.Class` schemas in `@open-seats/domain`. Timestamps
 * are UTC ISO strings (fixed width, so they sort and compare as text); JSON
 * fields are text.
 */
const migrations = SqliteMigrator.fromRecord({
  "0001_initial": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient

    yield* sql`
      CREATE TABLE members (
        id TEXT PRIMARY KEY,
        displayName TEXT NOT NULL,
        email TEXT,
        phone TEXT,
        homeNeighborhood TEXT NOT NULL,
        interests TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `

    yield* sql`
      CREATE TABLE listings (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        sourceName TEXT NOT NULL,
        sourceKey TEXT NOT NULL,
        sourceUrl TEXT,
        bookingUrl TEXT,
        bookingKind TEXT NOT NULL,
        merchantName TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        tags TEXT NOT NULL,
        imageUrl TEXT,
        neighborhood TEXT NOT NULL,
        address TEXT,
        startsAt TEXT NOT NULL,
        endsAt TEXT,
        capacity INTEGER,
        seatsLeft INTEGER,
        listPriceCents INTEGER NOT NULL,
        openSeatPriceCents INTEGER NOT NULL,
        pointsPrice INTEGER NOT NULL,
        discountPct INTEGER NOT NULL,
        status TEXT NOT NULL,
        lastSeenAt TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        UNIQUE (sourceName, sourceKey)
      )
    `
    yield* sql`CREATE INDEX listings_status_startsAt ON listings (status, startsAt)`

    yield* sql`
      CREATE TABLE watches (
        id TEXT PRIMARY KEY,
        memberId TEXT NOT NULL,
        prompt TEXT NOT NULL,
        rule TEXT NOT NULL,
        status TEXT NOT NULL,
        fulfilledOrderId TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `
    yield* sql`CREATE INDEX watches_status ON watches (status)`

    // One row per (watch, listing) the member was already told about, so a
    // notify-only watch never announces the same listing twice.
    yield* sql`
      CREATE TABLE watch_matches (
        watchId TEXT NOT NULL,
        listingId TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        PRIMARY KEY (watchId, listingId)
      )
    `

    yield* sql`
      CREATE TABLE orders (
        id TEXT PRIMARY KEY,
        memberId TEXT NOT NULL,
        listingId TEXT NOT NULL,
        watchId TEXT,
        quantity INTEGER NOT NULL,
        status TEXT NOT NULL,
        holdExpiresAt TEXT NOT NULL,
        amountCents INTEGER NOT NULL,
        pointsPrice INTEGER NOT NULL,
        checkoutSessionId TEXT,
        checkoutPaymentId TEXT,
        booking TEXT NOT NULL,
        failureReason TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `
    yield* sql`CREATE INDEX orders_status ON orders (status, holdExpiresAt)`
    yield* sql`CREATE INDEX orders_watch ON orders (watchId, listingId)`

    // Every Bilt Checkout session opened for an order. Attempt 0 uses our order
    // id as the Bilt orderId and idempotency key; later attempts use
    // "<orderId>-r<n>". `origin` is part of the request body (the redirects),
    // so a replay must reuse it.
    yield* sql`
      CREATE TABLE checkout_attempts (
        orderId TEXT NOT NULL,
        attempt INTEGER NOT NULL,
        biltOrderId TEXT NOT NULL,
        idempotencyKey TEXT NOT NULL,
        origin TEXT NOT NULL,
        sessionId TEXT,
        createdAt TEXT NOT NULL,
        PRIMARY KEY (orderId, attempt)
      )
    `

    yield* sql`
      CREATE TABLE activities (
        id TEXT PRIMARY KEY,
        memberId TEXT,
        kind TEXT NOT NULL,
        message TEXT NOT NULL,
        orderId TEXT,
        listingId TEXT,
        watchId TEXT,
        data TEXT NOT NULL,
        createdAt TEXT NOT NULL
      )
    `

    yield* sql`
      CREATE TABLE key_value (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `
  }),
  "0002_listing_supply": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    yield* sql`CREATE TABLE listing_supply (listingId TEXT PRIMARY KEY, seats INTEGER)`
  })
})

const MigratorLive = SqliteMigrator.layer({ loader: migrations })

const databaseFile = "open-seats.db"

const ClientLive = Layer.unwrap(
  Effect.gen(function*() {
    const config = yield* AppConfig
    yield* Effect.try(() => Fs.mkdirSync(config.dataDir, { recursive: true }))
    const filename = Path.join(config.dataDir, databaseFile)
    // The client switches to WAL itself. On a filesystem where that fails
    // (some network drives), fall back to the default rollback journal.
    return SqliteClient.layer({ filename }).pipe(
      Layer.catchTag("SqlError", (error) =>
        Layer.unwrap(
          Effect.logWarning("SQLite: WAL mode is not available, using the default journal", error).pipe(
            Effect.as(SqliteClient.layer({ filename, disableWAL: true }))
          )
        ))
    )
  })
)

/**
 * The SQLite database at `${AppConfig.dataDir}/open-seats.db` (the folder is
 * created if missing), in WAL mode when the filesystem supports it, with every
 * migration applied before anything can use the client. Failing to open or
 * migrate the database is fatal, so it is a defect, not a typed error.
 */
export const SqlLive: Layer.Layer<SqlClient.SqlClient, never, AppConfig> = MigratorLive.pipe(
  Layer.provideMerge(ClientLive),
  Layer.orDie
)

/** A private in-memory database with every migration applied, for tests. */
export const SqlTest: Layer.Layer<SqlClient.SqlClient> = MigratorLive.pipe(
  Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })),
  Layer.orDie
)
