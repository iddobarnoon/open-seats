/**
 * The whole HTTP surface of Open Seats as one Layer of routes, and the server
 * that serves it.
 */
import { NodeHttpServer } from "@effect/platform-node"
import { Api } from "@open-seats/domain"
import { Effect, Layer } from "effect"
import { HttpMiddleware, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api"
import { createServer } from "node:http"
import { AppConfig } from "../AppConfig.ts"
import { McpLive } from "../mcp/McpLive.ts"
import { ActivityStreamRoute } from "./ActivityStream.ts"
import { ApiHandlersLive } from "./ApiHandlers.ts"
import { OAuthCallbackRoute } from "./OAuthCallback.ts"
import { ScreenshotsRoute } from "./Screenshots.ts"
import { StaticSiteRoute } from "./StaticSite.ts"

/** The JSON API from `packages/domain/src/Api.ts`, with its OpenAPI document. */
export const ApiRoutes = HttpApiBuilder.layer(Api, { openapiPath: "/api/openapi.json" }).pipe(
  Layer.provide(ApiHandlersLive)
)

/** The Scalar page that documents the API. */
export const DocsRoute = HttpApiScalar.layer(Api, { path: "/api/docs" })

/** True for any `http://localhost:<port>` origin (the built site may be opened from another port). */
export const isLocalhostOrigin = (origin: string): boolean => /^http:\/\/localhost(:\d+)?$/.test(origin)

/** CORS for `/api/*`: the web app's origin and any `http://localhost` port. */
export const CorsLive = HttpRouter.middleware(
  Effect.gen(function*() {
    const config = yield* AppConfig
    const trustedOrigin = (origin: string) => origin === config.webOrigin || isLocalhostOrigin(origin)
    const trustedHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i
    const configuredHost = new URL(config.webOrigin).host
    const cors = HttpMiddleware.cors({
      allowedOrigins: trustedOrigin,
      allowedMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      maxAge: 600
    })
    return (httpEffect) =>
      Effect.flatMap(
        HttpServerRequest.HttpServerRequest,
        (request) => {
          const host = request.headers.host
          if (host && host !== configuredHost && !trustedHost.test(host)) {
            return Effect.succeed(HttpServerResponse.empty({ status: 403 }))
          }
          const origin = request.headers.origin
          if (origin && !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
            !trustedOrigin(origin) && !/^http:\/\/(?:127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)) {
            return Effect.succeed(HttpServerResponse.empty({ status: 403 }))
          }
          return request.url.startsWith("/api/") ? cors(httpEffect) : httpEffect
        }
      )
  }),
  { global: true }
)

/**
 * Every route of the server, not yet bound to a port: the JSON API, its
 * OpenAPI document and docs page, the activity event stream, the Bilt OAuth
 * callback, booking screenshots, the Open Seats MCP server at `/mcp` and the
 * built website. Node's file system and HTTP platform services are provided
 * here, so what remains to be provided are the application services.
 */
export const HttpLive = Layer.mergeAll(
  ApiRoutes,
  DocsRoute,
  ActivityStreamRoute,
  OAuthCallbackRoute,
  ScreenshotsRoute,
  McpLive,
  StaticSiteRoute,
  CorsLive
).pipe(Layer.provide(NodeHttpServer.layerHttpServices))

/**
 * A Node HTTP server on `AppConfig.port`. It listens on the loopback interface
 * only: the server has no authentication and holds the member's Bilt sign-in,
 * so it should not be reachable from the rest of the network.
 */
export const NodeServerLive = Layer.unwrap(Effect.gen(function*() {
  const config = yield* AppConfig
  return NodeHttpServer.layerServer(createServer, { port: config.port, host: "127.0.0.1" })
}))

/** `HttpLive` served on `AppConfig.port`. */
export const ServerLive = HttpRouter.serve(HttpLive).pipe(Layer.provide(NodeServerLive))
