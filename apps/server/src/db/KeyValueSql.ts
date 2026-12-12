import { DateTime, Effect, Layer, Option, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { KeyValue } from "../KeyValue.ts"

const Row = Schema.Struct({ value: Schema.String })

/** `KeyValue` stored in the `key_value` table. SQL failures are defects. */
export const KeyValueSql: Layer.Layer<KeyValue, never, SqlClient.SqlClient> = Layer.effect(
  KeyValue,
  Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient

    const find = SqlSchema.findOneOption({
      Request: Schema.String,
      Result: Row,
      execute: (key) => sql`SELECT value FROM key_value WHERE key = ${key}`
    })

    const get = Effect.fn("KeyValue.get")(function*(key: string) {
      const row = yield* find(key)
      return Option.map(row, (found) => found.value)
    }, Effect.orDie)

    const set = Effect.fn("KeyValue.set")(function*(key: string, value: string) {
      const now = DateTime.formatIso(yield* DateTime.now)
      yield* sql`
        INSERT INTO key_value (key, value, updatedAt) VALUES (${key}, ${value}, ${now})
        ON CONFLICT (key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt
      `
    }, Effect.orDie)

    const remove = Effect.fn("KeyValue.remove")(function*(key: string) {
      yield* sql`DELETE FROM key_value WHERE key = ${key}`
    }, Effect.orDie)

    return KeyValue.of({ get, set, remove })
  })
)
