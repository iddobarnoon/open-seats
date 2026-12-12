import { Schema } from "effect"

// ---- marketplace -----------------------------------------------------------

export class ListingNotFound extends Schema.TaggedError<ListingNotFound>()(
  "ListingNotFound",
  { id: Schema.String },
  { httpApiStatus: 404 }
) {}

export class ListingUnavailable extends Schema.TaggedError<ListingUnavailable>()(
  "ListingUnavailable",
  { id: Schema.String, reason: Schema.String },
  { httpApiStatus: 409 }
) {}

export class OrderNotFound extends Schema.TaggedError<OrderNotFound>()(
  "OrderNotFound",
  { id: Schema.String },
  { httpApiStatus: 404 }
) {}

export class WatchNotFound extends Schema.TaggedError<WatchNotFound>()(
  "WatchNotFound",
  { id: Schema.String },
  { httpApiStatus: 404 }
) {}

/** The order is not in a state that allows the requested action. */
export class InvalidOrderState extends Schema.TaggedError<InvalidOrderState>()(
  "InvalidOrderState",
  { orderId: Schema.String, status: Schema.String, action: Schema.String },
  { httpApiStatus: 409 }
) {}

/** Bilt Checkout does not (yet) report the session as paid. */
export class PaymentNotCompleted extends Schema.TaggedError<PaymentNotCompleted>()(
  "PaymentNotCompleted",
  { orderId: Schema.String, sessionStatus: Schema.String },
  { httpApiStatus: 409 }
) {}

/** A key or setting the feature needs is missing from the environment. */
export class ServiceNotConfigured extends Schema.TaggedError<ServiceNotConfigured>()(
  "ServiceNotConfigured",
  { service: Schema.String, message: Schema.String },
  { httpApiStatus: 503 }
) {}

// ---- Bilt Member MCP -------------------------------------------------------

export class BiltNotConnected extends Schema.TaggedError<BiltNotConnected>()(
  "BiltNotConnected",
  { message: Schema.String },
  { httpApiStatus: 409 }
) {}

export class BiltAuthError extends Schema.TaggedError<BiltAuthError>()(
  "BiltAuthError",
  { message: Schema.String },
  { httpApiStatus: 502 }
) {}

export class BiltMcpError extends Schema.TaggedError<BiltMcpError>()(
  "BiltMcpError",
  { message: Schema.String, code: Schema.NullOr(Schema.String) },
  { httpApiStatus: 502 }
) {}

export class BiltRateLimited extends Schema.TaggedError<BiltRateLimited>()(
  "BiltRateLimited",
  { retryAfterSeconds: Schema.Number },
  { httpApiStatus: 429 }
) {}

// ---- Bilt Checkout ---------------------------------------------------------

export class BiltCheckoutError extends Schema.TaggedError<BiltCheckoutError>()(
  "BiltCheckoutError",
  { message: Schema.String, code: Schema.NullOr(Schema.String), status: Schema.NullOr(Schema.Int) },
  { httpApiStatus: 502 }
) {}

// ---- String ----------------------------------------------------------------

export class StringError extends Schema.TaggedError<StringError>()(
  "StringError",
  { message: Schema.String, code: Schema.NullOr(Schema.String), status: Schema.NullOr(Schema.Int) },
  { httpApiStatus: 502 }
) {}

export class ScanError extends Schema.TaggedError<ScanError>()(
  "ScanError",
  { source: Schema.String, message: Schema.String },
  { httpApiStatus: 502 }
) {}

export class BookingError extends Schema.TaggedError<BookingError>()(
  "BookingError",
  { message: Schema.String },
  { httpApiStatus: 502 }
) {}

// ---- Claude ----------------------------------------------------------------

export class LlmError extends Schema.TaggedError<LlmError>()(
  "LlmError",
  { message: Schema.String },
  { httpApiStatus: 502 }
) {}

/** The member's request could not be turned into a watch (e.g. no time given). */
export class IntentError extends Schema.TaggedError<IntentError>()(
  "IntentError",
  { message: Schema.String },
  { httpApiStatus: 422 }
) {}
