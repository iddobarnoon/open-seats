import { OrderId } from "@open-seats/domain"
import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router"
import { useApi } from "../api/context.tsx"
import { isApiError } from "../api/errors.ts"
import { useOrder, useOrderCache, useOrders, useTimeZone } from "../api/queries.ts"
import type { BookingInfo, OrderView } from "../api/types.ts"
import { useNow } from "../lib/clock.ts"
import { dollars, plural, points } from "../lib/format.ts"
import { countdown, formatDateTime, toMillis } from "../lib/time.ts"
import { labelStatus, Notice, PageHeading, Result } from "../shared.tsx"

export function Orders() {
  const list = useOrders()
  const zone = useTimeZone()
  const now = useNow()
  return (
    <>
      <PageHeading kicker="Member wallet" title="My seats" />
      <Result query={list}>
        {(orders) => {
          const future = (v: OrderView) =>
            toMillis(v.listing.startsAt) > now && !["expired", "cancelled", "refunded"].includes(v.order.status)
          return orders.length ? (
            [true, false].map((upcoming) => {
              const rows = orders.filter((v) => future(v) === upcoming)
              return (
                rows.length > 0 && (
                  <section className="order-group" key={String(upcoming)}>
                    <h2>{upcoming ? "Upcoming" : "Past"}</h2>
                    {rows.map(({ order, listing }) => (
                      <Link className="order-row" key={order.id} to={"/orders/" + order.id}>
                        <div className="date-block">{formatDateTime(toMillis(listing.startsAt), zone)}</div>
                        <div>
                          <h3>{listing.title}</h3>
                          <span>
                            {plural(order.quantity, "seat")} · {points(order.pointsPrice)}
                          </span>
                        </div>
                        <strong className="badge">{labelStatus(order)}</strong>
                        <span>→</span>
                      </Link>
                    ))}
                  </section>
                )
              )
            })
          ) : (
            <div className="empty">
              <h3>Your held seats will appear here.</h3>
              <Link to="/">Explore seats →</Link>
            </div>
          )
        }}
      </Result>
    </>
  )
}

function BookingView({ booking, active }: { booking: BookingInfo; active: boolean }) {
  const api = useApi()
  const zone = useTimeZone()
  const frame = useRef<HTMLIFrameElement>(null)
  const [ended, setEnded] = useState(false)
  let address: URL | undefined
  if (booking.watchUrl && URL.canParse(booking.watchUrl)) {
    const parsed = new URL(booking.watchUrl)
    if (parsed.protocol === "https:" || (__FIXTURES__ && parsed.origin === location.origin)) address = parsed
  }
  address?.searchParams.set("chrome", "off")
  const origin = address?.origin
  useEffect(() => {
    setEnded(false)
    const onMessage = (event: MessageEvent<unknown>) => {
      if (
        event.origin === origin &&
        event.source === frame.current?.contentWindow &&
        event.data &&
        typeof event.data === "object" &&
        "type" in event.data &&
        event.data.type === "session.ended"
      )
        setEnded(true)
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [origin, booking.browserSessionId])
  return (
    <section className="panel">
      <span className="eyebrow">Merchant booking</span>
      <h2>
        {booking.outcome === "confirmed"
          ? "Booking confirmation"
          : booking.mode === "dry_run"
            ? "Practice run"
            : "Booking activity"}
      </h2>
      {booking.summary && <p>{booking.summary}</p>}
      {active && !ended && address ? (
        <iframe
          ref={frame}
          title="Live String browser"
          src={address.href}
          allow="clipboard-read; clipboard-write"
        />
      ) : (
        booking.screenshotPath && (
          <img className="shot" src={api.files.url(booking.screenshotPath)} alt="Final merchant booking screen" />
        )
      )}
      {booking.steps.map((step, i) => (
        <div className="activity" key={i}>
          <small>{formatDateTime(toMillis(step.at), zone)}</small>
          <p>{step.text}</p>
        </div>
      ))}
    </section>
  )
}

function OrderActions({
  view,
  checkoutReturn,
  oneTap
}: {
  view: OrderView
  checkoutReturn: string | null
  oneTap: boolean
}) {
  const api = useApi()
  const cache = useOrderCache()
  const { order, listing } = view
  const now = useNow(1000)
  const remaining = toMillis(order.holdExpiresAt) - now
  const payable = ["held", "checkout_open"].includes(order.status)
  const free = order.amountCents === 0
  const confirm = useMutation({
    mutationFn: () => api.orders.confirm(order.id),
    onSuccess: cache,
    retry: (failures, error) =>
      checkoutReturn === "success" && failures < 4 && isApiError(error) && error.tag === "PaymentNotCompleted",
    retryDelay: 4500
  })
  const checkout = useMutation({
    mutationFn: () => api.orders.checkout(order.id, window.location.origin),
    onSuccess: (launch) => window.location.assign(launch.launchUrl)
  })
  const update = useMutation({
    mutationFn: (action: "cancel" | "retryBooking") => api.orders[action](order.id),
    onSuccess: cache
  })
  const auto = useRef(false)
  const confirmPayment = confirm.mutate
  const openCheckout = checkout.mutate
  useEffect(() => {
    if (auto.current || !payable) return
    if (checkoutReturn === "success") {
      auto.current = true
      confirmPayment()
    } else if (oneTap && !free && remaining > 0) {
      auto.current = true
      openCheckout()
    }
  }, [checkoutReturn, oneTap, free, payable, remaining, confirmPayment, openCheckout])
  const busy = confirm.isPending || checkout.isPending || update.isPending
  const state = labelStatus(order)
  const zone = useTimeZone()
  const stage = payable
    ? order.status === "held"
      ? 0
      : 1
    : order.status === "paid"
      ? 2
      : order.status === "booking"
        ? 3
        : order.status === "confirmed"
          ? 4
          : -1
  return (
    <>
      <Link className="back" to="/orders">
        ← My seats
      </Link>
      <PageHeading kicker="Your order" title={listing.title}>
        <p>
          {formatDateTime(toMillis(listing.startsAt), zone)} · {listing.merchantName}
        </p>
      </PageHeading>
      <div className="split">
        <div className="stack">
          <section className="panel ticket-panel">
            <span className="eyebrow">Order status</span>
            <h2 className="status">{state}</h2>
            {payable && (
              <p>{remaining > 0 ? "Hold expires in " + countdown(remaining) : "The hold deadline has passed."}</p>
            )}
            {stage >= 0 && (
              <ol className="timeline">
                {["Held", "Checkout", "Paid", "Booking", "Result"].map((step, i) => (
                  <li key={step} className={i <= stage ? "reached" : ""}>
                    {step}
                  </li>
                ))}
              </ol>
            )}
            {order.booking?.outcome === "dry_run_complete" && (
              <p>The agent stopped before the final registration click.</p>
            )}
            {order.booking?.outcome === "ready_for_merchant_payment" && (
              <p>The agent stopped at the merchant’s payment page.</p>
            )}
            {order.booking?.confirmationCode && (
              <p>
                Confirmation <strong>{order.booking.confirmationCode}</strong>
              </p>
            )}
            {order.failureReason && <p>{order.failureReason}</p>}
            {payable && checkoutReturn === "cancel" && <p>You returned from checkout before paying.</p>}
            {payable && checkoutReturn === "expired" && (
              <p>The checkout link expired. You can reopen it while the hold is active.</p>
            )}
            {payable && (
              <div className="buttons">
                {checkoutReturn === "success" || free ? (
                  <button
                    className="primary"
                    disabled={busy || (free && remaining <= 0)}
                    onClick={() => confirm.mutate()}
                  >
                    {confirm.isPending ? "Checking…" : free ? "Confirm free seat" : "Check payment again"}
                  </button>
                ) : (
                  <button className="primary" disabled={busy || remaining <= 0} onClick={() => checkout.mutate()}>
                    {checkout.isPending ? "Opening checkout…" : "Pay with Bilt Checkout"}
                  </button>
                )}
                {checkoutReturn !== "success" && (
                  <button disabled={busy} onClick={() => update.mutate("cancel")}>
                    Cancel hold
                  </button>
                )}
              </div>
            )}
            {order.status === "needs_attention" && (
              <button disabled={busy} onClick={() => update.mutate("retryBooking")}>
                Retry booking
              </button>
            )}
            <Notice error={confirm.error ?? checkout.error ?? update.error} />
          </section>
          {order.booking && <BookingView booking={order.booking} active={order.status === "booking"} />}
        </div>
        <aside className="panel">
          <span className="eyebrow">Seat summary</span>
          <h2>{plural(order.quantity, "seat")}</h2>
          <p>{listing.neighborhood}</p>
          <hr />
          <div className="prices">
            <strong>{points(order.pointsPrice)}</strong>
            <small>{dollars(order.amountCents)}</small>
          </div>
          <p className="fine">Bilt staging checkout. Test payments only. Your points balance stays the same.</p>
          <Link to={"/listing/" + listing.id}>Listing details →</Link>
        </aside>
      </div>
    </>
  )
}

export function OrderPage({ oneTap = false }: { oneTap?: boolean }) {
  const id = OrderId.make(useParams().id ?? "")
  const order = useOrder(id)
  const [params] = useSearchParams()
  return (
    <Result query={order}>
      {(view) => <OrderActions key={id} view={view} oneTap={oneTap} checkoutReturn={params.get("checkout")} />}
    </Result>
  )
}
