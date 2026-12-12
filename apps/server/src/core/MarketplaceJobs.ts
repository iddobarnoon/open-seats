import { Context, type Effect } from "effect"

export class MarketplaceJobs extends Context.Service<MarketplaceJobs, {
  readonly sweepHolds: Effect.Effect<{ readonly expired: number; readonly paid: number }>
  readonly expireStartedListings: Effect.Effect<number>
  readonly expireStaleWatches: Effect.Effect<number>
  readonly repriceListings: Effect.Effect<number>
}>()("open-seats/core/MarketplaceJobs") {}
