import { DateTime, Effect, Layer, Option } from "effect"
import { IntentError, LlmError } from "@open-seats/domain"
import { Claude } from "../Claude.ts"
import { IntentParser } from "./IntentParser.ts"
import {
  decodeModelIntent,
  EMPTY_REQUEST_MESSAGE,
  intentSystemPrompt,
  intentUserMessage,
  modelIntentJsonSchema,
  NOT_A_REQUEST_MESSAGE,
  TOO_LONG_MESSAGE,
  toWatchRule
} from "./WatchIntent.ts"

/** A watch is a sentence or two; anything much longer is not one. */
const MAX_TEXT_LENGTH = 2000

/**
 * Room for the answer (a few hundred tokens of JSON) plus the model's
 * thinking, which counts against the same limit.
 */
const MAX_TOKENS = 8000

/**
 * The intent parser on Claude. One request with a JSON schema
 * (`output_config.format`), so the answer always has the same fields; the
 * dates and times in it are the member's local ones and become UTC instants in
 * `WatchIntent.toWatchRule`.
 */
export const IntentParserLive: Layer.Layer<IntentParser, never, Claude> = Layer.effect(
  IntentParser,
  Effect.gen(function*() {
    const claude = yield* Claude

    const parseWatch = Effect.fn("IntentParser.parseWatch")(function*(input: {
      readonly text: string
      readonly now: DateTime.Utc
      readonly timeZone: string
      readonly homeNeighborhood: string | null
    }) {
      const text = input.text.trim()
      if (text.length === 0) {
        return yield* new IntentError({ message: EMPTY_REQUEST_MESSAGE })
      }
      if (text.length > MAX_TEXT_LENGTH) {
        return yield* new IntentError({ message: TOO_LONG_MESSAGE })
      }
      // The zone comes from our own configuration, so a bad one is a bug, not a member error.
      const zone = yield* Option.match(DateTime.zoneMakeNamed(input.timeZone), {
        onNone: () => Effect.die(new Error(`IntentParser: unknown time zone "${input.timeZone}"`)),
        onSome: Effect.succeed
      })

      const message = yield* claude.use((client, signal) =>
        client.messages.create(
          {
            model: claude.model,
            max_tokens: MAX_TOKENS,
            system: intentSystemPrompt,
            messages: [{ role: "user", content: intentUserMessage({ text, now: input.now, zone }) }],
            output_config: {
              effort: "low",
              format: { type: "json_schema", schema: modelIntentJsonSchema }
            }
          },
          { signal }
        )
      )

      yield* Effect.logDebug("IntentParser.parseWatch usage", {
        stopReason: message.stop_reason,
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens
      })

      // A refusal or a cut-off answer does not follow the schema, so look at
      // the stop reason before reading any content.
      if (message.stop_reason === "refusal") {
        return yield* new IntentError({ message: NOT_A_REQUEST_MESSAGE })
      }
      if (message.stop_reason !== "end_turn") {
        return yield* new LlmError({
          message: `The intent parser stopped early (${message.stop_reason ?? "no stop reason"})`
        })
      }
      const json = message.content.flatMap((block) => block.type === "text" ? [block.text] : []).join("")
      const intent = yield* decodeModelIntent(json).pipe(
        Effect.mapError((error) =>
          new LlmError({ message: `The intent parser returned an answer that could not be read: ${error.message}` })
        )
      )

      return yield* toWatchRule(intent, {
        now: input.now,
        zone,
        homeNeighborhood: input.homeNeighborhood
      })
    })

    return IntentParser.of({ parseWatch })
  })
)
