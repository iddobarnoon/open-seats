/**
 * A `Claude` service for tests: the real Anthropic SDK client with its HTTP
 * transport replaced by a script. Each request to `/v1/messages` gets the next
 * scripted reply, and the request bodies are kept so tests can check what the
 * code under test sent (the tool results, the tool choice, the history).
 */
import Anthropic from "@anthropic-ai/sdk"
import { Effect, Layer, Schema } from "effect"
import { LlmError } from "@open-seats/domain"
import { Claude } from "../../src/Claude.ts"

export type ScriptedBlock =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "thinking"; readonly thinking: string; readonly signature: string }
  | { readonly type: "tool_use"; readonly id: string; readonly name: string; readonly input: unknown }

export type ScriptedReply =
  | {
    readonly content: ReadonlyArray<ScriptedBlock>
    readonly stop_reason: "end_turn" | "tool_use" | "max_tokens" | "refusal"
  }
  | { readonly httpError: number; readonly message: string }

export const text = (value: string): ScriptedBlock => ({ type: "text", text: value })
export const toolUse = (id: string, name: string, input: unknown): ScriptedBlock => ({
  type: "tool_use",
  id,
  name,
  input
})
export const endTurn = (...content: ReadonlyArray<ScriptedBlock>): ScriptedReply => ({
  content,
  stop_reason: "end_turn"
})
export const callTools = (...content: ReadonlyArray<ScriptedBlock>): ScriptedReply => ({
  content,
  stop_reason: "tool_use"
})

/** The parts of a Messages API request the tests look at. */
const RequestBody = Schema.Struct({
  model: Schema.String,
  max_tokens: Schema.Number,
  system: Schema.optionalKey(Schema.Unknown),
  tools: Schema.optionalKey(Schema.Array(Schema.Struct({ name: Schema.String, strict: Schema.optionalKey(Schema.Boolean) }))),
  tool_choice: Schema.optionalKey(Schema.Struct({ type: Schema.String })),
  thinking: Schema.optionalKey(Schema.Unknown),
  output_config: Schema.optionalKey(Schema.Struct({
    effort: Schema.optionalKey(Schema.String),
    format: Schema.optionalKey(Schema.Struct({ type: Schema.String, schema: Schema.Unknown }))
  })),
  messages: Schema.Array(Schema.Struct({
    role: Schema.Literals(["user", "assistant"]),
    content: Schema.Union([
      Schema.String,
      Schema.Array(Schema.Struct({
        type: Schema.String,
        text: Schema.optionalKey(Schema.String),
        tool_use_id: Schema.optionalKey(Schema.String),
        is_error: Schema.optionalKey(Schema.Boolean),
        content: Schema.optionalKey(Schema.Unknown),
        name: Schema.optionalKey(Schema.String),
        input: Schema.optionalKey(Schema.Unknown)
      }))
    ])
  }))
})
export type RequestBody = typeof RequestBody.Type

const decodeRequestBody = Schema.decodeUnknownSync(Schema.fromJsonString(RequestBody))

export interface ScriptedClaude {
  readonly layer: Layer.Layer<Claude>
  /** The request bodies sent so far, in order. */
  readonly requests: ReadonlyArray<RequestBody>
}

export const scriptedClaude = (script: ReadonlyArray<ScriptedReply>): ScriptedClaude => {
  const requests: Array<RequestBody> = []
  const json = (status: number, body: unknown): Response =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

  const fetch = async (_input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const index = requests.length
    requests.push(decodeRequestBody(typeof init?.body === "string" ? init.body : ""))
    const reply = script[index]
    if (reply === undefined) {
      return json(500, {
        type: "error",
        error: { type: "api_error", message: `scriptedClaude: no reply scripted for request ${index + 1}` }
      })
    }
    if ("httpError" in reply) {
      return json(reply.httpError, { type: "error", error: { type: "api_error", message: reply.message } })
    }
    return json(200, {
      id: `msg_test_${index + 1}`,
      type: "message",
      role: "assistant",
      model: "claude-test",
      content: reply.content,
      stop_reason: reply.stop_reason,
      stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 20 }
    })
  }

  const client = new Anthropic({ apiKey: "test-key", fetch, maxRetries: 0 })

  const layer = Layer.succeed(
    Claude,
    Claude.of({
      model: "claude-test",
      configured: true,
      use: (f) =>
        Effect.tryPromise({
          try: (signal) => f(client, signal),
          catch: (cause) => new LlmError({ message: cause instanceof Error ? cause.message : String(cause) })
        })
    })
  )

  return { layer, requests }
}

/** The tool results in the last message of a request, as (id, text, isError). */
export const toolResultsOf = (
  request: RequestBody
): ReadonlyArray<{ readonly id: string; readonly content: string; readonly isError: boolean }> => {
  const last = request.messages[request.messages.length - 1]
  if (last === undefined || typeof last.content === "string") return []
  return last.content.flatMap((block) =>
    block.type === "tool_result"
      ? [{
        id: block.tool_use_id ?? "",
        content: typeof block.content === "string" ? block.content : JSON.stringify(block.content),
        isError: block.is_error === true
      }]
      : []
  )
}
