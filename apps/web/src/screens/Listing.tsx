import { ListingId } from "@open-seats/domain"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { useApi } from "../api/context.tsx"
import { useConfig, useListing, useMe, useOrderCache, useTimeZone } from "../api/queries.ts"
import type { Listing } from "../api/types.ts"
import { categoryLabel } from "../lib/category.ts"
import { useNow } from "../lib/clock.ts"
import { dollars, points } from "../lib/format.ts"
import { formatWhen, startsIn, toMillis } from "../lib/time.ts"
import { Art, Notice, Result } from "../shared.tsx"

export function ListingPage() {
  const id = ListingId.make(useParams().id ?? "")
  const listing = useListing(id)
  const config = useConfig()
  return <main className="mx-auto min-w-0 max-w-[680px] flex-1 md:py-7">
    <Result query={listing}>{l => <div className="flex flex-col overflow-clip md:rounded-[24px] md:border md:border-line">
      <div className="relative h-[300px] shrink-0">
        <Art listing={l} />
        <Link to="/" aria-label="Explore seats" className="absolute left-4 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 shadow-[0_2px_8px_rgba(0,0,0,0.12)] backdrop-blur">
          <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true">
            <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        {l.discountPct > 0 && <span className="absolute bottom-4 right-4 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold">{l.discountPct}% off</span>}
      </div>
      <div className="flex flex-col gap-2 px-5 pt-5">
        <span className="text-[12.5px] text-ink-3">
          {categoryLabel(l.category)} · {l.neighborhood} · {l.source === "partner" ? "Partner release" : "String-scouted"}
        </span>
        <h1 className="text-[26px] font-semibold leading-[1.12] tracking-[-0.025em]">{l.title}</h1>
        <p className="text-[14.5px] text-ink-2">{l.merchantName}</p>
        <p className="pt-2 text-[15px] leading-[1.55] text-ink-2">{l.description}</p>
      </div>
      <dl className="mx-5 mt-5 border-t border-line text-[14.5px]">
        <Row k="Where" v={l.address ?? l.neighborhood} />
        <Row k="Seats" v={l.seatsLeft !== null ? `${l.seatsLeft} left` : "Seat count undisclosed"} />
        <Row k="Found by" v={l.source === "partner" ? "Partner release from the studio" : "String-scouted; discount estimated"} />
        <Row k="Hold" v={config.data ? `Up to ${config.data.holdMinutes} minutes to check out` : "Until checkout expires"} />
      </dl>
      <Link to={`/chat?ctx=${l.id}`} className="mx-5 my-5 text-sm font-medium underline underline-offset-4">Ask your concierge about this seat</Link>
      <Hold key={l.id} l={l} />

    </div>}</Result>
  </main>
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-3.5">
      <dt className="shrink-0 text-ink-3">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}

function Hold({l}: {l: Listing}) {
  const api = useApi()
  const navigate = useNavigate()
  const cache = useOrderCache()
  const me = useMe().data
  const zone = useTimeZone()
  const now = useNow()
  const [selection, setQty] = useState<number>()
  const max = l.seatsLeft ?? Infinity
  const qty = selection ?? Math.min(me?.member.preferences?.partySize ?? 1, Math.max(1,max))
  const pts = l.pointsPrice * qty
  const balance = me?.profile?.pointsBalance
  const available = l.status === "open" && toMillis(l.startsAt) > now && max >= qty
  const hold = useMutation({
    mutationFn: () => api.orders.hold({ listingId: l.id, quantity: qty }),
    onSuccess: view => {
      cache(view)
      void navigate("/orders/" + view.order.id)
    }
  })
  return (
    <div className="sticky bottom-0 mt-auto border-t border-line bg-white/95 px-5 pb-4 pt-3 backdrop-blur">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="flex flex-col">
              <span className="text-[17px] font-semibold tracking-[-0.01em]">{pts ? `${points(pts)} · ${dollars(l.openSeatPriceCents * qty)}` : "Free"}</span>
              <span className="text-[12px] text-ink-3">{formatWhen(toMillis(l.startsAt),now,zone) + " · " + startsIn(toMillis(l.startsAt),now)}</span>
            </span>
            <span className="flex items-center gap-2.5">
              <button aria-label="Fewer seats" disabled={hold.isPending || qty <= 1} onClick={() => setQty(qty - 1)} className="h-9 w-9 rounded-full border border-line text-[17px] disabled:opacity-30">−</button>
              <span className="w-4 text-center text-[16px] tabular-nums">{qty}</span>
              <button aria-label="More seats" disabled={hold.isPending || qty >= max} onClick={() => setQty(qty + 1)} className="h-9 w-9 rounded-full border border-line text-[17px] disabled:opacity-30">+</button>
            </span>
          </div>
          {balance != null && pts > balance && <p className="rounded-[10px] bg-[#fff6e5] px-3 py-2 text-[12.5px] text-[#7a5200]">More than your {balance.toLocaleString()} points. You can still hold it.</p>}
          <Notice error={hold.error} />
          <button onClick={() => hold.mutate()} disabled={hold.isPending || !available} className="h-12 rounded-full bg-ink text-[15.5px] font-medium text-white disabled:opacity-60">
            {hold.isPending ? "Holding…" : available ? "Hold my seat" : "Unavailable"}
          </button>
          <p className="text-center text-xs text-ink-2">A hold is free. Points are estimates. Bilt staging accepts test payments only.</p>
        </div>
    </div>
  )
}
