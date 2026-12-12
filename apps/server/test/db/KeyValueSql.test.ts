import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { KeyValueSql } from "../../src/db/KeyValueSql.ts"
import { SqlTest } from "../../src/db/Sql.ts"
import { KeyValue } from "../../src/KeyValue.ts"

const TestLayer = KeyValueSql.pipe(Layer.provide(SqlTest))

describe("KeyValueSql", () => {
  it.effect("returns none for a missing key", () =>
    Effect.gen(function*() {
      const kv = yield* KeyValue
      assert.isTrue(Option.isNone(yield* kv.get("missing")))
    }).pipe(Effect.provide(TestLayer)))

  it.effect("round-trips, overwrites and removes values", () =>
    Effect.gen(function*() {
      const kv = yield* KeyValue
      yield* kv.set("bilt:tokens", "{\"a\":1}")
      assert.deepStrictEqual(yield* kv.get("bilt:tokens"), Option.some("{\"a\":1}"))

      yield* kv.set("bilt:tokens", "second")
      yield* kv.set("scout:eventbrite:last", "other")
      assert.deepStrictEqual(yield* kv.get("bilt:tokens"), Option.some("second"))
      assert.deepStrictEqual(yield* kv.get("scout:eventbrite:last"), Option.some("other"))

      yield* kv.remove("bilt:tokens")
      assert.isTrue(Option.isNone(yield* kv.get("bilt:tokens")))
      assert.deepStrictEqual(yield* kv.get("scout:eventbrite:last"), Option.some("other"))

      // Removing a key that is not there is not an error.
      yield* kv.remove("bilt:tokens")
    }).pipe(Effect.provide(TestLayer)))

  it.effect("keeps empty strings and unusual characters", () =>
    Effect.gen(function*() {
      const kv = yield* KeyValue
      yield* kv.set("empty", "")
      yield* kv.set("odd", "it's \"quoted\" % _ \n new line ✓")
      assert.deepStrictEqual(yield* kv.get("empty"), Option.some(""))
      assert.deepStrictEqual(yield* kv.get("odd"), Option.some("it's \"quoted\" % _ \n new line ✓"))
    }).pipe(Effect.provide(TestLayer)))
})
