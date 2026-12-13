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

const MAX_TEXT_LENGTH = 2000

const MAX_TOKENS = 8000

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
      // A full year cannot fit into the bounded watch calendar. Don't silently take the first days.
      if (/\b(?:next|this|coming) year\b/i.test(text) && !/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b/i.test(text)) {
        return yield* new IntentError({ message: "A yearly watch needs a narrower range. Choose a specific day or week." })
      }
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

      if (!intent.windows.length && /\b(?:(?:this|next|coming) (?:month|year|spring|summer|fall|winter)|in (?:a|\d+) (?:weeks?|months?|years?)|20\d{2})\b/i.test(text)) {
        return yield* new IntentError({ message: "I couldn’t match that date range. Choose a specific day or week for this watch." })
      }
      return yield* toWatchRule(intent, {
        now: input.now,
        zone,
        homeNeighborhood: input.homeNeighborhood
      })
    })

    return IntentParser.of({ parseWatch })
  })
)
