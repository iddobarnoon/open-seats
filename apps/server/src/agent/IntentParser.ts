import { Context, type DateTime, type Effect } from "effect"
import type { IntentError, LlmError, ServiceNotConfigured, WatchRule } from "@open-seats/domain"

export class IntentParser extends Context.Service<IntentParser, {
  parseWatch(input: {
    readonly text: string
    readonly now: DateTime.Utc
    readonly timeZone: string
    readonly homeNeighborhood: string | null
  }): Effect.Effect<WatchRule, IntentError | LlmError | ServiceNotConfigured>
}>()("open-seats/IntentParser") {}
