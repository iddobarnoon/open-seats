import { NodeHttpServer } from "@effect/platform-node"
import { Config, Effect, Layer, Option, Redacted, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createHash, timingSafeEqual } from "node:crypto"
import { createServer } from "node:http"
import { ConnectorMcpRoutes } from "./McpLive.ts"

class ConnectorConfigError extends Schema.TaggedError<ConnectorConfigError>()("ConnectorConfigError", {
  message: Schema.String
}) {}

const digest = (value: string) => createHash("sha256").update(value).digest()

const connectorRoutes = (token: Redacted.Redacted<string>) => {
  const expected = digest(Redacted.value(token))
  const authenticate = HttpRouter.middleware((handler) => Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const match = /^Bearer ([A-Za-z0-9_-]+)$/i.exec(request.headers.authorization ?? "")
    if (!match?.[1] || !timingSafeEqual(expected, digest(match[1]))) {
      return HttpServerResponse.empty({ status: 401, headers: { "www-authenticate": "Bearer" } })
    }
    return yield* handler
  }), { global: true })
  return Layer.merge(ConnectorMcpRoutes, authenticate)
}

// Only this loopback listener is intended for an HTTPS tunnel. It shares the
// marketplace with the website but has its own router and MCP tool registry.
export const AgentConnectorLive = Layer.unwrap(Effect.gen(function*() {
  const token = yield* Config.Redacted("AGENT_MCP_TOKEN").pipe(Config.option)
  if (Option.isNone(token) || Redacted.value(token.value) === "") return Layer.empty
  if (!/^[A-Za-z0-9_-]{32,}$/.test(Redacted.value(token.value))) {
    return yield* new ConnectorConfigError({ message: "AGENT_MCP_TOKEN needs at least 32 URL-safe characters." })
  }
  const port = yield* Config.Port("AGENT_MCP_PORT").pipe(Config.withDefault(45455))
  return HttpRouter.serve(connectorRoutes(token.value), { disableLogger: true }).pipe(
    Layer.provide(NodeHttpServer.layerServer(createServer, { port, host: "127.0.0.1" }))
  )
}))
