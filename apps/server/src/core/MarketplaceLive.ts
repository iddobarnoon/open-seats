import { Context, DateTime, Effect, Layer, Option, Schema } from "effect"
import { ScoutSourceInfo } from "@open-seats/domain"
import { ActivityFeed } from "../ActivityFeed.ts"
import { KeyValue } from "../KeyValue.ts"
import { ScoutSources } from "../scout/ScoutSources.ts"
import { makeCatalog } from "./Catalog.ts"
import { Marketplace } from "./Marketplace.ts"
import { MarketplaceJobs } from "./MarketplaceJobs.ts"
import { makeOrders } from "./Orders.ts"
import { makeStore } from "./Store.ts"

export const MarketplaceLive = Layer.effectContext(Effect.gen(function*() {
  const store = yield* makeStore
  const catalog = yield* makeCatalog(store)
  const orders = yield* makeOrders(store, catalog)
  const scout = yield* ScoutSources
  const kv = yield* KeyValue
  const feed = yield* ActivityFeed
  const scope = yield* Effect.scope
  const running = new Set<string>()
  const scanState = Schema.fromJsonString(ScoutSourceInfo)
  const scoutSources = Effect.forEach(scout.sources, (source) => Effect.gen(function*() {
    const previous = yield* kv.get(`scout:${source.name}:last`)
    if (Option.isSome(previous)) return yield* Schema.decodeEffect(scanState)(previous.value).pipe(Effect.orDie)
    return { ...source, lastScanAt: null, lastFound: null, lastError: null }
  }))
  const scan = Effect.fn("Marketplace.scan")(function*(source: (typeof scout.sources)[number]) {
    yield* feed.publish({ kind: "scan", message: `Scanning ${source.name}…` })
    const result = yield* scout.scout(source.name, { horizonHours: 72, limit: 40 }).pipe(
      Effect.flatMap(catalog.upsertDrafts),
      Effect.matchEffect({
        onFailure: (error) => feed.publish({ kind: "error", message: `${source.name}: ${error.message}` }).pipe(
          Effect.as({ lastFound: null, lastError: error.message })),
        onSuccess: ({inserted, updated}) => feed.publish({
          kind: "scan", message: `Found ${inserted + updated} sessions on ${source.name}: ${inserted} new, ${updated} updated.`
        }).pipe(Effect.as({ lastFound: inserted + updated, lastError: null }))
      })
    )
    const state = { ...source, ...result, lastScanAt: yield* DateTime.now }
    yield* kv.set(`scout:${source.name}:last`, yield* Schema.encodeEffect(scanState)(state).pipe(Effect.orDie))
  })
  const startScan = Effect.fn("Marketplace.startScan")(function*(name?: string) {
    const sources = scout.sources.filter((source) => !name || source.name === name)
    if (name && sources.length === 0) yield* feed.publish({ kind: "error", message: `Unknown scan source: ${name}` })
    for (const source of sources) {
      if (running.has(source.name)) continue
      running.add(source.name)
      yield* Effect.forkIn(scan(source).pipe(
        Effect.ensuring(Effect.sync(() => running.delete(source.name))),
        Effect.catchCause((cause) => Effect.logWarning("Source scan stopped", cause))
      ), scope)
    }
  }, Effect.uninterruptible)
  return Context.make(Marketplace, Marketplace.of({ ...catalog, ...orders, startScan, scoutSources })).pipe(
    Context.add(MarketplaceJobs, MarketplaceJobs.of({
      expireStartedListings: catalog.expireStartedListings, expireStaleWatches: catalog.expireStaleWatches,
      repriceListings: catalog.repriceListings, sweepHolds: orders.sweepHolds
    }))
  )
}))
