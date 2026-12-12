import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js"
import { StreamableHTTPClientTransport, StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js"
import { Effect, Option, Ref, Schema, type Scope, Semaphore } from "effect"
import type { ListedTool } from "./BiltProfileTools.ts"

/**
 * The one MCP client connection to the Bilt Member MCP server: the official
 * SDK `Client` over Streamable HTTP with the member's bearer token. A
 * connection belongs to the access token it was opened with; a new token, a
 * dropped session or a 401 means a new connection. Closed when the scope ends.
 */

/** Why an MCP request did not produce a result. `BiltMemberLive` maps these to the domain errors. */
export class McpFailure extends Schema.TaggedError<McpFailure>()("McpFailure", {
  kind: Schema.Literals([
    /** 401: the token is missing, expired or revoked. */
    "unauthorized",
    /** The server no longer knows our session (404, or 400 naming the session). */
    "session",
    /** 429 from the endpoint itself. */
    "rateLimited",
    /** The network, a 5xx, or the connection closing under a request. */
    "transport",
    "timeout",
    /** A JSON-RPC error or any other HTTP status. */
    "protocol"
  ]),
  message: Schema.String
}) {}

const clip = (text: string): string => (text.length > 300 ? `${text.slice(0, 300)}…` : text)

const classify = (cause: unknown): McpFailure => {
  if (cause instanceof UnauthorizedError) {
    return new McpFailure({ kind: "unauthorized", message: "Bilt did not accept the access token" })
  }
  if (cause instanceof StreamableHTTPError) {
    const status = cause.code
    if (status === 401) return new McpFailure({ kind: "unauthorized", message: "Bilt did not accept the access token" })
    if (status === 404 || (status === 400 && /session/i.test(cause.message))) {
      return new McpFailure({ kind: "session", message: "The Bilt MCP session ended" })
    }
    if (status === 429) return new McpFailure({ kind: "rateLimited", message: clip(cause.message) })
    if (status !== undefined && status >= 500) {
      return new McpFailure({ kind: "transport", message: `Bilt MCP answered HTTP ${status}` })
    }
    return new McpFailure({ kind: "protocol", message: clip(`Bilt MCP answered HTTP ${status ?? "?"}: ${cause.message}`) })
  }
  if (cause instanceof McpError) {
    if (cause.code === ErrorCode.RequestTimeout) {
      return new McpFailure({ kind: "timeout", message: "Bilt MCP did not answer in time" })
    }
    if (cause.code === ErrorCode.ConnectionClosed) {
      return new McpFailure({ kind: "transport", message: "The connection to Bilt MCP closed" })
    }
    return new McpFailure({ kind: "protocol", message: clip(cause.message) })
  }
  return new McpFailure({
    kind: "transport",
    message: clip(`Could not reach Bilt MCP: ${cause instanceof Error ? cause.message : String(cause)}`)
  })
}

interface LiveConnection {
  readonly token: string
  readonly client: Client
  readonly transport: StreamableHTTPClientTransport
  /** `tools/list`, cached for the life of this connection. */
  readonly tools: Option.Option<ReadonlyArray<ListedTool>>
}

export interface McpConnections {
  /**
   * Runs one request with a client authenticated by `token`, connecting first
   * (and closing a connection opened with another token) when needed.
   */
  use<A>(token: string, f: (client: Client, signal: AbortSignal) => Promise<A>): Effect.Effect<A, McpFailure>
  /** Closes the current connection, if there is one. */
  readonly drop: Effect.Effect<void>
  readonly tools: Effect.Effect<Option.Option<ReadonlyArray<ListedTool>>>
  /** Remembers the tool list on the connection opened with `token`, if it is still the current one. */
  setTools(token: string, tools: ReadonlyArray<ListedTool>): Effect.Effect<void>
}

/** How long the `initialize` handshake may take. */
const connectTimeoutMillis = 20_000

export const makeMcpConnections = Effect.fnUntraced(function*(
  url: string
): Effect.fn.Return<McpConnections, never, Scope.Scope> {
  const current = yield* Ref.make(Option.none<LiveConnection>())
  // One connect or close at a time, so two callers never open two sessions.
  const lock = yield* Semaphore.make(1)

  const close = (connection: LiveConnection) =>
    Effect.promise(async () => {
      // Tell the server the session is over (it may not support that), then close the transport.
      await connection.transport.terminateSession().catch(() => undefined)
      await connection.client.close().catch(() => undefined)
    })

  const closeCurrent = Effect.gen(function*() {
    const previous = yield* Ref.getAndSet(current, Option.none())
    if (Option.isSome(previous)) yield* close(previous.value)
  })

  const connect = (token: string) =>
    Effect.tryPromise({
      try: async (signal) => {
        const transport = new StreamableHTTPClientTransport(new URL(url), {
          requestInit: { headers: { Authorization: `Bearer ${token}` } }
        })
        const client = new Client({ name: "open-seats", version: "0.1.0" })
        try {
          await client.connect(transport, { signal, timeout: connectTimeoutMillis })
        } catch (cause) {
          await client.close().catch(() => undefined)
          throw cause
        }
        const connection: LiveConnection = { token, client, transport, tools: Option.none() }
        return connection
      },
      catch: classify
    })

  const acquire = (token: string) =>
    lock.withPermit(
      Effect.gen(function*() {
        const existing = yield* Ref.get(current)
        if (Option.isSome(existing) && existing.value.token === token) return existing.value
        yield* closeCurrent
        const connection = yield* connect(token)
        yield* Ref.set(current, Option.some(connection))
        return connection
      })
    )

  const use = <A>(token: string, f: (client: Client, signal: AbortSignal) => Promise<A>) =>
    Effect.flatMap(acquire(token), (connection) =>
      Effect.tryPromise({
        try: (signal) => f(connection.client, signal),
        catch: classify
      }))

  yield* Effect.addFinalizer(() => closeCurrent)

  return {
    use,
    drop: lock.withPermit(closeCurrent),
    tools: Effect.map(Ref.get(current), Option.flatMap((connection) => connection.tools)),
    setTools: (token, tools) =>
      Ref.update(
        current,
        Option.map((connection) =>
          connection.token === token ? { ...connection, tools: Option.some(tools) } : connection
        )
      )
  }
})
