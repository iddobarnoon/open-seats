import { Api } from "@open-seats/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { HttpLive } from "../../src/http/HttpLive.ts"
import { makeWorld, type World } from "./fakes.ts"

export const jsonBody = <A>(schema: Schema.ConstraintDecoder<A, never>) => (response: Response): Effect.Effect<A> =>
  Effect.promise(() => response.json()).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(schema)),
    Effect.orDie
  )

export const serverOrigin = "http://open-seats.test"

export class TestApp extends Context.Service<TestApp, {
  readonly world: World
  readonly client: HttpApiClient.ForApi<typeof Api>
  readonly request: (path: string, init?: RequestInit) => Effect.Effect<Response>
  readonly fetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
}>()("test/http/TestApp") {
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
