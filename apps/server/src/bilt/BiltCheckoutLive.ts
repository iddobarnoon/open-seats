import { Clock, Effect, Layer, Option, Redacted, Ref, Schedule, Schema, Semaphore } from "effect"
import {
  FetchHttpClient,
  HttpClient,
  type HttpClientError,
  HttpClientRequest,
  HttpClientResponse
} from "effect/http"
import { BiltCheckoutError, ServiceNotConfigured } from "@open-seats/domain"
import { AppConfig } from "../AppConfig.ts"
import { BiltCheckout, type CheckoutSession, type CreateCheckoutInput, type RefundResult } from "./BiltCheckout.ts"

// ---- vendor schemas ---------------------------------------------------------

/** Keycloak client-credentials response. The token never leaves `Redacted`. */
const TokenResponse = Schema.Struct({
  access_token: Schema.RedactedFromValue(Schema.String),
  expires_in: Schema.Finite
})

/** Keycloak's error body on the token endpoint. */
const TokenErrorBody = Schema.Struct({
  error: Schema.String,
  error_description: Schema.optional(Schema.NullOr(Schema.String))
})

/** The `CheckoutSession` projection, as returned by create (with launch material) and by reads (without). */
const SessionEnvelope = Schema.Struct({
  data: Schema.Struct({
    sessionId: Schema.String,
    status: Schema.String,
    amounts: Schema.optional(Schema.NullOr(Schema.Struct({
      subtotalCents: Schema.optional(Schema.NullOr(Schema.Int))
    }))),
    checkoutPaymentId: Schema.optional(Schema.NullOr(Schema.String)),
    launchCode: Schema.optional(Schema.NullOr(Schema.RedactedFromValue(Schema.String))),
    launchCodeExpiresAt: Schema.optional(Schema.NullOr(Schema.DateTimeUtcFromString)),
    expiresAt: Schema.optional(Schema.NullOr(Schema.DateTimeUtcFromString))
  })
})

const RefundEnvelope = Schema.Struct({
  data: Schema.Struct({
    status: Schema.String,
    refundId: Schema.optional(Schema.NullOr(Schema.String))
  })
})

/**
 * Bilt's error envelope. Checked against staging on 2026-12-12: `source` and
 * `requestId` can be null, and `409 DUPLICATE_ORDER` adds a top-level
 * `existingSession`.
 */
const CheckoutErrorBody = Schema.Struct({
  error: Schema.Struct({
    code: Schema.String,
    message: Schema.optional(Schema.NullOr(Schema.String)),
    requestId: Schema.optional(Schema.NullOr(Schema.String))
  }),
  existingSession: Schema.optional(Schema.NullOr(Schema.Struct({
    sessionId: Schema.optional(Schema.NullOr(Schema.String))
  })))
})

/** The API gateway in front of checkout-svc rejects bad tokens with its own shape: `{ code: 401, message }`. */
const GatewayErrorBody = Schema.Struct({
  message: Schema.String
})

// ---- helpers ----------------------------------------------------------------

/** Refresh the token this long before Bilt says it expires. */
const tokenRefreshMarginMillis = 60_000

/** Bilt rejects line-item titles longer than this with `400 LINE_ITEM_TITLE_REQUIRED`. */
const maxTitleLength = 100

const truncateTitle = (title: string): string => {
  const trimmed = title.trim()
  return trimmed.length <= maxTitleLength ? trimmed : `${trimmed.slice(0, maxTitleLength - 1).trimEnd()}…`
}

const isOk = (response: HttpClientResponse.HttpClientResponse): boolean =>
  response.status >= 200 && response.status < 300

/** Network failures and unreadable bodies. The message carries the method and URL, never headers or bodies. */
const transportError = (error: HttpClientError.HttpClientError): BiltCheckoutError =>
  new BiltCheckoutError({
    message: `Could not reach Bilt Checkout: ${error.message}`,
    code: null,
    status: error.response?.status ?? null
  })

const unexpectedBody = (response: HttpClientResponse.HttpClientResponse): BiltCheckoutError =>
  new BiltCheckoutError({
    message: `Bilt Checkout answered ${response.status} with a body we could not read`,
    code: null,
    status: response.status
  })

/** Turns a non-2xx API response into a `BiltCheckoutError` carrying Bilt's code, message and the HTTP status. */
const vendorError = Effect.fnUntraced(function*(response: HttpClientResponse.HttpClientResponse) {
  const body = yield* response.json.pipe(Effect.option)
  const checkout = Option.flatMap(body, Schema.decodeUnknownOption(CheckoutErrorBody))
  if (Option.isSome(checkout)) {
    const { error, existingSession } = checkout.value
    const parts = [error.message ?? error.code]
    if (existingSession?.sessionId) parts.push(`Existing session: ${existingSession.sessionId}.`)
    if (error.requestId) parts.push(`(Bilt request ${error.requestId})`)
    return new BiltCheckoutError({ message: parts.join(" "), code: error.code, status: response.status })
  }
  const gateway = Option.flatMap(body, Schema.decodeUnknownOption(GatewayErrorBody))
  return new BiltCheckoutError({
    message: Option.match(gateway, {
      onNone: () => `Bilt Checkout answered ${response.status}`,
      onSome: (g) => g.message
    }),
    code: response.status === 401 ? "PARTNER_AUTHENTICATION_REQUIRED" : null,
    status: response.status
  })
})

interface CachedToken {
  readonly token: Redacted.Redacted<string>
  readonly expiresAtMillis: number
}

// ---- service ----------------------------------------------------------------

/**
 * The implementation without its HTTP client, so tests can provide a fake
 * `HttpClient`. Production code uses `BiltCheckoutLive`.
 */
export const BiltCheckoutWithoutHttpClient: Layer.Layer<BiltCheckout, never, AppConfig | HttpClient.HttpClient> = Layer
  .effect(
    BiltCheckout,
    Effect.gen(function*() {
      const { biltCheckout: config } = yield* AppConfig

      // Only transient failures are retried: network errors, timeouts, 408, 429
      // and 5xx. `Retry-After` is honoured up to ten seconds. Every retry sends
      // the same request, so the same Idempotency-Key.
      const http = (yield* HttpClient.HttpClient).pipe(
        HttpClient.timeout("20 seconds"),
        HttpClient.retryTransient({
          times: 3,
          schedule: Schedule.exponential("300 millis").pipe(
            Schedule.jittered,
            Schedule.while(HttpClient.retryAfterAtMost("10 seconds"))
          )
        })
      )

      const tokenCache = yield* Ref.make(Option.none<CachedToken>())
      const refreshLock = yield* Semaphore.make(1)

      const freshCachedToken = Effect.gen(function*() {
        const now = yield* Clock.currentTimeMillis
        const cached = yield* Ref.get(tokenCache)
        return Option.filter(cached, (c) => c.expiresAtMillis - now > tokenRefreshMarginMillis)
      })

      const mintToken = Effect.fn("BiltCheckout.mintToken")(function*(clientSecret: Redacted.Redacted<string>) {
        const response = yield* HttpClientRequest.post(config.tokenUrl).pipe(
          HttpClientRequest.acceptJson,
          HttpClientRequest.bodyUrlParams({
            grant_type: "client_credentials",
            client_id: config.clientId,
            client_secret: Redacted.value(clientSecret)
          }),
          http.execute,
          Effect.mapError(transportError)
        )
        if (!isOk(response)) {
          const body = yield* response.json.pipe(Effect.option)
          const error = Option.flatMap(body, Schema.decodeUnknownOption(TokenErrorBody))
          return yield* Option.match(error, {
            onNone: () =>
              new BiltCheckoutError({
                message: `Bilt's token endpoint answered ${response.status}`,
                code: null,
                status: response.status
              }),
            onSome: (e) =>
              new BiltCheckoutError({
                message: `Bilt refused the Checkout client credentials: ${e.error_description ?? e.error}`,
                code: e.error,
                status: response.status
              })
          })
        }
        const token = yield* HttpClientResponse.schemaBodyJson(TokenResponse)(response).pipe(
          Effect.mapError(() => unexpectedBody(response))
        )
        const now = yield* Clock.currentTimeMillis
        const cached: CachedToken = { token: token.access_token, expiresAtMillis: now + token.expires_in * 1000 }
        yield* Ref.set(tokenCache, Option.some(cached))
        return cached.token
      })

      /** The cached bearer token, minted or refreshed (one refresh at a time) when it is about to expire. */
      const accessToken = Effect.gen(function*() {
        const clientSecret = yield* Option.match(config.clientSecret, {
          onNone: () =>
            Effect.fail(
              new ServiceNotConfigured({
                service: "biltCheckout",
                message: "BILT_CHECKOUT_CLIENT_SECRET is not set"
              })
            ),
          onSome: Effect.succeed
        })
        const cached = yield* freshCachedToken
        if (Option.isSome(cached)) return cached.value.token
        return yield* refreshLock.withPermit(
          Effect.gen(function*() {
            // Another fiber may have refreshed while this one waited for the lock.
            const again = yield* freshCachedToken
            if (Option.isSome(again)) return again.value.token
            return yield* mintToken(clientSecret)
          })
        )
      })

      /** Forgets `token` if it is still the cached one (Bilt answered 401 for it). */
      const invalidateToken = (token: Redacted.Redacted<string>) =>
        Ref.update(tokenCache, Option.filter((cached) => cached.token !== token))

      /** Sends an API request with the bearer token and decodes the 2xx body. A 401 gets one retry with a new token. */
      const call = Effect.fnUntraced(function*<S extends Schema.Top>(
        request: HttpClientRequest.HttpClientRequest,
        schema: S
      ): Effect.fn.Return<S["Type"], BiltCheckoutError | ServiceNotConfigured, S["DecodingServices"]> {
        const send = (token: Redacted.Redacted<string>) =>
          http.execute(request.pipe(HttpClientRequest.acceptJson, HttpClientRequest.bearerToken(token))).pipe(
            Effect.mapError(transportError)
          )
        const token = yield* accessToken
        let response = yield* send(token)
        if (response.status === 401) {
          yield* invalidateToken(token)
          response = yield* send(yield* accessToken)
        }
        if (!isOk(response)) return yield* Effect.flatMap(vendorError(response), Effect.fail)
        return yield* HttpClientResponse.schemaBodyJson(schema)(response).pipe(
          Effect.mapError(() => unexpectedBody(response))
        )
      })

      const sessionsUrl = `${config.apiBase}/partner/checkout/v1/checkout-sessions`

      const toSession = (data: typeof SessionEnvelope.Type["data"]): CheckoutSession => ({
        sessionId: data.sessionId,
        // Reads of legacy sessions can say CAPTURED, which Bilt reports to partners as COMPLETED.
        status: data.status === "CAPTURED" ? "COMPLETED" : data.status,
        subtotalCents: data.amounts?.subtotalCents ?? null,
        launchUrl: data.launchCode
          ? `${config.pageBase}/${encodeURIComponent(data.sessionId)}#launchCode=${Redacted.value(data.launchCode)}`
          : null,
        launchCodeExpiresAt: data.launchCode ? data.launchCodeExpiresAt ?? null : null,
        expiresAt: data.expiresAt ?? null,
        checkoutPaymentId: data.checkoutPaymentId ?? null
      })

      const createSession = Effect.fn("BiltCheckout.createSession")(function*(input: CreateCheckoutInput) {
        yield* Effect.annotateCurrentSpan({ orderId: input.orderId })
        const request = HttpClientRequest.post(sessionsUrl).pipe(
          HttpClientRequest.setHeader("Idempotency-Key", input.idempotencyKey),
          HttpClientRequest.bodyJsonUnsafe({
            integratorCustomerId: input.customerId,
            orderId: input.orderId,
            lineItems: input.lineItems.map((item) => ({
              integratorSkuId: item.skuId,
              title: truncateTitle(item.title),
              lineItemType: "PRODUCT",
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
              amountCents: item.quantity * item.unitPriceCents,
              currency: "USD"
            })),
            redirectOverrides: {
              paymentSuccess: input.redirects.success,
              sessionCancel: input.redirects.cancel,
              sessionExpired: input.redirects.expired
            },
            ...(input.metadata === undefined ? {} : { metadata: input.metadata })
          })
        )
        const body = yield* call(request, SessionEnvelope)
        return toSession(body.data)
      })

      const getSession = Effect.fn("BiltCheckout.getSession")(function*(sessionId: string) {
        yield* Effect.annotateCurrentSpan({ sessionId })
        const body = yield* call(
          HttpClientRequest.get(`${sessionsUrl}/${encodeURIComponent(sessionId)}`),
          SessionEnvelope
        )
        return toSession(body.data)
      })

      const refund = Effect.fn("BiltCheckout.refund")(function*(input: {
        readonly checkoutPaymentId: string
        readonly idempotencyKey: string
        readonly amountCents?: number
        readonly reason?: string
      }) {
        yield* Effect.annotateCurrentSpan({ checkoutPaymentId: input.checkoutPaymentId })
        const base = HttpClientRequest.post(
          `${config.apiBase}/partner/checkout/v1/payments/${encodeURIComponent(input.checkoutPaymentId)}/refunds`
        ).pipe(HttpClientRequest.setHeader("Idempotency-Key", input.idempotencyKey))
        // No amount means a full refund; Bilt accepts an absent body for that.
        const request = input.amountCents === undefined && input.reason === undefined
          ? base
          : HttpClientRequest.bodyJsonUnsafe(base, {
            ...(input.amountCents === undefined ? {} : { amountCents: input.amountCents }),
            ...(input.reason === undefined ? {} : { reason: input.reason.slice(0, 500) })
          })
        const body = yield* call(request, RefundEnvelope)
        const result: RefundResult = { status: body.data.status, refundId: body.data.refundId ?? null }
        return result
      })

      return BiltCheckout.of({ createSession, getSession, refund })
    })
  )

/**
 * Bilt Checkout against the URLs in `AppConfig.biltCheckout` (staging by default).
 * Facts checked against staging on 2026-12-12 are in the comments above and in
 * `test/bilt/BiltCheckout.test.ts`.
 */
export const BiltCheckoutLive: Layer.Layer<BiltCheckout, never, AppConfig> = BiltCheckoutWithoutHttpClient.pipe(
  Layer.provide(FetchHttpClient.layer)
)
