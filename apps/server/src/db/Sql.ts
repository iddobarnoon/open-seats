import { SqliteClient, SqliteMigrator } from "@effect/sql-sqlite-node"
import { Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import * as Fs from "node:fs"
import * as Path from "node:path"
import { AppConfig } from "../AppConfig.ts"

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
  }),
  "0003_member_preferences": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    yield* sql`ALTER TABLE members ADD COLUMN preferences TEXT NOT NULL DEFAULT 'null'`
  }),
  "0004_member_saved": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    yield* sql`ALTER TABLE members ADD COLUMN saved TEXT NOT NULL DEFAULT '{"listings":[],"pledges":[]}'`
  })
})

const MigratorLive = SqliteMigrator.layer({ loader: migrations })

export const databaseFile = "open-seats.db"

const ClientLive = Layer.unwrap(
  Effect.gen(function*() {
    const config = yield* AppConfig
    yield* Effect.try(() => Fs.mkdirSync(config.dataDir, { recursive: true }))
    const filename = Path.join(config.dataDir, databaseFile)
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

export const SqlLive: Layer.Layer<SqlClient.SqlClient, never, AppConfig> = MigratorLive.pipe(
  Layer.provideMerge(ClientLive),
  Layer.orDie
)

export const SqlTest: Layer.Layer<SqlClient.SqlClient> = MigratorLive.pipe(
  Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })),
  Layer.orDie
)
