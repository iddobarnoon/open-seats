import { assert, describe, it } from "@effect/vitest"
import { DateTime, Effect, Layer } from "effect"
import { AppConfig } from "../../src/AppConfig.ts"
import { Claude } from "../../src/Claude.ts"
import { IntentParser } from "../../src/agent/IntentParser.ts"
import { IntentParserLive } from "../../src/agent/IntentParserLive.ts"
import { modelIntentJsonSchema } from "../../src/agent/WatchIntent.ts"
import { endTurn, scriptedClaude, type ScriptedReply, text } from "./scriptedClaude.ts"

/** Saturday 2026-12-12 03:30 in New York. */
const now = DateTime.makeUnsafe("2026-12-12T08:30:00Z")
const flagship =
  "I am free Thursday night this week and want to do something artsy. If a pottery or tufting event on Open Seats is available, book it for me as long as it's between 5-9"

const answer = (overrides: Record<string, unknown>): ScriptedReply =>
  endTurn(text(JSON.stringify({
    isRequest: true,
    what: "Pottery or tufting",
    windows: [{ date: "2026-12-17", start: "17:00", end: "21:00" }],
    categories: ["pottery", "tufting", "art"],
    keywords: [],
    neighborhoods: [],
    nearHome: false,
    maxPoints: null,
    maxDollars: null,
    partySize: 1,
    autoHold: true,
    ...overrides
  })))

const parse = (
  script: ReadonlyArray<ScriptedReply>,
  input: { readonly text: string; readonly timeZone?: string; readonly homeNeighborhood?: string | null }
) => {
  const claude = scriptedClaude(script)
  return Effect.gen(function*() {
    const parser = yield* IntentParser
    const result = yield* Effect.result(parser.parseWatch({
      text: input.text,
      now,
      timeZone: input.timeZone ?? "America/New_York",
      homeNeighborhood: input.homeNeighborhood ?? null
    }))
    return { result, requests: claude.requests }
  }).pipe(Effect.provide(IntentParserLive.pipe(Layer.provide(claude.layer))))
}

describe("IntentParserLive (scripted Claude)", () => {
  it.effect("asks for structured output and converts the local window to UTC", () =>
    Effect.gen(function*() {
      const { requests, result } = yield* parse([answer({})], { text: flagship })
      assert.strictEqual(result._tag, "Success")
      if (result._tag !== "Success") return
      assert.strictEqual(result.success.summary, "Pottery or tufting · Thu Dec 17, 5–9 PM")
      assert.deepStrictEqual(
        result.success.windows.map((w) => [DateTime.formatIso(w.startsAt), DateTime.formatIso(w.endsAt)]),
        [["2026-12-17T22:00:00.000Z", "2026-12-18T02:00:00.000Z"]]
      )
      assert.deepStrictEqual(result.success.categories, ["pottery", "tufting", "art"])
      assert.isTrue(result.success.autoHold)

      assert.strictEqual(requests.length, 1)
      const request = requests[0]
      assert.strictEqual(request?.model, "claude-test")
      // Structured output through output_config.format; nothing this model rejects.
      assert.strictEqual(request?.output_config?.format?.type, "json_schema")
      assert.deepStrictEqual(request?.output_config?.format?.schema, modelIntentJsonSchema)
      assert.isUndefined(request?.thinking)
      assert.isUndefined(request?.tool_choice)
      assert.isUndefined(request?.tools)
      // One user message, no assistant prefill, with the local time and the member's words.
      assert.strictEqual(request?.messages.length, 1)
      const message = request?.messages[0]
      assert.strictEqual(message?.role, "user")
      assert.isTrue(typeof message?.content === "string")
      if (typeof message?.content !== "string") return
      assert.include(message.content, "Saturday 2026-12-12 03:30 (America/New_York)")
      assert.include(message.content, flagship)
    }))

  it.effect("reads the same answer in another zone as different instants", () =>
    Effect.gen(function*() {
      const { requests, result } = yield* parse([answer({})], { text: flagship, timeZone: "America/Los_Angeles" })
      assert.strictEqual(result._tag, "Success")
      if (result._tag !== "Success") return
      assert.deepStrictEqual(
        result.success.windows.map((w) => [DateTime.formatIso(w.startsAt), DateTime.formatIso(w.endsAt)]),
        [["2026-12-18T01:00:00.000Z", "2026-12-18T05:00:00.000Z"]]
      )
      const message = requests[0]?.messages[0]
      assert.isTrue(typeof message?.content === "string" && message.content.includes("Saturday 2026-12-12 00:30"))
    }))

  it.effect("uses the home neighbourhood for 'near me'", () =>
    Effect.gen(function*() {
      const { result } = yield* parse([answer({ nearHome: true })], {
        text: "pottery near me Thursday 5-9",
        homeNeighborhood: "Williamsburg"
      })
      assert.strictEqual(result._tag, "Success")
      if (result._tag !== "Success") return
      assert.deepStrictEqual(result.success.neighborhoods, ["Williamsburg"])
    }))

  it.effect("fails with IntentError when Claude says it is not a request", () =>
    Effect.gen(function*() {
      const { result } = yield* parse(
        [answer({ isRequest: false, what: "", windows: [], categories: [], autoHold: false })],
        { text: "what's my points balance?" }
      )
      assert.strictEqual(result._tag, "Failure")
      if (result._tag !== "Failure") return
      assert.strictEqual(result.failure._tag, "IntentError")
    }))

  it.effect("fails with IntentError when everything asked for is in the past", () =>
    Effect.gen(function*() {
      const { result } = yield* parse(
        [answer({ windows: [{ date: "2026-12-11", start: "17:00", end: "23:00" }] })],
        { text: "pottery yesterday evening" }
      )
      assert.strictEqual(result._tag, "Failure")
      if (result._tag !== "Failure") return
      assert.strictEqual(result.failure._tag, "IntentError")
      assert.include(result.failure.message, "Fri Dec 11, 5–11 PM")
    }))

  it.effect("does not call Claude for empty or oversized text", () =>
    Effect.gen(function*() {
      const empty = yield* parse([], { text: "   " })
      assert.strictEqual(empty.requests.length, 0)
      assert.isTrue(empty.result._tag === "Failure" && empty.result.failure._tag === "IntentError")
      const huge = yield* parse([], { text: "pottery ".repeat(400) })
      assert.strictEqual(huge.requests.length, 0)
      assert.isTrue(huge.result._tag === "Failure" && huge.result.failure._tag === "IntentError")
    }))

  it.effect("checks the stop reason before reading content", () =>
    Effect.gen(function*() {
      // A refusal carries text that is not our JSON: it is "not a request", not a parse failure.
      const refusal = yield* parse(
        [{ content: [text("I can't help with that.")], stop_reason: "refusal" }],
        { text: "something off-limits" }
      )
      assert.isTrue(refusal.result._tag === "Failure" && refusal.result.failure._tag === "IntentError")
      // A cut-off answer is an LLM failure even when the partial text happens to parse.
      const cutOff = yield* parse(
        [{ content: [text("{\"isRequest\": true")], stop_reason: "max_tokens" }],
        { text: flagship }
      )
      assert.isTrue(cutOff.result._tag === "Failure" && cutOff.result.failure._tag === "LlmError")
    }))

  it.effect("fails with LlmError when the answer is not the JSON we asked for", () =>
    Effect.gen(function*() {
      const { result } = yield* parse([endTurn(text("Sure! Here is your watch."))], { text: flagship })
      assert.isTrue(result._tag === "Failure" && result.failure._tag === "LlmError")
    }))

  it.effect("fails with LlmError when the SDK call fails", () =>
    Effect.gen(function*() {
      const { result } = yield* parse([{ httpError: 500, message: "overloaded" }], { text: flagship })
      assert.strictEqual(result._tag, "Failure")
      if (result._tag !== "Failure") return
      assert.strictEqual(result.failure._tag, "LlmError")
      assert.include(result.failure.message, "overloaded")
    }))
})

// ---- live: calls Claude; run with LIVE=1 and the repository .env loaded -----

const LiveClaude = Claude.layer.pipe(Layer.provide(AppConfig.layer))

describe.skipIf(process.env.LIVE !== "1")("IntentParserLive (live Claude)", () => {
  it.live("parses the flagship sentence", () =>
    Effect.gen(function*() {
      const parser = yield* IntentParser
      const rule = yield* parser.parseWatch({ text: flagship, now, timeZone: "America/New_York", homeNeighborhood: null })
      assert.deepStrictEqual(
        rule.windows.map((w) => [DateTime.formatIso(w.startsAt), DateTime.formatIso(w.endsAt)]),
        [["2026-12-17T22:00:00.000Z", "2026-12-18T02:00:00.000Z"]]
      )
      assert.includeMembers([...rule.categories], ["pottery", "tufting"])
      assert.isTrue(rule.autoHold)
      assert.strictEqual(rule.partySize, 1)
      assert.isNull(rule.maxPoints)
      assert.include(rule.summary, "Thu Dec 17, 5–9 PM")
    }).pipe(Effect.provide(IntentParserLive.pipe(Layer.provide(LiveClaude)))), 60_000)

  it.live("rejects text that is not a request", () =>
    Effect.gen(function*() {
      const parser = yield* IntentParser
      const error = yield* Effect.flip(
        parser.parseWatch({ text: "what's my points balance?", now, timeZone: "America/New_York", homeNeighborhood: null })
      )
      assert.strictEqual(error._tag, "IntentError")
    }).pipe(Effect.provide(IntentParserLive.pipe(Layer.provide(LiveClaude)))), 60_000)
})
