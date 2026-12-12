import { Context, type DateTime, type Effect } from "effect"
import type { IntentError, LlmError, ServiceNotConfigured, WatchRule } from "@open-seats/domain"

/**
 * Turns a member's sentence into a structured watch, e.g.
 * "I am free Thursday night this week and want to do something artsy. If a
 * pottery or tufting event on Open Seats is available, book it for me as long
 * as it's between 5-9" -> one window Thu 17:00–21:00 America/New_York,
 * categories ["pottery","tufting","art"], autoHold true.
 *
 * Implemented in agent/IntentParserLive.ts.
 */
export class IntentParser extends Context.Service<IntentParser, {
  parseWatch(input: {
    readonly text: string
    readonly now: DateTime.Utc
    /** IANA zone the member's times are in, e.g. "America/New_York". */
    readonly timeZone: string
    readonly homeNeighborhood: string | null
  }): Effect.Effect<WatchRule, IntentError | LlmError | ServiceNotConfigured>
}>()("open-seats/IntentParser") {}
