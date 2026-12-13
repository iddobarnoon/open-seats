import "server-only";
import crypto from "node:crypto";

// Bilt Checkout SDK (one-time hosted payment), STAGING.
// Contract: https://developers.bilt.com/docs/ (Checkout SDK -> Quick start).
// The client secret is read here, on the server, and nowhere else. It is
// never logged, never returned, and never imported by client components.

const TOKEN_URL = process.env.BILT_CHECKOUT_TOKEN_URL || "https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token";
const API_BASE = process.env.BILT_CHECKOUT_API_BASE || "https://staging.partnerapi.biltrewards.com";
const PAGE_BASE = process.env.BILT_CHECKOUT_PAGE_BASE || "https://staging.biltrewards.com/checkout";

if (/partnerapi\.biltrewards\.com$/.test(new URL(API_BASE).host) && !API_BASE.includes("staging")) {
  throw new Error("Open Seats prototype only talks to Bilt Checkout staging");
}

export function checkoutConfigured() {
  return Boolean(process.env.BILT_CHECKOUT_CLIENT_ID && process.env.BILT_CHECKOUT_CLIENT_SECRET);
}

let cached: { token: string; exp: number } | null = null;

async function accessToken() {
  if (cached && Date.now() < cached.exp - 60_000) return cached.token;
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.BILT_CHECKOUT_CLIENT_ID!,
      client_secret: process.env.BILT_CHECKOUT_CLIENT_SECRET!,
    }),
    cache: "no-store",
  });
  if (!r.ok) throw new CheckoutError(`Token request failed (${r.status})`, "TOKEN_FAILED");
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 900) * 1000 };
  return cached.token;
}

export class CheckoutError extends Error {
  constructor(message: string, public code: string, public requestId?: string) { super(message); }
}

async function call(pathname: string, init: RequestInit & { idempotencyKey?: string } = {}) {
  const token = await accessToken();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "content-type": "application/json" };
  if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  const r = await fetch(`${API_BASE}${pathname}`, { ...init, headers, cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) cached = null;
    const e = j?.error ?? {};
    throw new CheckoutError(e.message ?? `Bilt Checkout ${r.status}`, e.code ?? `HTTP_${r.status}`, e.requestId);
  }
  return j;
}

export type LineItem = { sku: string; title: string; unitPriceCents: number; quantity: number };

/** Opens a hosted checkout session and returns the URL that renders Bilt's checkout page. */
export async function createHostedSession(opts: {
  customerRef: string; orderId: string; items: LineItem[]; successUrl: string; cancelUrl: string; metadata?: Record<string, string>;
}) {
  const body = {
    integratorCustomerId: opts.customerRef,
    orderId: opts.orderId,
    lineItems: opts.items.map((i) => ({
      integratorSkuId: i.sku,
      title: i.title.slice(0, 100),
      lineItemType: "PRODUCT",
      quantity: i.quantity,
      unitPriceCents: i.unitPriceCents,
      amountCents: i.unitPriceCents * i.quantity,
      currency: "USD",
    })),
    metadata: opts.metadata,
    redirectOverrides: { paymentSuccess: opts.successUrl, sessionCancel: opts.cancelUrl, sessionExpired: opts.cancelUrl },
  };
  const j = await call("/partner/checkout/v1/checkout-sessions", {
    method: "POST", body: JSON.stringify(body), idempotencyKey: crypto.randomUUID(),
  });
  const data = j.data ?? j;
  const sessionId: string = data.sessionId;
  const launchCode: string = data.launchCode;
  if (!sessionId || !launchCode) throw new CheckoutError("Unexpected session response", "BAD_RESPONSE");
  // launchCode is a single-use bearer credential: it goes in the URL fragment
  // straight to the browser and is not stored.
  return { sessionId, status: data.status as string, checkoutUrl: `${PAGE_BASE}/${sessionId}#launchCode=${encodeURIComponent(launchCode)}` };
}

/** Session read (the fallback when the webhook isn't wired up locally). */
export async function getSessionStatus(sessionId: string) {
  const j = await call(`/partner/checkout/v1/checkout-sessions/${encodeURIComponent(sessionId)}`);
  const data = j.data ?? j;
  return { status: data.status as string, orderId: data.orderId as string | undefined, checkoutPaymentId: data.checkoutPaymentId as string | undefined };
}
