import { Context, type Effect } from "effect"
import type { ListingDraft, ScanError, ServiceNotConfigured } from "@open-seats/domain"

export interface ScoutSourceDescriptor {
  readonly name: string
  readonly description: string
}

export class ScoutSources extends Context.Service<ScoutSources, {
  readonly sources: ReadonlyArray<ScoutSourceDescriptor>
  scout(
    name: string,
    options: { readonly horizonHours: number; readonly limit: number }
  ): Effect.Effect<ReadonlyArray<ListingDraft>, ScanError | ServiceNotConfigured>
}>()("open-seats/ScoutSources") {}
