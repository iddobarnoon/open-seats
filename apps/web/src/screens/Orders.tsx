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
import { Art, labelStatus, Notice, PageHeading, Result } from "../shared.tsx"

export function Orders() {
  const list = useOrders()
  const zone = useTimeZone()
  const now = useNow()
  return <div className="mx-auto w-full max-w-[760px] pb-20">
    <PageHeading title="My seats" />
    <Result query={list}>{orders => {
      const future = (v: OrderView) => toMillis(v.listing.startsAt) > now && !["expired", "cancelled", "refunded"].includes(v.order.status)
      if (!orders.length) return <p className="rounded-[20px] bg-subtle p-5 text-sm text-ink-2">Your held seats will appear here. <Link to="/" className="underline">Explore seats</Link></p>
      return [true, false].map(upcoming => {
        const rows = orders.filter(v => future(v) === upcoming)
        return rows.length > 0 && <section key={String(upcoming)} className="mb-10">
          <h2 className="mb-4 text-[20px] font-medium">{upcoming ? "Upcoming" : "Past"}</h2>
          <div className="divide-y divide-white overflow-hidden rounded-[20px] bg-subtle">
            {rows.map(view => <Link className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-soft" key={view.order.id} to={"/orders/" + view.order.id}>
              <OrderSummary view={view} zone={zone} />
              <span className="rounded-full bg-white px-3 py-1 text-[12px] font-medium capitalize">{labelStatus(view.order)}</span>
            </Link>)}
          </div>
        </section>
      })
    }}</Result>
  </div>
}

function OrderSummary({view: {order,listing},zone}: {view: OrderView; zone: string}) {
  return <div className="flex min-w-0 items-center gap-3">
    <span className="size-14 shrink-0 overflow-hidden rounded-[12px]"><Art listing={listing} small /></span>
    <span className="min-w-0">
      <span className="block truncate text-[15px] font-medium">{listing.title}</span>
      <span className="text-[12.5px] text-ink-2">{listing.merchantName} · {formatDateTime(toMillis(listing.startsAt),zone)} · {plural(order.quantity,"seat")}</span>
    </span>
  </div>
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
    <section className="mt-6 flex flex-col gap-3 border-t border-line pt-5 text-sm">
      <span className="text-[12px] text-ink-2">Merchant booking</span>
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
          className="aspect-video w-full rounded-[12px]" title="Live String browser"
          src={address.href}
          allow="clipboard-read; clipboard-write"
        />
      ) : (
        booking.screenshotPath && (
          <img className="w-full rounded-[12px]" src={api.files.url(booking.screenshotPath)} alt="Final merchant booking screen" />
        )
      )}
      {booking.steps.map((step, i) => (
        <div className="rounded-[12px] bg-subtle p-3" key={i}>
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
  oneTap,
  onClose
}: {
  view: OrderView
  checkoutReturn: string | null
  oneTap: boolean
  onClose: (() => void) | undefined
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
    if (!free && checkoutReturn === "success") {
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
  const active = payable && remaining > 0
  const primary = "mt-4 h-12 w-full rounded-full bg-ink text-[15px] font-medium text-white disabled:opacity-50"
  return (
    <div className={onClose ? "max-h-[90vh] w-[min(440px,94vw)] overflow-auto rounded-[24px] bg-white p-6 shadow-2xl" : "mx-auto mb-10 w-full max-w-[440px] rounded-[24px] border border-line bg-white p-6"}>
      <div className="flex items-center justify-between">
        <h1 className="text-[18px] font-medium">{payable ? "Review held order" : "Your order"}</h1>
        {onClose ? <button onClick={onClose} aria-label="Close" className="text-[20px] text-ink-2">×</button> : <Link to="/orders" aria-label="My seats" className="text-[20px] text-ink-2">×</Link>}
      </div>
      <Link className="mt-4 block rounded-[16px] bg-subtle p-3" to={"/listing/" + listing.id}>
        <OrderSummary view={view} zone={zone} />
      </Link>
      <p role="status" className={`mt-3 text-[13px] font-medium ${active ? "text-good" : "capitalize"}`}>
        {active ? `Held · not paid yet · ${countdown(remaining)} left` : payable ? "The hold deadline has passed." : state}
      </p>
      <div className="mt-5 flex justify-between text-[15px]"><span>Total</span><span className="font-medium">
        {free ? "Free" : `${dollars(order.amountCents)} · ${points(order.pointsPrice)}`}
      </span></div>
      {payable && <>
        {!free && <div className="mt-4 rounded-[14px] border border-ink p-3">
          <p className="text-[14px] font-medium">Bilt Checkout</p>
          <p className="text-[12.5px] text-ink-2">Staging only. Use a test card. Your points balance stays the same.</p>
        </div>}
        {checkoutReturn === "cancel" && <p className="mt-4 text-sm">You returned before paying.</p>}
        {checkoutReturn === "expired" && <p className="mt-4 text-sm">The checkout link expired.</p>}
        {checkoutReturn === "success" || free ? (
          <button className={primary} disabled={busy || (free && !active)} onClick={() => confirm.mutate()}>
            {confirm.isPending ? "Checking…" : free ? "Confirm free seat" : "Check payment again"}
          </button>
        ) : (
          <button className={primary} disabled={busy || !active} onClick={() => checkout.mutate()}>
            {checkout.isPending ? "Opening checkout…" : "Pay with Bilt Checkout"}
          </button>
        )}
        <p className="mt-2 text-center text-[12px] text-ink-2">A hold is separate from payment and booking.</p>
        {(free || checkoutReturn !== "success") && <button className="mt-2 h-8 w-full text-[13.5px] text-ink-2" disabled={busy} onClick={() => update.mutate("cancel")}>Cancel hold</button>}
      </>}
      {order.failureReason && <p className="mt-4 text-sm">{order.failureReason}</p>}
      {order.status === "needs_attention" && <button className={primary} disabled={busy} onClick={() => update.mutate("retryBooking")}>Retry booking</button>}
      <Notice error={confirm.error ?? checkout.error ?? update.error} />
      {order.booking?.outcome === "dry_run_complete" && <p className="mt-4 text-sm">Practice run only. The agent stopped before registration. No ticket was issued.</p>}
      {order.booking?.outcome === "ready_for_merchant_payment" && <p className="mt-4 text-sm">The agent stopped at the merchant’s payment page.</p>}
      {order.booking?.confirmationCode && <p className="mt-4 text-sm">Confirmation <strong>{order.booking.confirmationCode}</strong></p>}
      {order.booking && <BookingView booking={order.booking} active={order.status === "booking"} />}
    </div>
  )
}

export function OrderPage({ oneTap = false, id: selected, onClose }: { oneTap?: boolean; id?: OrderId; onClose?: () => void }) {
  const route = useParams()
  const id = selected ?? OrderId.make(route.id ?? "")
  const order = useOrder(id)
  const [params] = useSearchParams()
  return (
    <Result query={order}>
      {(view) => <OrderActions key={id} view={view} oneTap={oneTap} onClose={onClose} checkoutReturn={selected ? null : params.get("checkout")} />}
    </Result>
  )
}
