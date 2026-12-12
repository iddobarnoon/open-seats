import { BiltAuthError } from "@open-seats/domain"
import { Effect } from "effect"
import { HttpMiddleware, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { AppConfig } from "../AppConfig.ts"
import { BiltRedirectParams, makeBiltSignIn } from "./BiltSignIn.ts"

export const OAuthCallbackRoute = HttpRouter.use(Effect.fn(function*(router) {
  const config = yield* AppConfig
  const signIn = yield* makeBiltSignIn

  const connected = HttpServerResponse.redirect(`${config.webOrigin}/account?bilt=connected`)
  const failed = (message: string) =>
    HttpServerResponse.redirect(`${config.webOrigin}/account?bilt=error&message=${encodeURIComponent(message)}`)

  yield* router.add(
    "GET",
    "/callback",
    HttpServerRequest.schemaSearchParams(BiltRedirectParams).pipe(
      Effect.mapError(() => new BiltAuthError({ message: "Bilt sent back an address this app could not read." })),
      Effect.flatMap(signIn.complete),
      Effect.match({
        onSuccess: () => connected,
        onFailure: (error) => failed(error.message)
      }),
      Effect.catchCause(() =>
        Effect.logError("Bilt sign-in callback failed").pipe(
          Effect.as(failed("Something went wrong while finishing the Bilt sign-in. Please try again."))
        )
      ),
      HttpMiddleware.withLoggerDisabled
    )
  )
}))
