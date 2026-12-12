import { DateTime, Effect, Option, Redacted, Schema } from "effect"
import { type HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { createHash, randomBytes } from "node:crypto"
import type { AppConfigShape } from "../AppConfig.ts"

/**
 * OAuth 2.1 authorization code + PKCE (S256) for the Bilt Member MCP's public
 * client. Pure helpers and the two token-endpoint calls; `BiltMemberLive`
 * decides what to store and when to refresh.
 */

type BiltMcpConfig = AppConfigShape["biltMcp"]

// ---- what we keep in KeyValue ------------------------------------------------

/** KeyValue key for the member's tokens. */
export const tokensKey = "bilt:tokens"
/** KeyValue key for sign-ins that have started and not yet come back. */
export const pendingSignInsKey = "bilt:oauth:pending"

export const StoredTokens = Schema.Struct({
  accessToken: Schema.RedactedFromValue(Schema.String),
  accessTokenExpiresAt: Schema.DateTimeUtcFromString,
  refreshToken: Schema.NullOr(Schema.RedactedFromValue(Schema.String)),
  /** null when Bilt did not say how long the refresh token lasts. */
  refreshTokenExpiresAt: Schema.NullOr(Schema.DateTimeUtcFromString)
})
export type StoredTokens = typeof StoredTokens.Type
export const StoredTokensJson = Schema.fromJsonString(StoredTokens)

export const PendingSignIn = Schema.Struct({
  state: Schema.String,
  codeVerifier: Schema.String,
  createdAt: Schema.DateTimeUtcFromString
})
export type PendingSignIn = typeof PendingSignIn.Type
export const PendingSignInsJson = Schema.fromJsonString(Schema.Array(PendingSignIn))

/** A started sign-in can be finished for this long (phone code, consent screen, pasting the URL back). */
export const pendingSignInTtlMillis = 15 * 60_000
/** Sign-ins started in other tabs are remembered too, up to this many. */
export const maxPendingSignIns = 5

// ---- PKCE ---------------------------------------------------------------------

const base64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url")

/** The S256 challenge for a verifier (RFC 7636 §4.2). */
export const codeChallengeOf = (codeVerifier: string): string =>
  base64Url(createHash("sha256").update(codeVerifier, "ascii").digest())

/** A fresh state and PKCE verifier from the OS random source. */
export const makePkce = Effect.sync(() => {
  const codeVerifier = base64Url(randomBytes(48))
  return {
    state: base64Url(randomBytes(24)),
    codeVerifier,
    codeChallenge: codeChallengeOf(codeVerifier)
  }
})

/** The Bilt authorization URL the member's browser opens. */
export const authorizationUrl = (
  config: BiltMcpConfig,
  options: { readonly state: string; readonly codeChallenge: string }
): string => {
  const url = new URL(config.authorizationEndpoint)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("client_id", config.clientId)
  url.searchParams.set("redirect_uri", config.redirectUri)
  url.searchParams.set("scope", config.scope)
  url.searchParams.set("state", options.state)
  url.searchParams.set("code_challenge", options.codeChallenge)
  url.searchParams.set("code_challenge_method", "S256")
  // RFC 8707: the token is for the MCP server and nothing else.
  url.searchParams.set("resource", config.url)
  return url.toString()
}

// ---- token endpoint -----------------------------------------------------------

/** Bilt answered the token request with an OAuth error (`invalid_grant`, ...). */
export class OAuthRejected extends Schema.TaggedError<OAuthRejected>()("OAuthRejected", {
  error: Schema.String,
  description: Schema.NullOr(Schema.String),
  status: Schema.Int
}) {}

/** The token endpoint could not be reached or answered something that is not OAuth. */
export class OAuthUnavailable extends Schema.TaggedError<OAuthUnavailable>()("OAuthUnavailable", {
  message: Schema.String
}) {}

const TokenResponse = Schema.Struct({
  access_token: Schema.RedactedFromValue(Schema.String),
  expires_in: Schema.Finite,
  refresh_token: Schema.optional(Schema.NullOr(Schema.RedactedFromValue(Schema.String))),
  refresh_expires_in: Schema.optional(Schema.NullOr(Schema.Finite))
})

const OAuthErrorBody = Schema.Struct({
  error: Schema.String,
  error_description: Schema.optional(Schema.NullOr(Schema.String))
})

/**
 * One form-encoded POST to the token endpoint. Never retried: an authorization
 * code is single use and refresh tokens rotate, so a blind resend can turn a
 * lost response into a rejected grant.
 */
const requestTokens = Effect.fnUntraced(function*(
  http: HttpClient.HttpClient,
  config: BiltMcpConfig,
  form: Record<string, string>,
  /** The refresh token in use, kept when Bilt does not send a new one. */
  previous: { readonly refreshToken: Redacted.Redacted<string>; readonly refreshTokenExpiresAt: DateTime.Utc | null } | null
): Effect.fn.Return<StoredTokens, OAuthRejected | OAuthUnavailable> {
  const response = yield* HttpClientRequest.post(config.tokenEndpoint).pipe(
    HttpClientRequest.acceptJson,
    HttpClientRequest.bodyUrlParams(form),
    http.execute,
    Effect.timeout("20 seconds"),
    Effect.mapError((error) => new OAuthUnavailable({ message: `Bilt's sign-in service did not answer (${error.message})` }))
  )
  if (response.status < 200 || response.status >= 300) {
    const body = yield* response.json.pipe(Effect.option)
    const rejected = Option.flatMap(body, Schema.decodeUnknownOption(OAuthErrorBody))
    return yield* Option.match(rejected, {
      onNone: () => new OAuthUnavailable({ message: `Bilt's sign-in service answered ${response.status}` }),
      onSome: (e) =>
        new OAuthRejected({ error: e.error, description: e.error_description ?? null, status: response.status })
    })
  }
  const tokens = yield* HttpClientResponse.schemaBodyJson(TokenResponse)(response).pipe(
    Effect.mapError(() => new OAuthUnavailable({ message: "Bilt's sign-in service sent a token response we could not read" }))
  )
  const now = yield* DateTime.now
  const refreshToken = tokens.refresh_token ?? previous?.refreshToken ?? null
  const refreshTokenExpiresAt = tokens.refresh_token
    // Keycloak sends 0 for refresh tokens that do not expire on a timer.
    ? tokens.refresh_expires_in && tokens.refresh_expires_in > 0
      ? DateTime.addDuration(now, tokens.refresh_expires_in * 1000)
      : null
    : previous?.refreshTokenExpiresAt ?? null
  const stored: StoredTokens = {
    accessToken: tokens.access_token,
    accessTokenExpiresAt: DateTime.addDuration(now, tokens.expires_in * 1000),
    refreshToken,
    refreshTokenExpiresAt
  }
  return stored
})

/** Exchanges the authorization code from the redirect for tokens. */
export const exchangeCode = (
  http: HttpClient.HttpClient,
  config: BiltMcpConfig,
  input: { readonly code: string; readonly codeVerifier: string }
) =>
  requestTokens(http, config, {
    grant_type: "authorization_code",
    client_id: config.clientId,
    code: input.code,
    redirect_uri: config.redirectUri,
    code_verifier: input.codeVerifier,
    resource: config.url
  }, null)

/** Trades the refresh token for a new access token (and usually a new refresh token). */
export const refreshTokens = (
  http: HttpClient.HttpClient,
  config: BiltMcpConfig,
  current: { readonly refreshToken: Redacted.Redacted<string>; readonly refreshTokenExpiresAt: DateTime.Utc | null }
) =>
  requestTokens(http, config, {
    grant_type: "refresh_token",
    client_id: config.clientId,
    refresh_token: Redacted.value(current.refreshToken),
    resource: config.url
  }, current)
