import { Context, DateTime, Duration, Effect, Layer, Option, Predicate, Redacted, Schedule, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { ServiceNotConfigured, StringError } from "@open-seats/domain"
import { AppConfig } from "../AppConfig.ts"

export interface StringFetchOptions {
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS"
  readonly body?: string | { readonly [key: string]: unknown }
  readonly headers?: { readonly [name: string]: string }
  readonly executeJS?: boolean
  readonly waitUntil?: "domcontentloaded" | "load" | "networkidle0" | "networkidle2"
  readonly captureXHR?: boolean | { readonly include?: ReadonlyArray<unknown>; readonly iframes?: boolean }
  readonly countryCode?: string
  readonly sessionId?: string
  readonly privateSession?: boolean
  readonly sessionScope?: "host" | "site"
  readonly solveCaptcha?: boolean
  readonly followRedirects?: boolean
  readonly maxRedirects?: number
  readonly actions?: ReadonlyArray<{ readonly [key: string]: unknown }>
}

export interface StringMarkdownOptions extends StringFetchOptions {
  readonly mainContentOnly?: boolean
  readonly markdownMode?: "readable" | "full"
}

export interface StringSearchOptions {
  readonly engine?: "google" | "duckduckgo" | "brave"
  readonly country?: string
  readonly language?: string
  readonly location?: string
  readonly searchCount?: number
  readonly dateRange?: "hour" | "day" | "week" | "month" | "year"
}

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

export interface StringPage {
  readonly statusCode: number
  readonly finalUrl: string
  readonly data: unknown
  readonly xhr: ReadonlyArray<StringXhrEntry>
  readonly xhrTruncated: boolean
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
  url: Schema.optional(Schema.String),
  snippet: Schema.optional(Schema.String),
  source: Schema.optional(Schema.String)
})
export type StringSearchResult = typeof StringSearchResult.Type

export interface StringSearch {
  readonly results: ReadonlyArray<StringSearchResult>
  readonly zeroResults: boolean
}

export interface StringIntegrationRun {
  readonly data: ReadonlyArray<unknown>
  readonly failures: ReadonlyArray<{ readonly input: string; readonly error: string }>
  readonly billedRequests: number
}

export interface StringUsage {
  readonly fetchRequests: number
  readonly searchRequests: number
  readonly browserSessions: number
  readonly spendUsd: number
}

export class StringWebAccess extends Context.Service<StringWebAccess, {
  readonly configured: boolean
  fetch(url: string, options?: StringFetchOptions): Effect.Effect<StringPage, StringError | ServiceNotConfigured>
  fetchMarkdown(
    url: string,
    options?: StringMarkdownOptions
  ): Effect.Effect<StringMarkdown, StringError | ServiceNotConfigured>
  extract(
    url: string,
    jsonSchema: { readonly [key: string]: unknown },
    options?: StringFetchOptions
  ): Effect.Effect<StringExtraction, StringError | ServiceNotConfigured>
  search(query: string, options?: StringSearchOptions): Effect.Effect<StringSearch, StringError | ServiceNotConfigured>
  integration(
    site: string,
    action: string,
    input: { readonly [key: string]: unknown }
  ): Effect.Effect<StringIntegrationRun, StringError | ServiceNotConfigured>
  usage(options?: { readonly start?: DateTime.Utc }): Effect.Effect<StringUsage, StringError | ServiceNotConfigured>
}>()("open-seats/StringWebAccess") {}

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

interface RawResponse {
  readonly status: number
  readonly headers: { readonly [name: string]: string | undefined }
  readonly text: string
}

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

export const pageText = (page: StringPage): Option.Option<string> =>
  Predicate.isString(page.data) ? Option.some(page.data) : Option.none()

export const StringWebAccessLive: Layer.Layer<StringWebAccess, never, AppConfig> = Layer.effect(
  StringWebAccess,
  make
).pipe(Layer.provide(FetchHttpClient.layer))
