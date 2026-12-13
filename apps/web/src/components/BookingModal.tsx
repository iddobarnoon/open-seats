import { useMutation } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { Link } from "react-router"
import { useApi } from "../api/context.tsx"
import { useMe, useOrder, useOrderCache, useTimeZone } from "../api/queries.ts"
import type { Listing, OrderView } from "../api/types.ts"
import { useNow } from "../lib/clock.ts"
import { ratingFor } from "../lib/demo.ts"
import { coverImage } from "../lib/discovery.ts"
import { dollars, points } from "../lib/format.ts"
import { formatLongDate, formatTime, toMillis } from "../lib/time.ts"
import { reservationStatus } from "../lib/reservation.ts"
import { Notice } from "../shared.tsx"

type Method = "points" | "cash" | "card"

// Paying with points or Bilt Cash isn't wired up yet: the backend only takes cards through
// Bilt Checkout (staging). Both stay visible so members see their balances, but can't be picked.
// Flip to false once the backend can redeem them.
const SOON: boolean = true

export function BookingModal({ listing: l, onClose }: { listing: Listing; onClose: () => void }) {
  const api = useApi()
  const cache = useOrderCache()
  const me = useMe().data
  const zone = useTimeZone()
  const now = useNow()
  const rating = ratingFor(l)
  const max = l.seatsLeft ?? 8
  const [qty, setQty] = useState(1)
  // The session's own page, when we found it on the web. Only real web links are shown.
  const link = l.sourceUrl ?? l.bookingUrl
  const page = link && /^https?:\/\//.test(link) ? link : null
  const pts = l.pointsPrice * qty
  const cents = l.openSeatPriceCents * qty
  const free = cents === 0
  const pointsBalance = me?.profile?.pointsBalance ?? null
  const cashBalance = me?.profile?.biltCashCents ?? null
  const canPoints = !SOON && pointsBalance != null && pointsBalance >= pts
  const canCash = !SOON && cashBalance != null && cashBalance >= cents
  const [picked, setPicked] = useState<Method | null>(null)
  const method: Method = picked ?? (canPoints ? "points" : canCash ? "cash" : "card")
  const start = toMillis(l.startsAt)
  const end = l.endsAt ? toMillis(l.endsAt) : null
  const available = l.status === "open" && start > now && max >= qty

  const confirm = useMutation({
    mutationFn: (id: OrderView["order"]["id"]) => api.orders.confirm(id),
    onSuccess: cache
  })
  const hold = useMutation({
    mutationFn: () => api.orders.hold({ listingId: l.id, quantity: qty }),
    onSuccess: held => {
      cache(held)
      // Keep the original hold if confirmation fails so retrying cannot reserve a second seat.
      if (held.order.amountCents === 0) confirm.mutate(held.order.id)
    }
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener("keydown", onKey)
    }
  }, [onClose])

  const options: { key: Method; label: string; price: string; note: string; ok: boolean }[] = [
    { key: "points", label: "Bilt Points", price: points(pts), note: SOON ? `Coming soon${pointsBalance != null ? ` · ${points(pointsBalance)} available` : ""}` : pointsBalance != null ? `${points(pointsBalance)} available` : "Connect Bilt to see your balance", ok: canPoints },
    { key: "cash", label: "Bilt Cash", price: dollars(cents), note: SOON ? `Coming soon${cashBalance != null ? ` · ${dollars(cashBalance)} available` : ""}` : cashBalance != null ? `${dollars(cashBalance)} available` : "Connect Bilt to see your balance", ok: canCash },
    { key: "card", label: "Card", price: dollars(cents), note: "Pay with Bilt Checkout", ok: true }
  ]
  const total = free ? "Free" : method === "points" ? points(pts) : dollars(cents)

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 animate-[os-fade_.2s_ease-out]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Book ${l.title}`} onClick={e => e.stopPropagation()} className="flex max-h-[92dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_24px_60px_rgba(0,10,20,0.25)] animate-[os-ask-in_.3s_cubic-bezier(0.32,0.72,0,1)]">
        <div className="relative h-[140px] shrink-0 bg-[#f0f0f0]">
          {coverImage(l) && <img src={coverImage(l) ?? undefined} alt="" className="size-full object-cover" />}
          <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/95 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 5l10 10M15 5 5 15" /></svg>
          </button>
        </div>

        {hold.data ? (
          <div className="flex flex-col items-center px-7 pb-7 pt-6 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-[#f0f7fe] text-[#2f6aa3]">
              <svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
            </span>
            <ReservationResult initial={hold.data} confirmError={confirm.error} />
            <button onClick={onClose} className="mt-2 h-11 w-full rounded-full text-[14px] font-medium hover:bg-[#f5f5f5]">Keep exploring</button>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-4 pt-5">
              <div className="text-center">
                <p className="text-[18px] font-medium leading-[24px]">{l.title}</p>
                <p className="mt-1 text-[14px] text-[#6b6b6b]">{l.merchantName} · {l.neighborhood}</p>
                {rating && <p className="mt-1 text-[13px] text-[#6b6b6b]"><span className="font-medium text-[#000a14]">★ {rating.score.toFixed(1)}</span> ({rating.count} reviews)</p>}
                {l.description && <p className="mx-auto mt-3 line-clamp-3 max-w-[400px] text-[14px] leading-[20px] text-[#6b6b6b]">{l.description}</p>}
                {page && <a href={page} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-[#2f6aa3] underline-offset-4 hover:underline">View on {l.merchantName}’s site<svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 5h7v7M15 5 6 14" /></svg></a>}
                <p className="mt-5 text-[22px] leading-[28px]">{formatLongDate(start, zone)}</p>
                <p className="text-[22px] leading-[28px]">{formatTime(start, zone)}{end ? ` – ${formatTime(end, zone)}` : ""}</p>
              </div>

              <div className="mt-6 flex items-center justify-between rounded-[18px] bg-[#f8f8f8] px-4 py-3">
                <span className="flex flex-col">
                  <span className="text-[14px] font-medium">Seats</span>
                  <span className="text-[12.5px] text-[#6b6b6b]">{l.seatsLeft !== null ? `${l.seatsLeft} left` : "Open seats"}</span>
                </span>
                <span className="flex items-center gap-3">
                  <button aria-label="Fewer seats" disabled={hold.isPending || qty <= 1} onClick={() => setQty(qty - 1)} className="grid size-8 place-items-center rounded-full border border-[#dddfe1] bg-white text-[16px] disabled:opacity-30">−</button>
                  <span className="w-5 text-center text-[20px] font-medium tabular-nums">{qty}</span>
                  <button aria-label="More seats" disabled={hold.isPending || qty >= max} onClick={() => setQty(qty + 1)} className="grid size-8 place-items-center rounded-full border border-[#dddfe1] bg-white text-[16px] disabled:opacity-30">+</button>
                </span>
              </div>

              {!free && (
                <fieldset className="mt-5">
                  <legend className="text-[14px] font-medium">Pay with</legend>
                  <div className="mt-2 flex flex-col gap-2">
                    {options.map(o => {
                      const on = method === o.key
                      return (
                        <label key={o.key} className={`flex items-center gap-3 rounded-[16px] border px-4 py-3 transition-colors ${!o.ok ? "cursor-not-allowed opacity-45" : "cursor-pointer"} ${on ? "border-[#000a14] bg-white" : "border-[#e6e8ea] hover:border-[#c9ccd0]"}`}>
                          <input type="radio" name="pay" className="sr-only" checked={on} disabled={!o.ok} onChange={() => setPicked(o.key)} />
                          <span className={`grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] ${on ? "border-[#000a14] bg-[#000a14]" : "border-[#b5b8bb]"}`}>
                            {on && <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 10.5 3 3 7-7" /></svg>}
                          </span>
                          <span className="flex flex-1 flex-col">
                            <span className="text-[14px] font-medium">{o.label}</span>
                            <span className="text-[12.5px] text-[#6b6b6b]">{o.ok || SOON ? o.note : `Not enough · ${o.note}`}</span>
                          </span>
                          <span className="text-[14px] font-medium tabular-nums">{o.price}</span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              )}
            </div>

            <div className="border-t border-[#eef0f2] px-7 pb-6 pt-4">
              <Notice error={hold.error} />
              <button onClick={() => hold.mutate()} disabled={hold.isPending || !available} className="h-12 w-full rounded-full bg-[#000a14] text-[15px] font-medium text-white transition-colors hover:bg-[#1f2a36] disabled:opacity-50">
                {hold.isPending ? "Reserving…" : available ? `Reserve · ${total}` : "No longer available"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ReservationResult({ initial, confirmError }: { initial: OrderView; confirmError: Error | null }) {
  const current = useOrder(initial.order.id)
  const { order, listing } = current.data ?? initial
  const zone = useTimeZone()
  const now = useNow(1000)
  const start = toMillis(listing.startsAt)
  const remaining = toMillis(order.holdExpiresAt) - now
  const pending = order.status === "held" || order.status === "checkout_open"
  const state = pending && remaining <= 0 ? "expired"
    : pending && confirmError ? "attention"
    : reservationStatus(order.status, order.booking?.outcome ?? null, order.amountCents === 0)
  const [title, detail] = {
    held: [
      order.quantity === 1 ? "Your seat is held" : `${order.quantity} seats held`,
      `We’ll hold it until ${formatTime(toMillis(order.holdExpiresAt), zone)} while you pay. It’s already in Upcoming.`
    ],
    confirming: ["Confirming your seat", `Your concierge is confirming with ${listing.merchantName}. Check progress in Upcoming.`],
    booked: ["You’re booked", "You’ll find the confirmation in Upcoming."],
    practice: ["Practice run complete", "The agent stopped before registration. No ticket was issued."],
    merchant_payment: ["Merchant payment needed", "The agent stopped at the merchant’s payment page."],
    cancelled: ["Hold cancelled", "This seat is no longer reserved."],
    expired: ["Hold expired", "Check your order for the latest status."],
    refunded: ["Payment refunded", "Your booking was not completed."],
    attention: ["Check your order", "Open the order to see what happened before trying again."]
  }[state]
  const upcoming = state === "booked" || state === "confirming"
  return (
    <>
      <p role="status" className="mt-3 text-[19px] font-medium">{title}</p>
      <p className="mt-1 text-[14px] text-[#6b6b6b]">{listing.title} · {formatLongDate(start, zone)}, {formatTime(start, zone)}</p>
      <p className="mt-3 text-[13px] text-[#6b6b6b]">{detail}</p>
      <Notice error={current.error ?? (pending ? confirmError : null)} />
      <Link to={upcoming ? "/orders" : `/orders/${order.id}`} className="mt-6 grid h-12 w-full place-items-center rounded-full bg-[#000a14] text-[15px] font-medium text-white">
        {state === "held" ? "Finish booking" : upcoming ? "View in Upcoming" : "View order"}
      </Link>
    </>
  )
}
