import { BiltAuthError, BiltMcpError, BiltNotConnected, BiltRateLimited, type BiltProfile } from "@open-seats/domain"
import { DateTime, Effect, Layer, Option, Redacted, Schema, Semaphore } from "effect"
import { HttpClient } from "effect/http"
import { AppConfig } from "../AppConfig.ts"
import { makeMemberTokenStore } from "./MemberTokenStore.ts"
import { BiltMember } from "./BiltMember.ts"
import { makeMcpConnections, McpFailure } from "./BiltMcpConnection.ts"
import * as OAuth from "./BiltOAuth.ts"
import { extractProfileFields } from "./BiltProfileExtract.ts"
import { looksMutating, looksReadOnly, selectProfileTools, type ListedTool } from "./BiltProfileTools.ts"

const signInRequired = () => new BiltNotConnected({ message: "Sign in to Bilt to read your account." })
const mcpError = (message: string, code: string | null = null) => new BiltMcpError({ message, code })
const mapFailure = (error: McpFailure) => error.kind === "rateLimited"
  ? new BiltRateLimited({ retryAfterSeconds: 60 })
  : mcpError(error.message, error.kind)

export const BiltMemberLive = Layer.effect(BiltMember, Effect.gen(function*() {
  const config = (yield* AppConfig).biltMcp
  const kv = yield* makeMemberTokenStore
  const http = yield* HttpClient.HttpClient
  const mcp = yield* makeMcpConnections(config.url)
  const lock = yield* Semaphore.make(1)
  let cachedProfile: BiltProfile | undefined
  let recentCalls: number[] = []

  const getTokens = kv.get(OAuth.tokensKey).pipe(Effect.flatMap(Option.match({
    onNone: () => Effect.succeed(null),
    onSome: (raw) => Schema.decodeUnknownEffect(OAuth.StoredTokensJson)(raw).pipe(Effect.orDie)
  })))
  const saveTokens = (tokens: OAuth.StoredTokens) => Schema.encodeEffect(OAuth.StoredTokensJson)(tokens).pipe(
    Effect.orDie, Effect.flatMap(raw => kv.set(OAuth.tokensKey, raw))
  )
  const clearTokens = Effect.gen(function*() {
    cachedProfile = undefined
    yield* kv.remove(OAuth.tokensKey)
    yield* mcp.drop
  })
  const pending = Effect.gen(function*() {
    const now = DateTime.toEpochMillis(yield* DateTime.now)
    const raw = yield* kv.get(OAuth.pendingSignInsKey)
    if (Option.isNone(raw)) return []
    const entries = yield* Schema.decodeUnknownEffect(OAuth.PendingSignInsJson)(raw.value).pipe(Effect.orDie)
    return entries.filter(item => now - DateTime.toEpochMillis(item.createdAt) < OAuth.pendingSignInTtlMillis)
  })
  const savePending = (entries: readonly OAuth.PendingSignIn[]) => Schema.encodeEffect(OAuth.PendingSignInsJson)(entries).pipe(
    Effect.orDie, Effect.flatMap(raw => kv.set(OAuth.pendingSignInsKey, raw))
  )
  const connection = Effect.gen(function*() {
    const tokens = yield* getTokens
    const tools = yield* mcp.tools
    const now = DateTime.toEpochMillis(yield* DateTime.now)
    const connected = tokens !== null && (DateTime.toEpochMillis(tokens.accessTokenExpiresAt) > now ||
      (tokens.refreshToken !== null && (tokens.refreshTokenExpiresAt === null || DateTime.toEpochMillis(tokens.refreshTokenExpiresAt) > now)))
    return {
      connected, accessTokenExpiresAt: tokens?.accessTokenExpiresAt ?? null,
      refreshTokenExpiresAt: tokens?.refreshTokenExpiresAt ?? null, toolCount: Option.getOrNull(Option.map(tools, list => list.length))
    }
  })
  const accessToken = Effect.fn("BiltMember.accessToken")(function*(force = false) {
    const tokens = yield* getTokens
    if (!tokens) return yield* signInRequired()
    const now = DateTime.toEpochMillis(yield* DateTime.now)
    if (!force && DateTime.toEpochMillis(tokens.accessTokenExpiresAt) > now + 60_000) return tokens.accessToken
    if (!tokens.refreshToken || (tokens.refreshTokenExpiresAt && DateTime.toEpochMillis(tokens.refreshTokenExpiresAt) <= now)) {
      yield* clearTokens
      return yield* signInRequired()
    }
    const next = yield* OAuth.refreshTokens(http, config, {
      refreshToken: tokens.refreshToken, refreshTokenExpiresAt: tokens.refreshTokenExpiresAt
    }).pipe(Effect.catchTags({
      OAuthRejected: e => e.error === "invalid_grant" ? clearTokens.pipe(Effect.andThen(Effect.fail(signInRequired()))) :
        Effect.fail(mcpError("Bilt rejected the token refresh.", e.error)),
      OAuthUnavailable: e => Effect.fail(mcpError(e.message))
    }))
    yield* saveTokens(next)
    yield* mcp.drop
    return next.accessToken
  })
  // All callers hold the account lock. Retry a read once if the server lost its session or rejected its token.
  const read = <A>(f: (token: Redacted.Redacted<string>) => Effect.Effect<A, McpFailure>) => Effect.gen(function*() {
    const token = yield* accessToken()
    return yield* f(token).pipe(Effect.catch(e => Effect.gen(function*() {
      if (e.kind !== "unauthorized" && e.kind !== "session") return yield* mapFailure(e)
      yield* mcp.drop
      const next = e.kind === "unauthorized" ? yield* accessToken(true) : token
      return yield* f(next).pipe(Effect.mapError(mapFailure))
    })))
  })
  const listTools = read(token => Effect.gen(function*() {
    const cached = yield* mcp.tools
    if (Option.isSome(cached)) return cached.value
    const tools = yield* mcp.use(Redacted.value(token), async (client, signal) => {
      const found: ListedTool[] = []
      const cursors = new Set<string>()
      let cursor: string | undefined
      do {
        const page = await client.listTools(cursor ? { cursor } : {}, { signal })
        for (const tool of page.tools) found.push({
          name: tool.name, description: tool.description ?? null,
          mutates: looksMutating(tool.name) || tool.annotations?.readOnlyHint === false || tool.annotations?.destructiveHint === true ||
            (tool.annotations?.readOnlyHint !== true && !looksReadOnly(tool.name)),
          requiredArguments: tool.inputSchema.required ?? []
        })
        cursor = page.nextCursor
        if (cursor && cursors.has(cursor)) break
        if (cursor) cursors.add(cursor)
      } while (cursor)
      return found
    })
    yield* mcp.setTools(Redacted.value(token), tools)
    return tools
  }))
  const invoke = Effect.fn("BiltMember.readTool")(function*(name: string, args: Record<string, unknown>) {
    const result = yield* read(token => Effect.gen(function*() {
      const now = DateTime.toEpochMillis(yield* DateTime.now)
      recentCalls = recentCalls.filter(t => now - t < 60_000)
      if (recentCalls.length >= 54) return yield* new McpFailure({ kind: "rateLimited", message: "Bilt account read limit reached." })
      recentCalls.push(now)
      return yield* mcp.use(Redacted.value(token), (client, signal) => client.callTool({ name, arguments: args }, undefined, { signal }))
    }))
    const body = yield* Schema.decodeUnknownEffect(ToolResponse)(result).pipe(Effect.mapError(() => mcpError("Unreadable Bilt tool response.")))
    const text = body.content.flatMap(block => block.type === "text" && block.text ? [block.text] : []).join("\n")
    if (body.isError) {
      const code = text.match(/\[([A-Z_]+)\]/)?.[1] ?? null
      if (code === "RATE_LIMITED") return yield* new BiltRateLimited({ retryAfterSeconds: 60 })
      return yield* mcpError("Bilt could not complete the account lookup.", code)
    }
    const data = body.structuredContent ?? Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text))
    return { isError: false, text, data }
  })
  return BiltMember.of({
    beginSignIn: lock.withPermit(Effect.gen(function*() {
      const pkce = yield* OAuth.makePkce
      const entries = yield* pending
      yield* savePending([...entries, { ...pkce, createdAt: yield* DateTime.now }].slice(-OAuth.maxPendingSignIns))
      return { authorizationUrl: OAuth.authorizationUrl(config, pkce) }
    })),
    completeSignIn: ({ code, state }) => lock.withPermit(Effect.gen(function*() {
      const entries = yield* pending
      const entry = entries.find(e => e.state === state)
      if (!entry) return yield* new BiltAuthError({ message: "This sign-in expired or was already used. Start a new sign-in." })
      yield* savePending(entries.filter(e => e.state !== state))
      const tokens = yield* OAuth.exchangeCode(http, config, { code, codeVerifier: entry.codeVerifier }).pipe(
        Effect.mapError(() => new BiltAuthError({ message: "Bilt could not finish sign-in. Start a new sign-in." })))
      yield* clearTokens
      yield* saveTokens(tokens)
      return yield* connection
    })),
    connection: lock.withPermit(connection),
    disconnect: lock.withPermit(Effect.gen(function*() {
      yield* clearTokens
      yield* kv.remove(OAuth.pendingSignInsKey)
      return yield* connection
    })),
    listTools: lock.withPermit(listTools),
    callTool: (name, args = {}) => lock.withPermit(Effect.gen(function*() {
      const tools = yield* listTools
      if (!tools.some(tool => tool.name === name && !tool.mutates)) {
        return yield* mcpError("Open Seats supports read-only Bilt tools.", "READ_ONLY")
      }
      return yield* invoke(name, args)
    })),
    profile: options => lock.withPermit(Effect.gen(function*() {
      yield* accessToken()
      const now = yield* DateTime.now
      if (cachedProfile && !options?.refresh && DateTime.toEpochMillis(now) - DateTime.toEpochMillis(cachedProfile.fetchedAt) < 300_000) return cachedProfile
      const tools = selectProfileTools(yield* listTools)
      const sources = yield* Effect.forEach(tools, ({ tool }) => invoke(tool.name, {}).pipe(Effect.map(result => ({ ...result, tool: tool.name }))))
      cachedProfile = { ...extractProfileFields(sources), fetchedAt: now }
      return cachedProfile
    }))
  })
}))

const ToolResponse = Schema.Struct({
  content: Schema.Array(Schema.Struct({ type: Schema.String, text: Schema.optional(Schema.String) })),
  structuredContent: Schema.optional(Schema.Unknown),
  isError: Schema.optional(Schema.Boolean)
})
