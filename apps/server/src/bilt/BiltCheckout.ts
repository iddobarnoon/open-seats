import { Context, type DateTime, type Effect } from "effect"
import type { BiltCheckoutError, ServiceNotConfigured } from "@open-seats/domain"

export interface CheckoutLineItem {
  readonly skuId: string
  readonly title: string
  readonly quantity: number
  readonly unitPriceCents: number
}

export interface CreateCheckoutInput {
  /** Our order id; sent to Bilt as `orderId`. */
  readonly orderId: string
  /** Our stable customer id; guest checkout accepts any value. */
  readonly customerId: string
  readonly lineItems: ReadonlyArray<CheckoutLineItem>
  /** Where the hosted page sends the member afterwards (https, or http://localhost). */
  readonly redirects: { readonly success: string; readonly cancel: string; readonly expired: string }
  /**
   * Reusing the same key with the same body while the session is open and
   * unused returns the same session with a FRESH launch code.
   */
  readonly idempotencyKey: string
  readonly metadata?: Record<string, string>
}

export interface CheckoutSession {
  readonly sessionId: string
  /** Bilt's status string: OPEN, COMPLETED, EXPIRED, ... */
  readonly status: string
  readonly subtotalCents: number | null
  /** Hosted checkout page with the single-use launch code. Only present right after create. */
  readonly launchUrl: string | null
  readonly launchCodeExpiresAt: DateTime.Utc | null
  readonly expiresAt: DateTime.Utc | null
  /** Set once the session is paid; needed for refunds. */
  readonly checkoutPaymentId: string | null
}

export interface RefundResult {
  readonly status: string
  readonly refundId: string | null
}

/**
 * Bilt Checkout (staging): OAuth client-credentials token, hosted one-time
 * payment sessions, session reads, refunds. Guest mode only, test cards only.
 * Headless payments and payment-method reads are NOT enabled for the hackathon
 * client (403 PARTNER_OPERATION_NOT_ENABLED), so the member always confirms on
 * the hosted page.
 *
 * Implemented in bilt/BiltCheckoutLive.ts.
 */
export class BiltCheckout extends Context.Service<BiltCheckout, {
  createSession(input: CreateCheckoutInput): Effect.Effect<CheckoutSession, BiltCheckoutError | ServiceNotConfigured>
  getSession(sessionId: string): Effect.Effect<CheckoutSession, BiltCheckoutError | ServiceNotConfigured>
  refund(input: {
    readonly checkoutPaymentId: string
    readonly idempotencyKey: string
    /** Omit for a full refund. */
    readonly amountCents?: number
    readonly reason?: string
  }): Effect.Effect<RefundResult, BiltCheckoutError | ServiceNotConfigured>
}>()("open-seats/BiltCheckout") {}
