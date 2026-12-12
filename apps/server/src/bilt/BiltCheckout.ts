import { Context, type DateTime, type Effect } from "effect"
import type { BiltCheckoutError, ServiceNotConfigured } from "@open-seats/domain"

export interface CheckoutLineItem {
  readonly skuId: string
  readonly title: string
  readonly quantity: number
  readonly unitPriceCents: number
}

export interface CreateCheckoutInput {
  readonly orderId: string
  readonly customerId: string
  readonly lineItems: ReadonlyArray<CheckoutLineItem>
  readonly redirects: { readonly success: string; readonly cancel: string; readonly expired: string }
  readonly idempotencyKey: string
  readonly metadata?: Record<string, string>
}

export interface CheckoutSession {
  readonly sessionId: string
  readonly status: string
  readonly subtotalCents: number | null
  readonly launchUrl: string | null
  readonly launchCodeExpiresAt: DateTime.Utc | null
  readonly expiresAt: DateTime.Utc | null
  readonly checkoutPaymentId: string | null
}

export interface RefundResult {
  readonly status: string
  readonly refundId: string | null
}

export class BiltCheckout extends Context.Service<BiltCheckout, {
  createSession(input: CreateCheckoutInput): Effect.Effect<CheckoutSession, BiltCheckoutError | ServiceNotConfigured>
  getSession(sessionId: string): Effect.Effect<CheckoutSession, BiltCheckoutError | ServiceNotConfigured>
  refund(input: {
    readonly checkoutPaymentId: string
    readonly idempotencyKey: string
    readonly amountCents?: number
    readonly reason?: string
  }): Effect.Effect<RefundResult, BiltCheckoutError | ServiceNotConfigured>
}>()("open-seats/BiltCheckout") {}
