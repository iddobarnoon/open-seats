import { Context, type Effect } from "effect"
import type { ChatMessage, ConciergeReply, LlmError, ServiceNotConfigured } from "@open-seats/domain"

export class Concierge extends Context.Service<Concierge, {
  chat(input: {
    readonly messages: ReadonlyArray<ChatMessage>
  }): Effect.Effect<ConciergeReply, LlmError | ServiceNotConfigured>
}>()("open-seats/Concierge") {}
