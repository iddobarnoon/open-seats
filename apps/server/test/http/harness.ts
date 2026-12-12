/**
 * Runs the real `HttpLive` over the fakes without a socket: requests go to the
 * Fetch-style handler `HttpRouter.toWebHandler` builds, and the typed client
 * (`HttpApiClient`) uses that handler as its `fetch`.
 */
import { Api } from "@open-seats/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { HttpLive } from "../../src/http/HttpLive.ts"
import { makeWorld, type World } from "./fakes.ts"

/** Reads a response body as JSON and checks its shape. */
export const jsonBody = <A>(schema: Schema.ConstraintDecoder<A, never>) => (response: Response): Effect.Effect<A> =>
  Effect.promise(() => response.json()).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(schema)),
    Effect.orDie
  )

/** The origin requests are addressed to. Nothing listens here: the handler is called in process. */
export const serverOrigin = "http://open-seats.test"

export class TestApp extends Context.Service<TestApp, {
  /** The fakes behind the server. */
  readonly world: World
  /** The typed client the web app uses. */
  readonly client: HttpApiClient.ForApi<typeof Api>
  /** A plain request to the server, for the routes outside the `Api`. */
  readonly request: (path: string, init?: RequestInit) => Effect.Effect<Response>
  /** The server as a `fetch` function, for clients that bring their own transport. */
  readonly fetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
}>()("test/http/TestApp") {
  /** A server with fresh fakes. `env` overrides the test environment `AppConfig` reads. */
  static readonly layer = (options?: { readonly env?: Record<string, string> }) =>
    Layer.effect(
      TestApp,
      Effect.gen(function*() {
        const world = makeWorld(options)
        const web = yield* Effect.acquireRelease(
          Effect.sync(() => HttpRouter.toWebHandler(HttpLive.pipe(Layer.provide(world.layer)), { disableLogger: true })),
          (web) => Effect.promise(() => web.dispose())
        )
        const fetch = (input: string | URL | Request, init?: RequestInit) => web.handler(new Request(input, init))
        const client = yield* HttpApiClient.make(Api, {
          baseUrl: serverOrigin,
          transformClient: HttpClient.transformResponse(Effect.provideService(FetchHttpClient.Fetch, fetch))
        }).pipe(Effect.provide(FetchHttpClient.layer))
        return TestApp.of({
          world,
          client,
          request: (path, init) => Effect.promise(() => fetch(`${serverOrigin}${path}`, init)),
          fetch
        })
      })
    )
}
