import { Context, Effect, Layer, Option } from "effect"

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
