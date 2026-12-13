import { PartnerRoutes } from "./PartnerRoutes.ts"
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

export const ApiRoutes = HttpApiBuilder.layer(Api, { openapiPath: "/api/openapi.json" }).pipe(
  Layer.provide(ApiHandlersLive)
)

export const DocsRoute = HttpApiScalar.layer(Api, { path: "/api/docs" })

export const isLocalhostOrigin = (origin: string): boolean => /^http:\/\/localhost(:\d+)?$/.test(origin)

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

export const AppRoutes = Layer.mergeAll(
  ApiRoutes,
  DocsRoute,
  ActivityStreamRoute,
  OAuthCallbackRoute,
  ScreenshotsRoute,
  McpLive,
  StaticSiteRoute
).pipe(Layer.provide(NodeHttpServer.layerHttpServices))

export const HttpLive = Layer.merge(AppRoutes, CorsLive)

export const NodeServerLive = Layer.unwrap(Effect.gen(function*() {
  const config = yield* AppConfig
  return NodeHttpServer.layerServer(createServer, { port: config.port, host: "127.0.0.1" })
}))

export const ServerLive = HttpRouter.serve(Layer.merge(HttpLive, PartnerRoutes)).pipe(Layer.provide(NodeServerLive))
