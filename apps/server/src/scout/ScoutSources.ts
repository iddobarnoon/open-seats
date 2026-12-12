import { Context, type Effect } from "effect"
import type { ListingDraft, ScanError, ServiceNotConfigured } from "@open-seats/domain"

export interface ScoutSourceDescriptor {
  /** Short stable id, e.g. "eventbrite". Also used as `ListingDraft.sourceName`. */
  readonly name: string
  /** One line for the merchant console, e.g. "Eventbrite classes in NYC starting soon". */
  readonly description: string
}

/**
 * Finds real, bookable sessions on the public web with String (Web Access API
 * and/or the stealth browser) and returns them as listing drafts. The
 * marketplace prices and stores them; this service only reads the web.
 *
 * Implemented in scout/ScoutSourcesLive.ts (one file per source under scout/sources/).
 */
export class ScoutSources extends Context.Service<ScoutSources, {
  readonly sources: ReadonlyArray<ScoutSourceDescriptor>
  /**
   * Sessions in New York City starting between now and `horizonHours` from now
   * that still have seats. Every draft has `source: "scouted"`,
   * `sourceName: <this source>` and a `sourceKey` that is stable across scans.
   */
  scout(
    name: string,
    options: { readonly horizonHours: number; readonly limit: number }
  ): Effect.Effect<ReadonlyArray<ListingDraft>, ScanError | ServiceNotConfigured>
}>()("open-seats/ScoutSources") {}
