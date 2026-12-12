import { DateTime, Effect, Option, Semaphore } from "effect"
import {
  InvalidOrderState, OrderNotFound, PaymentNotCompleted,
  type BookingInfo, type Order, type OrderId
} from "@open-seats/domain"
import { AppConfig } from "../AppConfig.ts"
import { ActivityFeed } from "../ActivityFeed.ts"
import { KeyValue } from "../KeyValue.ts"
import { BiltCheckout, type CheckoutSession } from "../bilt/BiltCheckout.ts"
import { Booker } from "../booker/Booker.ts"
import type { Catalog } from "./Catalog.ts"
import type { CheckoutAttempt, Store } from "./Store.ts"

const invalid = (order: Order, action: string) => new InvalidOrderState({ orderId: order.id, status: order.status, action })
const unpaidTerminal = new Set(["EXPIRED", "CANCELLED", "FAILED", "REVERSED"])
const awaitingPayment = (order: Order) => order.status === "held" || order.status === "checkout_open"
const orderOrigin = (origin: string | undefined, fallback: string) => {
  if (!origin || !URL.canParse(origin)) return fallback
  const url = new URL(origin)
  if (url.origin !== origin || url.username || url.password) return fallback
  return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost") ? url.origin : fallback
}

export const makeOrders = Effect.fn("Marketplace.orders")(function*(store: Store, catalog: Catalog) {
  const bilt = yield* BiltCheckout
  const booker = yield* Booker
  const feed = yield* ActivityFeed
  const kv = yield* KeyValue
  const config = yield* AppConfig
  const scope = yield* Effect.scope
  // Vendor calls live outside SQLite transactions. A callback, a cancellation and
  // the expiry job must still agree on the last known state for this local member.
  const checkoutLock = yield* Semaphore.make(1)
  const refundLock = yield* Semaphore.make(1)
  const getOrder = Effect.fn("Marketplace.getOrder")(function*(id: OrderId) {
    const row = yield* store.findOrder(id)
    if (Option.isNone(row)) return yield* new OrderNotFound({ id })
    return { order: row.value, listing: yield* catalog.getListing(row.value.listingId).pipe(Effect.orDie) }
  })
  const listOrders = store.allOrders.pipe(Effect.flatMap(Effect.forEach((order) =>
    catalog.getListing(order.listingId).pipe(Effect.orDie, Effect.map((listing) => ({ order, listing }))))))

  // Call inside the same transaction that moved the order to a non-consuming state.
  const returnSeats = Effect.fn("Marketplace.returnSeats")(function*(order: Order) {
    const listing = yield* catalog.getListing(order.listingId).pipe(Effect.orDie)
    if (listing.seatsLeft !== null) {
      const supply = Option.getOrNull(yield* store.supply(listing.id))?.seats
      const upperBound = supply == null ? listing.capacity : Math.max(0, supply - (yield* store.seatsHeld(listing.id)))
      const seatsLeft = Math.min(upperBound ?? Infinity, listing.seatsLeft + order.quantity)
      const status = listing.status === "sold_out" && seatsLeft > 0 ? "open" : listing.status
      yield* store.updateListing(listing, { seatsLeft, status })
    }
    if (order.watchId !== null) {
      const watch = Option.getOrNull(yield* store.findWatch(order.watchId))
      if (watch?.fulfilledOrderId === order.id && watch.status === "fulfilled") {
        yield* store.updateWatch(watch, { status: "active", fulfilledOrderId: null })
      }
    }
  })
  const refundKey = (id: OrderId) => `market:refund:${id}`
  const refund = Effect.fn("Marketplace.refund")(function*(order: Order) {
    if (!order.checkoutPaymentId || Option.isNone(yield* kv.get(refundKey(order.id)))) return
    const result = yield* bilt.refund({
      checkoutPaymentId: order.checkoutPaymentId, idempotencyKey: `refund-${order.id}`, reason: "Booking could not be completed"
    }).pipe(Effect.match({ onSuccess: (value) => value.status, onFailure: () => "UNKNOWN" }))
    yield* store.transaction(Effect.gen(function*() {
      if (result === "SUCCEEDED") {
        const changed = yield* store.transitionOrder(order.id, ["needs_attention"], () => ({ status: "refunded" }))
        if (Option.isSome(changed)) {
          yield* returnSeats(order)
          yield* feed.publish({ kind: "payment", orderId: order.id, message: "Bilt confirmed a full refund." })
        }
        yield* kv.remove(refundKey(order.id))
      } else {
        const reason = order.booking?.summary ?? "Booking failed."
        yield* store.transitionOrder(order.id, ["needs_attention"], () => ({
          failureReason: `${reason} Refund status: ${result.toLowerCase()}.`
        }))
        if (result === "FAILED") yield* kv.remove(refundKey(order.id))
      }
    }))
  }, refundLock.withPermit)

  const book = Effect.fn("Marketplace.book")(function*(id: OrderId) {
    const initial: BookingInfo = {
      mode: config.bookerMode, outcome: null, browserSessionId: null, watchUrl: null, replayUrl: null,
      confirmationCode: null, summary: null, screenshotPath: null, steps: []
    }
    const claimed = yield* store.transitionOrder(id, ["paid"], () => ({ status: "booking", booking: initial }))
    if (Option.isNone(claimed)) return
    const order = claimed.value
    const listing = yield* catalog.getListing(order.listingId).pipe(Effect.orDie)
    const member = yield* catalog.currentMember
    const step = Effect.fn("Marketplace.bookingStep")(function*(text: string) {
      const at = yield* DateTime.now
      const changed = yield* store.transitionOrder(id, ["booking"], (current) => {
        const booking = current.booking ?? initial
        return { booking: { ...booking, steps: [...booking.steps, { at, text }] } }
      })
      if (Option.isSome(changed)) yield* feed.publish({
        kind: "booking", orderId: id, listingId: listing.id, message: text,
        data: { watchUrl: changed.value.booking?.watchUrl ?? null }
      })
    })
    let completed: BookingInfo
    if (listing.bookingKind === "partner_direct") {
      completed = { ...initial, outcome: "confirmed", confirmationCode: `OS-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
        summary: "Reservation recorded in the Open Seats partner console." }
    } else if (config.bookerMode === "live" && !member.email) {
      completed = { ...initial, outcome: "failed", summary: "Add your email in Account so the agent can register you." }
    } else {
      completed = yield* booker.book({
        order, listing, mode: config.bookerMode, attendee: {
          name: member.displayName, email: member.email ?? "guest@openseats.example", phone: member.phone
        }
      }, {
        onSession: (session) => store.transitionOrder(id, ["booking"], (current) => ({
          booking: { ...(current.booking ?? initial), ...session }
        })).pipe(Effect.asVoid),
        onStep: step
      }).pipe(Effect.catch((error) => getOrder(id).pipe(Effect.orDie, Effect.map(({order: current}): BookingInfo => ({
        ...(current.booking ?? initial), outcome: "failed", summary: error.message
      })))))
    }
    const failed = completed.outcome === "failed" || completed.outcome === null
    const summary = completed.summary ?? (failed ? "Booking did not finish." : "Booking steps finished.")
    yield* store.transaction(Effect.gen(function*() {
      yield* store.transitionOrder(id, ["booking"], (current) => ({
        booking: {
          ...completed,
          browserSessionId: completed.browserSessionId ?? current.booking?.browserSessionId ?? null,
          watchUrl: completed.watchUrl ?? current.booking?.watchUrl ?? null,
          steps: completed.steps.length ? completed.steps : current.booking?.steps ?? []
        },
        status: failed ? "needs_attention" : "confirmed", failureReason: failed ? summary : null
      }))
      if (completed.outcome === "failed" && order.checkoutPaymentId) yield* kv.set(refundKey(id), "pending")
      yield* feed.publish({ kind: failed ? "error" : "booking", orderId: id, listingId: listing.id, message: summary })
    }))
    if (completed.outcome === "failed" && order.checkoutPaymentId) yield* refund({ ...order, booking: completed })
  })
  const launchBooking = (id: OrderId) => Effect.forkIn(
    book(id).pipe(Effect.catchDefect(() => store.transitionOrder(id, ["booking"], () => ({
      status: "needs_attention", failureReason: "Booking was interrupted. Check the merchant before retrying."
    })))), scope
  )
  const paid = Effect.fn("Marketplace.paid")(function*(order: Order, session: CheckoutSession | null) {
    if (session?.subtotalCents != null && session.subtotalCents !== order.amountCents) {
      return yield* invalid(order, "verify checkout amount")
    }
    const updated = yield* store.transitionOrder(order.id, ["held", "checkout_open"], () => ({
      status: "paid", checkoutSessionId: session?.sessionId ?? null, checkoutPaymentId: session?.checkoutPaymentId ?? null
    }))
    if (Option.isSome(updated)) {
      yield* feed.publish({ kind: "payment", orderId: order.id, message: session ? "Bilt verified the payment." : "Free seat reserved." })
      yield* launchBooking(order.id)
    }
    return yield* getOrder(order.id)
  }, Effect.uninterruptible)

  const newAttempt = Effect.fn("Marketplace.checkoutAttempt")(function*(order: Order, number: number, origin: string, title: string) {
    const key = number === 0 ? order.id : `${order.id}-r${number}`
    yield* kv.set(`market:checkout-title:${key}`, title)
    return yield* store.insertCheckoutAttempt({ orderId: order.id, attempt: number, biltOrderId: key, idempotencyKey: key, origin })
  }, store.transaction)
  const createSession = Effect.fn("Marketplace.createSession")(function*(order: Order, attempt: CheckoutAttempt) {
    const path = `${attempt.origin}/orders/${order.id}?checkout=`
    const title = Option.getOrNull(yield* kv.get(`market:checkout-title:${attempt.biltOrderId}`))
    const session = yield* bilt.createSession({
      customerId: `openseats_${order.memberId}`, orderId: attempt.biltOrderId, idempotencyKey: attempt.idempotencyKey,
      redirects: { success: path + "success", cancel: path + "cancel", expired: path + "expired" },
      lineItems: [{ skuId: order.listingId, title: title ?? "Open Seats reservation", quantity: order.quantity,
        unitPriceCents: order.amountCents / order.quantity }]
    }).pipe(Effect.tapError((error) => error._tag === "ServiceNotConfigured" && !attempt.sessionId
      ? store.deleteUnusedAttempt(order.id, attempt.attempt) : Effect.void))
    yield* store.transaction(Effect.gen(function*() {
      yield* store.setCheckoutAttemptSession(order.id, attempt.attempt, session.sessionId)
      yield* store.transitionOrder(order.id, ["held", "checkout_open"], () => ({ status: "checkout_open", checkoutSessionId: session.sessionId }))
    }))
    return session
  })
  const currentSession = Effect.fn("Marketplace.currentSession")(function*(order: Order) {
    const attempt = (yield* store.checkoutAttempts(order.id)).at(-1)
    // A request can be interrupted after Bilt creates the session and before
    // SQLite records its id. Replay the identical body/key before releasing stock.
    if (attempt && !attempt.sessionId) return yield* createSession(order, attempt)
    const id = attempt?.sessionId ?? order.checkoutSessionId
    return id ? yield* bilt.getSession(id) : null
  })
  const confirmPayment = Effect.fn("Marketplace.confirmPayment")(function*(id: OrderId) {
    const view = yield* getOrder(id)
    const {order} = view
    if (["paid", "booking", "confirmed", "needs_attention", "refunded"].includes(order.status)) return view
    if (!awaitingPayment(order)) return yield* invalid(order, "confirm payment")
    if (order.amountCents === 0) {
      if (DateTime.isLessThanOrEqualTo(order.holdExpiresAt, yield* DateTime.now)) return yield* invalid(order, "confirm expired hold")
      return yield* paid(order, null)
    }
    const session = yield* currentSession(order)
    if (session?.status !== "COMPLETED") return yield* new PaymentNotCompleted({ orderId: id, sessionStatus: session?.status ?? "NOT_OPENED" })
    return yield* paid(order, session)
  }, checkoutLock.withPermit)
  const startCheckout = Effect.fn("Marketplace.startCheckout")(function*(id: OrderId, options?: {returnOrigin?: string | undefined}) {
    const {order, listing} = yield* getOrder(id)
    if (!awaitingPayment(order) || order.amountCents <= 0 || DateTime.isLessThanOrEqualTo(order.holdExpiresAt, yield* DateTime.now)) {
      return yield* invalid(order, "checkout")
    }
    const title = `${listing.title} (${listing.merchantName})`
    const origin = orderOrigin(options?.returnOrigin, config.webOrigin)
    const attempts = yield* store.checkoutAttempts(id)
    let attempt = attempts.at(-1) ?? (yield* newAttempt(order, 0, origin, title))
    let existing = attempt.sessionId ? yield* bilt.getSession(attempt.sessionId) : null
    if (existing && unpaidTerminal.has(existing.status)) {
      attempt = yield* newAttempt(order, attempt.attempt + 1, origin, title)
      existing = null
    }
    const session = existing?.status === "COMPLETED" ? existing : yield* createSession(order, attempt)
    if (session.status === "COMPLETED") {
      const current = yield* paid(order, session)
      return { order: current.order, launchUrl: `${attempt.origin}/orders/${id}`, launchExpiresAt: null }
    }
    if (!session.launchUrl) return yield* invalid(order, "continue in the existing Bilt checkout or wait for it to expire")
    yield* feed.publish({ kind: "checkout", orderId: id, message: "Bilt checkout is ready." })
    return { order: (yield* getOrder(id)).order, launchUrl: session.launchUrl, launchExpiresAt: session.launchCodeExpiresAt }
  }, checkoutLock.withPermit)

  const release = Effect.fn("Marketplace.releaseHold")(function*(order: Order, status: "expired" | "cancelled") {
    const changed = yield* store.transitionOrder(order.id, ["held", "checkout_open"], () => ({status}))
    if (Option.isSome(changed)) {
      yield* returnSeats(order)
      yield* feed.publish({ kind: "hold", orderId: order.id, listingId: order.listingId, message: `Hold ${status}.` })
    }
  }, store.transaction)
  const cancelOrder = Effect.fn("Marketplace.cancelOrder")(function*(id: OrderId) {
    const view = yield* getOrder(id)
    if (view.order.status === "cancelled") return view
    if (!awaitingPayment(view.order)) return yield* invalid(view.order, "cancel")
    const session = yield* currentSession(view.order).pipe(Effect.mapError(() => invalid(view.order, "verify checkout before cancelling")))
    if (session?.status === "COMPLETED") {
      yield* paid(view.order, session)
      return yield* invalid(view.order, "cancel paid order")
    }
    if (session && !unpaidTerminal.has(session.status)) return yield* invalid(view.order, "cancel on Bilt before releasing this seat")
    yield* release(view.order, "cancelled")
    return yield* getOrder(id)
  }, checkoutLock.withPermit)
  const sweepOne = Effect.fn("Marketplace.sweepHold")(function*(id: OrderId) {
    const {order} = yield* getOrder(id)
    if (!awaitingPayment(order)) return null
    const session = yield* currentSession(order)
    if (session?.status === "COMPLETED") {
      yield* paid(order, session)
      return "paid"
    }
    if (session && !unpaidTerminal.has(session.status)) return null
    yield* release(order, "expired")
    return "expired"
  }, checkoutLock.withPermit)
  const sweepHolds = Effect.gen(function*() {
    const rows = yield* store.overdueHolds(yield* DateTime.now)
    let expired = 0, verified = 0
    for (const row of rows) {
      const result = yield* sweepOne(row.id).pipe(Effect.catch(() => Effect.succeed(null)))
      if (result === "paid") verified++
      if (result === "expired") expired++
    }
    for (const row of yield* store.ordersByStatus("needs_attention")) yield* refund(row)
    return { expired, paid: verified }
  })
  const retryBooking = Effect.fn("Marketplace.retryBooking")(function*(id: OrderId) {
    const {order} = yield* getOrder(id)
    if (order.status !== "needs_attention" || Option.isSome(yield* kv.get(refundKey(id)))) return yield* invalid(order, "retry booking")
    const changed = yield* store.transitionOrder(id, ["needs_attention"], () => ({ status: "paid", failureReason: null }))
    if (Option.isSome(changed)) yield* launchBooking(id)
    return yield* getOrder(id)
  }, Effect.uninterruptible, checkoutLock.withPermit)

  for (const row of yield* store.ordersByStatus("booking")) {
    yield* store.transitionOrder(row.id, ["booking"], () => ({
      status: "needs_attention", failureReason: "Booking was interrupted. Check the merchant before retrying."
    }))
  }
  for (const row of yield* store.ordersByStatus("paid")) yield* launchBooking(row.id)
  return { getOrder, listOrders, startCheckout, confirmPayment, cancelOrder, retryBooking, sweepHolds }
})
