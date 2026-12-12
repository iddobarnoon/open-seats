import { BiltAuthError, type BiltConnection } from "@open-seats/domain"
import { Effect, Schema } from "effect"
import { AppConfig } from "../AppConfig.ts"
import { BiltMember } from "../bilt/BiltMember.ts"
import { Marketplace } from "../core/Marketplace.ts"

/** The query parameters Bilt puts on the OAuth redirect: a code and state, or an error. */
export const BiltRedirectParams = Schema.Struct({
  code: Schema.optional(Schema.String),
  state: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
  error_description: Schema.optional(Schema.String)
})
export type BiltRedirectParams = typeof BiltRedirectParams.Type

/** A new member starts with this home neighbourhood until Bilt (or the member) says otherwise. */
const defaultHomeNeighborhood = "New York"

/**
 * The query string of whatever the member pasted: a full redirect URL, one
 * without the scheme, or just `code=…&state=…`.
 */
const queryOf = (pasted: string): string => {
  const text = pasted.trim()
  const question = text.indexOf("?")
  const query = question === -1 ? text : text.slice(question + 1)
  const hash = query.indexOf("#")
  return hash === -1 ? query : query.slice(0, hash)
}

/**
 * Finishing a Bilt sign-in, shared by `GET /callback` (the redirect target) and
 * `POST /api/bilt/complete` (the member pastes the redirected URL).
 */
export const makeBiltSignIn = Effect.gen(function*() {
  const config = yield* AppConfig
  const bilt = yield* BiltMember
  const marketplace = yield* Marketplace

  // Best effort: a member who has not chosen a neighbourhood gets the one on their Bilt account.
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
