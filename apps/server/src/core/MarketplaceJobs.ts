import { Context, type Effect } from "effect"

/**
 * Housekeeping the marketplace needs done on a timer. It is not part of the
 * public `Marketplace` contract: only core/Background.ts calls it.
 *
 * Provided by `MarketplaceLive` (core/MarketplaceLive.ts) together with
 * `Marketplace`, so both work on the same state.
 */
export class MarketplaceJobs extends Context.Service<MarketplaceJobs, {
  /**
   * Ends holds that ran out: the order becomes `expired`, its seats go back on
   * sale and a watch that produced it becomes `active` again. A `checkout_open`
   * order is first checked with Bilt and, if the session is paid, confirmed
   * instead of expired.
   */
  readonly sweepHolds: Effect.Effect<{ readonly expired: number; readonly paid: number }>
  /** `open` listings whose start time has passed become `expired`. Returns how many. */
  readonly expireStartedListings: Effect.Effect<number>
  /** `active` and `paused` watches whose windows are all in the past become `expired`. Returns how many. */
  readonly expireStaleWatches: Effect.Effect<number>
  /** Re-prices open listings (the discount grows as the start approaches). Returns how many prices changed. */
  readonly repriceListings: Effect.Effect<number>
}>()("open-seats/core/MarketplaceJobs") {}
