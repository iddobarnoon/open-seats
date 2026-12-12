import { expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Option } from "effect"
import { KeyValue } from "../../src/KeyValue.ts"
import { makeMemberTokenStore } from "../../src/bilt/MemberTokenStore.ts"

it.effect("persists only encrypted credentials and reads them with the same key after reopening", () =>
  Effect.gen(function*() {
    const backing = yield* KeyValue
    const store = yield* makeMemberTokenStore
    yield* store.set("token", "sample credential")
    expect(Option.getOrNull(yield* backing.get("token"))).not.toContain("sample credential")
    const reopened = yield* makeMemberTokenStore
    expect(Option.getOrNull(yield* reopened.get("token"))).toEqual("sample credential")
  }).pipe(
    Effect.provide(KeyValue.layerMemory),
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ BILT_MEMBER_STORAGE_KEY: "ab".repeat(32) })))
  ))
