import { BiltAuthError, type BiltConnection } from "@open-seats/domain"
import { Effect, Schema } from "effect"
import { AppConfig } from "../AppConfig.ts"
import { BiltMember } from "../bilt/BiltMember.ts"
import { Marketplace } from "../core/Marketplace.ts"

export const BiltRedirectParams = Schema.Struct({
  code: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
  error_description: Schema.optional(Schema.String)
})
export type BiltRedirectParams = typeof BiltRedirectParams.Type

const defaultHomeNeighborhood = "New York"

const queryOf = (pasted: string): string => {
  const text = pasted.trim()
  const question = text.indexOf("?")
  const query = question === -1 ? text : text.slice(question + 1)
  const hash = query.indexOf("#")
  return hash === -1 ? query : query.slice(0, hash)
}

export const makeBiltSignIn = Effect.gen(function*() {
  const config = yield* AppConfig
  const bilt = yield* BiltMember
  const marketplace = yield* Marketplace

  const adoptHomeNeighborhood = Effect.gen(function*() {
    const member = yield* marketplace.currentMember
    if (member.homeNeighborhood !== defaultHomeNeighborhood) return
    const profile = yield* bilt.profile()
    const neighborhood = profile.homeNeighborhood?.trim() ?? ""
    if (neighborhood.length === 0 || neighborhood === defaultHomeNeighborhood) return
    yield* marketplace.updateMember({ homeNeighborhood: neighborhood })
  }).pipe(
    Effect.catchCause((cause) => Effect.logWarning("Could not copy the home neighbourhood from Bilt", cause))
  )

  const complete = Effect.fn("BiltSignIn.complete")(
    function*(params: BiltRedirectParams): Effect.fn.Return<BiltConnection, BiltAuthError> {
      if (params.error !== undefined) {
        return yield* new BiltAuthError({
          message: `Bilt did not finish the sign-in: ${params.error_description ?? params.error}`
        })
      }
      const code = params.code?.trim() ?? ""
      const state = params.state?.trim() ?? ""
      if (code.length === 0 || state.length === 0) {
        const missing = code.length === 0 && state.length === 0
          ? "a code or a state"
          : code.length === 0
          ? "a code"
          : "a state"
        return yield* new BiltAuthError({
          message: `That address does not have ${missing} in it. After signing in to Bilt, copy the whole address ` +
            `your browser ended up on (it starts with ${config.biltMcp.redirectUri}?code=…) and paste it here.`
        })
      }
      const connection = yield* bilt.completeSignIn({ code, state })
      yield* adoptHomeNeighborhood
      return connection
    }
  )

  const completeFromRedirectUrl = Effect.fn("BiltSignIn.completeFromRedirectUrl")(
    function*(redirectUrl: string): Effect.fn.Return<BiltConnection, BiltAuthError> {
      const entries = Object.fromEntries(new URLSearchParams(queryOf(redirectUrl)))
      const params = yield* Schema.decodeUnknownEffect(BiltRedirectParams)(entries).pipe(
        Effect.mapError(() =>
          new BiltAuthError({
            message: `That does not look like the address Bilt sent you back to. It starts with ` +
              `${config.biltMcp.redirectUri}?code=…`
          })
        )
      )
      return yield* complete(params)
    }
  )

  return { complete, completeFromRedirectUrl }
})
