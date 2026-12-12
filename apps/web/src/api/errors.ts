import type {
  BiltAuthError,
  BiltCheckoutError,
  BiltMcpError,
  BiltNotConnected,
  BiltRateLimited,
  IntentError,
  InvalidOrderState,
  ListingNotFound,
  ListingUnavailable,
  LlmError,
  OrderNotFound,
  PaymentNotCompleted,
  ServiceNotConfigured,
  WatchNotFound
} from "@open-seats/domain"
import type { Schema } from "effect"
import type { HttpClientError } from "effect/http"

/** Every tagged error an endpoint in `Api.ts` can answer with. */
export type DomainError =
  | ListingNotFound
  | ListingUnavailable
  | OrderNotFound
  | WatchNotFound
  | InvalidOrderState
  | PaymentNotCompleted
  | ServiceNotConfigured
  | BiltNotConnected
  | BiltAuthError
  | BiltMcpError
  | BiltRateLimited
  | BiltCheckoutError
  | LlmError
  | IntentError

/** What the typed client itself can fail with: no connection, an undeclared status, a body off-contract. */
export type TransportFailure = HttpClientError.HttpClientError | Schema.SchemaError

export type ClientFailure = DomainError | TransportFailure

export type ApiErrorTag = ClientFailure["_tag"] | "Unexpected"

/**
 * The one error type the React side sees. `failure` keeps the typed error from
 * the contract (with its fields); `message` is a sentence a member can read.
 */
export class ApiError extends Error {
  override readonly name = "ApiError"
  readonly tag: ApiErrorTag
  readonly failure: ClientFailure | null

  constructor(failure: ClientFailure | null, message?: string) {
    super(message ?? (failure === null ? "Something went wrong." : describeFailure(failure)))
    this.failure = failure
    this.tag = failure === null ? "Unexpected" : failure._tag
  }
}

const words = (value: string): string => value.replaceAll("_", " ")

const describeTransport = (error: HttpClientError.HttpClientError): string => {
  const reason = error.reason
  switch (reason._tag) {
    case "TransportError":
      return "Can't reach the Open Seats server. Check that it is running, then try again."
    case "StatusCodeError":
      return `The server answered with an unexpected status (${reason.response.status}).`
    case "DecodeError":
    case "EmptyBodyError":
      return "The server's answer could not be read."
    case "EncodeError":
    case "InvalidUrlError":
      return "The request could not be sent."
  }
}

/** One readable sentence per error in the contract. Exhaustive: a new error class stops the build here. */
export const describeFailure = (failure: ClientFailure): string => {
  switch (failure._tag) {
    case "ListingNotFound":
      return "That listing is no longer on Open Seats."
    case "ListingUnavailable":
      return `Those seats can't be held: ${failure.reason}`
    case "OrderNotFound":
      return "We couldn't find that order."
    case "WatchNotFound":
      return "That watch no longer exists."
    case "InvalidOrderState":
      return `This order is ${words(failure.status)}, so it can't ${words(failure.action)}.`
    case "PaymentNotCompleted":
      return `Bilt hasn't reported the payment as complete yet (checkout is ${words(failure.sessionStatus).toLowerCase()}).`
    case "ServiceNotConfigured":
      return `${failure.service} isn't set up on this server. ${failure.message}`
    case "BiltNotConnected":
      return failure.message.length > 0 ? failure.message : "Connect your Bilt account first."
    case "BiltAuthError":
      return `Bilt sign-in didn't finish: ${failure.message}`
    case "BiltMcpError":
      return `Bilt couldn't answer${failure.code === null ? "" : ` (${failure.code})`}: ${failure.message}`
    case "BiltRateLimited":
      return `Bilt is asking us to slow down. Try again in ${Math.max(1, Math.ceil(failure.retryAfterSeconds))} seconds.`
    case "BiltCheckoutError":
      return `Bilt Checkout answered with an error${failure.status === null ? "" : ` (${failure.status})`}: ${failure.message}`
    case "LlmError":
      return `The agent couldn't work that out: ${failure.message}`
    case "IntentError":
      return failure.message
    case "HttpClientError":
      return describeTransport(failure)
    case "SchemaError":
      return "The server's answer didn't match what this site expects. The site and server may be on different versions."
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError

/** Narrow a caught error to one domain error class by its tag, with its typed fields. */
export const failureOf = <Tag extends DomainError["_tag"]>(
  error: unknown,
  tag: Tag
): Extract<DomainError, { readonly _tag: Tag }> | null => {
  if (!isApiError(error) || error.failure === null) return null
  const failure = error.failure
  return isTagged(failure, tag) ? failure : null
}

const isTagged = <Tag extends DomainError["_tag"]>(
  failure: ClientFailure,
  tag: Tag
): failure is Extract<DomainError, { readonly _tag: Tag }> => failure._tag === tag

/** A sentence for anything a query or mutation rejected with. */
export const errorMessage = (error: unknown): string => {
  if (isApiError(error)) return error.message
  if (error instanceof Error && error.message.length > 0) return error.message
  return "Something went wrong."
}
