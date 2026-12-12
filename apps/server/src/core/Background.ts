import { DateTime, Effect, Layer, Option, Schedule } from "effect"
import { AppConfig } from "../AppConfig.ts"
import { Marketplace } from "./Marketplace.ts"
import { MarketplaceJobs } from "./MarketplaceJobs.ts"

export const BackgroundLive = Layer.effectDiscard(Effect.gen(function*() {
  const market = yield* Marketplace
  const jobs = yield* MarketplaceJobs
  const config = yield* AppConfig
  const repeat = (job: Effect.Effect<unknown>, minutes: number) => job.pipe(
    Effect.catchCause((cause) => Effect.logWarning("Marketplace background job stopped", cause)),
    Effect.repeat(Schedule.spaced(`${minutes} minutes`)),
    Effect.forkScoped
  )
  yield* repeat(Effect.all([jobs.sweepHolds, jobs.expireStartedListings, jobs.expireStaleWatches, market.runMatcher]), 1)
  yield* repeat(jobs.repriceListings, 10)
  if (Option.isSome(config.string.apiKey) && config.scanIntervalMinutes > 0) {
    const scanDue = Effect.gen(function*() {
      const now = DateTime.toEpochMillis(yield* DateTime.now)
      for (const source of yield* market.scoutSources) {
        if (!source.lastScanAt || now - DateTime.toEpochMillis(source.lastScanAt) >= config.scanIntervalMinutes * 60_000) {
          yield* market.startScan(source.name)
        }
      }
    })
    yield* Effect.forkScoped(Effect.sleep("5 seconds").pipe(Effect.andThen(repeat(scanDue, config.scanIntervalMinutes))))
  }
}))
