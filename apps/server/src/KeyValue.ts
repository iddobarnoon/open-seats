import { Context, Effect, Layer, Option } from "effect"

/**
 * Small durable string store for module state that does not deserve its own
 * table: OAuth tokens, PKCE state, cached profiles, last-scan timestamps.
 * Namespaced keys, e.g. "bilt:tokens", "scout:eventbrite:last".
 * The SQLite-backed layer lives in db/KeyValueSql.ts; tests use `layerMemory`.
 */
export class KeyValue extends Context.Service<KeyValue, {
  get(key: string): Effect.Effect<Option.Option<string>>
  set(key: string, value: string): Effect.Effect<void>
  remove(key: string): Effect.Effect<void>
}>()("open-seats/KeyValue") {
  static readonly layerMemory = Layer.sync(KeyValue, () => {
    const store = new Map<string, string>()
    return KeyValue.of({
      get: (key) => Effect.sync(() => Option.fromNullishOr(store.get(key))),
      set: (key, value) =>
        Effect.sync(() => {
          store.set(key, value)
        }),
      remove: (key) =>
        Effect.sync(() => {
          store.delete(key)
        })
    })
  })
}
