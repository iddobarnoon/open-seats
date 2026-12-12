import { Context, type Effect } from "effect"
import type { ChatMessage, ConciergeReply, LlmError, ServiceNotConfigured } from "@open-seats/domain"

/**
 * The in-app assistant: a Claude tool loop over the Marketplace (search seats,
 * create a watch, hold a seat) and the member's Bilt account (points balance).
 * It never pays; it holds a seat and tells the member to tap checkout.
 *
 * Implemented in agent/ConciergeLive.ts.
 */
export class Concierge extends Context.Service<Concierge, {
  chat(input: {
    readonly messages: ReadonlyArray<ChatMessage>
  }): Effect.Effect<ConciergeReply, LlmError | ServiceNotConfigured>
}>()("open-seats/Concierge") {}
