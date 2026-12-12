import Anthropic from "@anthropic-ai/sdk"
import { Context, Effect, Layer, Option, Redacted } from "effect"
import { LlmError, ServiceNotConfigured } from "@open-seats/domain"
import { AppConfig } from "./AppConfig.ts"

/**
 * The official Anthropic SDK behind an Effect service. Callers get the raw
 * client so they can use any SDK feature (structured outputs, tool use,
 * streaming); SDK failures surface as `LlmError`.
 *
 *   const claude = yield* Claude
 *   const message = yield* claude.use((client) =>
 *     client.messages.create({ model: claude.model, max_tokens: 16000, messages })
 *   )
 */
export class Claude extends Context.Service<Claude, {
  /** Model id from ANTHROPIC_MODEL (default "claude-opus-5-5"). */
  readonly model: string
  readonly configured: boolean
  use<A>(
    f: (client: Anthropic, signal: AbortSignal) => Promise<A>
  ): Effect.Effect<A, LlmError | ServiceNotConfigured>
}>()("open-seats/Claude") {
  static readonly layer = Layer.effect(
    Claude,
    Effect.gen(function*() {
      const config = yield* AppConfig
      const client = Option.map(
        config.anthropic.apiKey,
        (apiKey) => new Anthropic({ apiKey: Redacted.value(apiKey) })
      )
      return Claude.of({
        model: config.anthropic.model,
        configured: Option.isSome(client),
        use: (f) =>
          Option.match(client, {
            onNone: () =>
              Effect.fail(
                new ServiceNotConfigured({
                  service: "claude",
                  message: "ANTHROPIC_API_KEY is not set"
                })
              ),
            onSome: (anthropic) =>
              Effect.tryPromise({
                try: (signal) => f(anthropic, signal),
                catch: (cause) =>
                  new LlmError({
                    message: cause instanceof Error ? cause.message : String(cause)
                  })
              })
          })
      })
    })
  )
}
