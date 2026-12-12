import { Context, DateTime, Duration, Effect, Layer, Option, Predicate, Redacted, Schedule, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { ServiceNotConfigured, StringError } from "@open-seats/domain"
import { AppConfig } from "../AppConfig.ts"

// ---- requests --------------------------------------------------------------

/**
 * Options for `POST /v1/fetch` beyond the URL. Send none unless a page needs
 * it: String picks rendering, proxy tier and captcha handling from the URL,
 * and every extra (rendering, XHR capture, premium geography) costs more.
 */
export interface StringFetchOptions {
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS"
  /** Sent as given (string) or as JSON (object). Not allowed on GET / HEAD. */
  readonly body?: string | { readonly [key: string]: unknown }
  /** Forwarded request headers (direct fetch only; cannot be combined with `executeJS`). */
  readonly headers?: { readonly [name: string]: string }
  /** Always render in a browser. Billed at the browser rate (about 5x a plain request). */
  readonly executeJS?: boolean
  readonly waitUntil?: "domcontentloaded" | "load" | "networkidle0" | "networkidle2"
  /** Return the page's XHR / fetch() calls as `xhr`. Requires `executeJS: true`. */
  readonly captureXHR?: boolean | { readonly include?: ReadonlyArray<unknown>; readonly iframes?: boolean }
  /** ISO 3166-1 alpha-2 country to route the request through, e.g. "US". */
  readonly countryCode?: string
  /** Keep one IP address and the site's cookies across fetches. Not with `executeJS` / `captureXHR` / `actions`. */
  readonly sessionId?: string
  readonly privateSession?: boolean
  readonly sessionScope?: "host" | "site"
  readonly solveCaptcha?: boolean
  readonly followRedirects?: boolean
  readonly maxRedirects?: number
  /** Browser actions (click, type, wait, waitForResponse ...). Billed at the browser rate. */
  readonly actions?: ReadonlyArray<{ readonly [key: string]: unknown }>
}

export interface StringMarkdownOptions extends StringFetchOptions {
  /** Drop navigation, footers and other page chrome. */
  readonly mainContentOnly?: boolean
  readonly markdownMode?: "readable" | "full"
}

export interface StringSearchOptions {
  readonly engine?: "google" | "duckduckgo" | "brave"
  /** ISO 3166-1 alpha-2, default "US". */
  readonly country?: string
  readonly language?: string
  /** Place name to search from, e.g. "New York". Google only. */
  readonly location?: string
  /** Organic results wanted (1-300). Every results page fetched is billed as one search. */
  readonly searchCount?: number
  readonly dateRange?: "hour" | "day" | "week" | "month" | "year"
}

// ---- responses -------------------------------------------------------------

/** One XHR / fetch() call a rendered page made (`captureXHR`). Bodies are strings: parse them yourself. */
export const StringXhrEntry = Schema.Struct({
  resourceType: Schema.optional(Schema.String),
  request: Schema.Struct({
    url: Schema.String,
    method: Schema.optional(Schema.String),
    body: Schema.optional(Schema.String)
  }),
  response: Schema.optional(Schema.Struct({
    statusCode: Schema.optional(Schema.Number),
    body: Schema.optional(Schema.String),
    bodyEncoding: Schema.optional(Schema.String)
  }))
})
export type StringXhrEntry = typeof StringXhrEntry.Type

/** A fetched page (`format: "json"`). */
export interface StringPage {
  /** The destination's own HTTP status. A destination 404 / 403 / 5xx still arrives here: check it before using `data`. */
  readonly statusCode: number
  /** The URL the response was served from, after redirects. */
  readonly finalUrl: string
  /** Parsed JSON when the destination answered JSON, otherwise the body (HTML) as a string. */
  readonly data: unknown
  /** Captured XHR calls; empty unless `captureXHR` was set. */
  readonly xhr: ReadonlyArray<StringXhrEntry>
  readonly xhrTruncated: boolean
  /** What the call was billed as: "request_standard", "request_premium", "browser_standard", "browser_premium". */
  readonly billedAs: string | null
  readonly requestId: string | null
}

export interface StringMarkdown {
  readonly statusCode: number
  readonly finalUrl: string
  readonly markdown: string
  readonly billedAs: string | null
  readonly requestId: string | null
}

/**
 * Structured extraction (`jsonSchema`). `extracted: false` means String fell
 * back (e.g. "schema_mismatch", "body_too_large"); `data` is then the
 * unextracted page. Extraction adds a metered fee on top of the request.
 */
export interface StringExtraction {
  readonly extracted: boolean
  readonly reason: string | null
  readonly data: unknown
  readonly statusCode: number
  readonly finalUrl: string
  readonly billedAs: string | null
}

export const StringSearchResult = Schema.Struct({
  position: Schema.optional(Schema.Number),
  title: Schema.optional(Schema.String),
  /** Absent when Google linked the result only through a redirect. */
  url: Schema.optional(Schema.String),
  snippet: Schema.optional(Schema.String),
  source: Schema.optional(Schema.String)
})
export type StringSearchResult = typeof StringSearchResult.Type

export interface StringSearch {
  readonly results: ReadonlyArray<StringSearchResult>
  readonly zeroResults: boolean
}

/** The run envelope of a site integration call (`POST /v1/integrations/{site}/{action}`). */
export interface StringIntegrationRun {
  /** Rows in the action's published schema; decode them with your own Schema. */
  readonly data: ReadonlyArray<unknown>
  readonly failures: ReadonlyArray<{ readonly input: string; readonly error: string }>
  /** Web Access requests the action was billed for. */
  readonly billedRequests: number
}

/** Organization-wide Web Access usage over a window (`GET /v1/usage`). Reads are free. */
export interface StringUsage {
  readonly fetchRequests: number
  readonly searchRequests: number
  readonly browserSessions: number
  readonly spendUsd: number
}

// ---- service ---------------------------------------------------------------

/**
 * String's Web Access REST API (https://docs.usestring.ai): fetch any URL
 * without getting blocked, Google search, and typed site integrations.
 *
 * Every call fails with `ServiceNotConfigured` when STRING_API_KEY is not
 * set, and with `StringError` (String's `code` and HTTP `status`) when String
 * refuses or cannot complete the request. A destination's own error page is
 * not a `StringError`: it comes back as a page with that `statusCode`.
 *
 *   const string = yield* StringWebAccess
 *   const page = yield* string.fetch("https://api.lu.ma/discover/...")
 */
export class StringWebAccess extends Context.Service<StringWebAccess, {
  readonly configured: boolean
  /** One request, one page. A plain call costs $0.00025 on the Free / Starter rate. */
  fetch(url: string, options?: StringFetchOptions): Effect.Effect<StringPage, StringError | ServiceNotConfigured>
  /** The page as Markdown, for feeding a model. */
  fetchMarkdown(
    url: string,
    options?: StringMarkdownOptions
  ): Effect.Effect<StringMarkdown, StringError | ServiceNotConfigured>
  /** Fields extracted from the page into `jsonSchema` (a JSON Schema object) by String's model. */
  extract(
    url: string,
    jsonSchema: { readonly [key: string]: unknown },
    options?: StringFetchOptions
  ): Effect.Effect<StringExtraction, StringError | ServiceNotConfigured>
  /** Ranked web results for a query. $0.0012 per results page on the Free / Starter rate. */
  search(query: string, options?: StringSearchOptions): Effect.Effect<StringSearch, StringError | ServiceNotConfigured>
  /** A site integration action, e.g. `integration("eventbrite", "events", { slug })`. */
  integration(
    site: string,
    action: string,
    input: { readonly [key: string]: unknown }
  ): Effect.Effect<StringIntegrationRun, StringError | ServiceNotConfigured>
  /** Spend and request counts since `start` (default: 30 days ago; the window is at most 31 days). */
  usage(options?: { readonly start?: DateTime.Utc }): Effect.Effect<StringUsage, StringError | ServiceNotConfigured>
}>()("open-seats/StringWebAccess") {}

// ---- wire formats ----------------------------------------------------------

const nullish = <S extends Schema.Top>(schema: S) => Schema.optional(Schema.NullOr(schema))

const FetchEnvelope = Schema.Struct({
  statusCode: nullish(Schema.Number),
  data: Schema.optional(Schema.Unknown),
  finalUrl: nullish(Schema.String),
  xhr: nullish(Schema.Array(StringXhrEntry)),
  xhrTruncated: nullish(Schema.Boolean),
  extracted: nullish(Schema.Boolean),
  reason: nullish(Schema.String)
})

const ErrorBody = Schema.Struct({
  error: nullish(Schema.String),
  message: nullish(Schema.String),
  reason: nullish(Schema.String),
  code: nullish(Schema.String),
  errorType: nullish(Schema.String),
  retry_after_seconds: nullish(Schema.Number)
})

const SearchBody = Schema.Struct({
  results: nullish(Schema.Array(StringSearchResult)),
  zeroResults: nullish(Schema.Boolean)
})

const IntegrationBody = Schema.Struct({
  data: nullish(Schema.Array(Schema.Unknown)),
  failures: nullish(Schema.Array(Schema.Struct({ input: Schema.String, error: Schema.String }))),
  requests: nullish(Schema.Array(Schema.Unknown))
})

const UsageCounter = Schema.Struct({ requests: nullish(Schema.Number) })
const UsageBody = Schema.Struct({
  total: Schema.Struct({
    fetch: nullish(UsageCounter),
    search: nullish(UsageCounter),
    browser: nullish(Schema.Struct({ sessions: nullish(Schema.Number) })),
    spend: nullish(Schema.Number)
  })
})

const decodeFetchEnvelope = Schema.decodeUnknownOption(FetchEnvelope)
const decodeErrorBody = Schema.decodeUnknownOption(ErrorBody)
const decodeSearchBody = Schema.decodeUnknownOption(SearchBody)
const decodeIntegrationBody = Schema.decodeUnknownOption(IntegrationBody)
const decodeUsageBody = Schema.decodeUnknownOption(UsageBody)

// ---- implementation --------------------------------------------------------

/** What one HTTP exchange with String gave back, before it is interpreted. */
interface RawResponse {
  readonly status: number
  readonly headers: { readonly [name: string]: string | undefined }
  readonly text: string
}

/** A failed attempt, with what the retry policy needs to know. */
class Attempt {
  constructor(
    readonly error: StringError,
    readonly retryable: boolean,
    readonly retryAfter: Duration.Duration | null
  ) {}
}

const RETRYABLE_STATUS: ReadonlySet<number> = new Set([429, 500, 502, 503, 504])
const MAX_RETRIES = 2
const MAX_RETRY_WAIT = Duration.seconds(8)
/** String's own deadline for a destination is 60 s; give the round trip a little more. */
const REQUEST_TIMEOUT = Duration.seconds(100)

const parseJson = (text: string): Option.Option<unknown> => {
  try {
    const value: unknown = JSON.parse(text)
    return Option.some(value)
  } catch {
    return Option.none()
  }
}

const numberHeader = (value: string | undefined): Option.Option<number> => {
  if (value === undefined) return Option.none()
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Option.some(parsed) : Option.none()
}

const describe = (path: string, target: string | null) => (target === null ? path : `${path} for ${target}`)

/** Turns a non-2xx answer from String into a `StringError` with its code and status. */
const failureOf = (path: string, target: string | null, response: RawResponse): Attempt => {
  const body = Option.flatMap(parseJson(response.text), decodeErrorBody)
  const field = <K extends keyof typeof ErrorBody.Type>(key: K) =>
    Option.getOrNull(Option.flatMapNullishOr(body, (value) => value[key]))
  const message = field("message") ?? field("reason") ?? field("error")
  const code = field("code") ?? response.headers["x-string-refusal"] ?? field("errorType") ?? null
  const retryAfterMs = Option.orElse(
    numberHeader(response.headers["retry-after-ms"]),
    () => Option.map(numberHeader(response.headers["retry-after"]), (seconds) => seconds * 1000)
  )
  const hint = response.status === 401
    ? " (check STRING_API_KEY)"
    : response.status === 402
    ? " (the String balance is used up: add funds at https://portal.usestring.ai/usage)"
    : ""
  return new Attempt(
    new StringError({
      message: `String ${describe(path, target)} failed with HTTP ${response.status}: ${
        typeof message === "string" && message.length > 0 ? message : "no message"
      }${hint}`,
      code: typeof code === "string" ? code : null,
      status: response.status
    }),
    RETRYABLE_STATUS.has(response.status),
    Option.getOrNull(Option.map(retryAfterMs, (ms) => Duration.min(Duration.millis(ms), MAX_RETRY_WAIT)))
  )
}

const unreadable = (path: string, target: string | null, response: RawResponse, what: string) =>
  new StringError({
    message: `String ${describe(path, target)} answered HTTP ${response.status} but ${what}`,
    code: "unexpected_response",
    status: response.status
  })

const notConfigured = new ServiceNotConfigured({
  service: "string",
  message: "STRING_API_KEY is not set, so String Web Access (scanning the web for open seats) is unavailable"
})

const make = Effect.gen(function*() {
  const config = yield* AppConfig
  const client = yield* HttpClient.HttpClient
  const base = config.string.webAccessBase

  /** One authenticated request, retried on rate limits and upstream failures (failed requests are not billed). */
  const send = (
    key: Redacted.Redacted<string>,
    request: HttpClientRequest.HttpClientRequest,
    path: string,
    target: string | null
  ): Effect.Effect<RawResponse, StringError> =>
    client.execute(HttpClientRequest.bearerToken(request, Redacted.value(key))).pipe(
      Effect.flatMap((response) =>
        Effect.map(
          response.text,
          (text): RawResponse => ({ status: response.status, headers: response.headers, text })
        )
      ),
      Effect.timeoutOrElse({
        duration: REQUEST_TIMEOUT,
        orElse: () =>
          Effect.fail(
            new Attempt(
              new StringError({
                message: `String ${describe(path, target)} did not answer within ${
                  Duration.toSeconds(REQUEST_TIMEOUT)
                } s`,
                code: "timeout",
                status: null
              }),
              true,
              null
            )
          )
      }),
      Effect.catchTag("HttpClientError", (cause) =>
        Effect.fail(
          new Attempt(
            new StringError({
              message: `String ${describe(path, target)} could not be reached: ${cause.message}`,
              code: "transport",
              status: null
            }),
            true,
            null
          )
        )),
      Effect.flatMap((response) =>
        response.status >= 200 && response.status < 300
          ? Effect.succeed(response)
          : Effect.fail(failureOf(path, target, response))
      ),
      Effect.tapError((attempt) =>
        attempt.retryable && attempt.retryAfter !== null ? Effect.sleep(attempt.retryAfter) : Effect.void
      ),
      Effect.retry({
        schedule: Schedule.exponential("400 millis"),
        times: MAX_RETRIES,
        while: (attempt) => attempt.retryable
      }),
      Effect.mapError((attempt) => attempt.error)
    )

  const withKey = <A>(
    f: (key: Redacted.Redacted<string>) => Effect.Effect<A, StringError>
  ): Effect.Effect<A, StringError | ServiceNotConfigured> =>
    Option.match(config.string.apiKey, {
      onNone: () => Effect.fail(notConfigured),
      onSome: f
    })

  const post = (key: Redacted.Redacted<string>, path: string, body: unknown, target: string | null) =>
    send(key, HttpClientRequest.bodyJsonUnsafe(HttpClientRequest.post(`${base}${path}`), body), path, target)

  const destinationStatus = (response: RawResponse, envelope: number | null | undefined): number =>
    envelope ?? Option.getOrElse(numberHeader(response.headers["x-status-code"]), () => 200)

  const fetchJson = Effect.fnUntraced(function*(
    key: Redacted.Redacted<string>,
    url: string,
    body: { readonly [key: string]: unknown }
  ) {
    const response = yield* post(key, "/v1/fetch", { url, ...body, format: "json" }, url)
    const json = parseJson(response.text)
    if (Option.isNone(json)) {
      return yield* unreadable("/v1/fetch", url, response, "the body is not JSON")
    }
    return { response, json: json.value }
  })

  const fetch = Effect.fn("StringWebAccess.fetch")(function*(url: string, options?: StringFetchOptions) {
    return yield* withKey(Effect.fnUntraced(function*(key) {
      const { json, response } = yield* fetchJson(key, url, { ...options })
      const envelope = decodeFetchEnvelope(json)
      if (Option.isNone(envelope)) {
        return yield* unreadable("/v1/fetch", url, response, "the body is not a fetch envelope")
      }
      const page: StringPage = {
        statusCode: destinationStatus(response, envelope.value.statusCode),
        finalUrl: envelope.value.finalUrl ?? response.headers["x-final-url"] ?? url,
        data: envelope.value.data,
        xhr: envelope.value.xhr ?? [],
        xhrTruncated: envelope.value.xhrTruncated ?? false,
        billedAs: response.headers["x-billed-request-type"] ?? null,
        requestId: response.headers["x-request-id"] ?? null
      }
      return page
    }))
  })

  const fetchMarkdown = Effect.fn("StringWebAccess.fetchMarkdown")(
    function*(url: string, options?: StringMarkdownOptions) {
      return yield* withKey(Effect.fnUntraced(function*(key) {
        const response = yield* post(key, "/v1/fetch", { url, ...options, format: "markdown" }, url)
        const result: StringMarkdown = {
          statusCode: destinationStatus(response, null),
          finalUrl: response.headers["x-final-url"] ?? url,
          markdown: response.text,
          billedAs: response.headers["x-billed-request-type"] ?? null,
          requestId: response.headers["x-request-id"] ?? null
        }
        return result
      }))
    }
  )

  const extract = Effect.fn("StringWebAccess.extract")(function*(
    url: string,
    jsonSchema: { readonly [key: string]: unknown },
    options?: StringFetchOptions
  ) {
    return yield* withKey(Effect.fnUntraced(function*(key) {
      const { json, response } = yield* fetchJson(key, url, { ...options, jsonSchema })
      const billedAs = response.headers["x-billed-request-type"] ?? null
      const finalUrl = response.headers["x-final-url"] ?? url
      // A successful extraction is the bare object; a fallback is the fetch envelope with `extracted: false`.
      const applied = response.headers["x-json-schema-applied"]
      const envelope = decodeFetchEnvelope(json)
      const fellBack = applied === "false" ||
        (applied === undefined && Option.isSome(envelope) && envelope.value.extracted === false)
      if (fellBack && Option.isSome(envelope)) {
        const fallback: StringExtraction = {
          extracted: false,
          reason: envelope.value.reason ?? response.headers["x-json-schema-fallback-reason"] ?? null,
          data: envelope.value.data,
          statusCode: destinationStatus(response, envelope.value.statusCode),
          finalUrl: envelope.value.finalUrl ?? finalUrl,
          billedAs
        }
        return fallback
      }
      const extraction: StringExtraction = {
        extracted: true,
        reason: null,
        data: json,
        statusCode: destinationStatus(response, null),
        finalUrl,
        billedAs
      }
      return extraction
    }))
  })

  const search = Effect.fn("StringWebAccess.search")(function*(query: string, options?: StringSearchOptions) {
    return yield* withKey(Effect.fnUntraced(function*(key) {
      const response = yield* post(key, "/v1/search", { query, ...options }, query)
      const body = Option.flatMap(parseJson(response.text), decodeSearchBody)
      if (Option.isNone(body)) {
        return yield* unreadable("/v1/search", query, response, "the body is not a search response")
      }
      const result: StringSearch = {
        results: body.value.results ?? [],
        zeroResults: body.value.zeroResults ?? false
      }
      return result
    }))
  })

  const integration = Effect.fn("StringWebAccess.integration")(function*(
    site: string,
    action: string,
    input: { readonly [key: string]: unknown }
  ) {
    return yield* withKey(Effect.fnUntraced(function*(key) {
      const path = `/v1/integrations/${encodeURIComponent(site)}/${encodeURIComponent(action)}`
      const response = yield* post(key, path, input, null)
      const body = Option.flatMap(parseJson(response.text), decodeIntegrationBody)
      if (Option.isNone(body)) {
        return yield* unreadable(path, null, response, "the body is not a run envelope")
      }
      const run: StringIntegrationRun = {
        data: body.value.data ?? [],
        failures: body.value.failures ?? [],
        billedRequests: body.value.requests?.length ?? 0
      }
      return run
    }))
  })

  const usage = Effect.fn("StringWebAccess.usage")(function*(options?: { readonly start?: DateTime.Utc }) {
    return yield* withKey(Effect.fnUntraced(function*(key) {
      const start = options?.start ?? DateTime.subtract(yield* DateTime.now, { days: 30 })
      const request = HttpClientRequest.get(`${base}/v1/usage`, {
        urlParams: { start: DateTime.formatIsoDateUtc(start), granularity: "day" }
      })
      const response = yield* send(key, request, "/v1/usage", null)
      const body = Option.flatMap(parseJson(response.text), decodeUsageBody)
      if (Option.isNone(body)) {
        return yield* unreadable("/v1/usage", null, response, "the body is not a usage report")
      }
      const total = body.value.total
      const report: StringUsage = {
        fetchRequests: total.fetch?.requests ?? 0,
        searchRequests: total.search?.requests ?? 0,
        browserSessions: total.browser?.sessions ?? 0,
        spendUsd: total.spend ?? 0
      }
      return report
    }))
  })

  return StringWebAccess.of({
    configured: Option.isSome(config.string.apiKey),
    fetch,
    fetchMarkdown,
    extract,
    search,
    integration,
    usage
  })
})

/** Reads a string page body, for sources that parse HTML. `None` when the destination answered JSON. */
export const pageText = (page: StringPage): Option.Option<string> =>
  Predicate.isString(page.data) ? Option.some(page.data) : Option.none()

export const StringWebAccessLive: Layer.Layer<StringWebAccess, never, AppConfig> = Layer.effect(
  StringWebAccess,
  make
).pipe(Layer.provide(FetchHttpClient.layer))
