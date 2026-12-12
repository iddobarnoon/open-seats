import { Config, Effect, Option, Redacted } from "effect"
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { KeyValue } from "../KeyValue.ts"

/** Credentials stay in memory unless the member supplies a local encryption key. */
export const makeMemberTokenStore = Effect.gen(function*() {
  const backing = yield* KeyValue
  const configured = yield* Config.Redacted("BILT_MEMBER_STORAGE_KEY").pipe(Config.option, Effect.orDie)
  const encoded = Option.map(configured, Redacted.value)
  const key = Option.isSome(encoded) && encoded.value ? Buffer.from(encoded.value, "hex") : null
  if (key && (key.length !== 32 || encoded._tag !== "Some" || !/^[0-9a-f]{64}$/i.test(encoded.value))) {
    return yield* Effect.die(new Error("BILT_MEMBER_STORAGE_KEY must contain 64 hexadecimal characters."))
  }
  const volatile = new Map<string, Redacted.Redacted<string>>()
  const store: KeyValue["Service"] = {
    get: name => Effect.gen(function*() {
      if (!key) return Option.map(Option.fromUndefinedOr(volatile.get(name)), Redacted.value)
      const sealed = yield* backing.get(name)
      if (Option.isNone(sealed)) return Option.none()
      // A rotated key or damaged record requires a fresh sign-in.
      return Option.liftThrowable(() => {
        const packed = Buffer.from(sealed.value, "base64")
        const cipher = createDecipheriv("aes-256-gcm", key, packed.subarray(0, 12))
        cipher.setAAD(Buffer.from(name))
        cipher.setAuthTag(packed.subarray(12, 28))
        return Buffer.concat([cipher.update(packed.subarray(28)), cipher.final()]).toString("utf8")
      })()
    }),
    set: (name, data) => Effect.gen(function*() {
      if (!key) {
        volatile.set(name, Redacted.make(data))
        return
      }
      const nonce = randomBytes(12)
      const cipher = createCipheriv("aes-256-gcm", key, nonce)
      cipher.setAAD(Buffer.from(name))
      const ciphertext = Buffer.concat([cipher.update(data, "utf8"), cipher.final()])
      yield* backing.set(name, Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64"))
    }),
    remove: name => Effect.gen(function*() {
      volatile.delete(name)
      yield* backing.remove(name)
    })
  }
  return store
})
