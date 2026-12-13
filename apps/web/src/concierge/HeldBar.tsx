import type { OrderId } from "@open-seats/domain"
import { useMutation } from "@tanstack/react-query"
import { useApi } from "../api/context.tsx"
import { useOrderCache, useTimeZone } from "../api/queries.ts"
import type { OrderView } from "../api/types.ts"
import { useNow } from "../lib/clock.ts"
import { dollars, plural } from "../lib/format.ts"
import { countdown, formatTime, toMillis } from "../lib/time.ts"
import { Notice } from "../shared.tsx"

export function HeldBar({ view: { order, listing }, onReview }: { view: OrderView; onReview(id: OrderId): void }) {
  const api = useApi()
  const now = useNow(1000)
  const zone = useTimeZone()
  const update = useOrderCache()
  const cancel = useMutation({ mutationFn: () => api.orders.cancel(order.id), onSuccess: update })
  const remaining = toMillis(order.holdExpiresAt) - now
  if (remaining <= 0) return null
  return (
    <>
      <div className="flex w-full max-w-[760px] items-center gap-3 rounded-[16px] bg-[#000a14] px-4 py-3 text-white">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-medium">{listing.merchantName} · {formatTime(toMillis(listing.startsAt), zone)} · {plural(order.quantity, "seat")} held</div>
          <div className="text-[12.5px] text-white/60">Held · not paid yet · {countdown(remaining)} left · {dollars(order.amountCents)} total</div>
        </div>
        <button disabled={cancel.isPending} onClick={() => onReview(order.id)} className="h-9 rounded-full bg-[#99d5ff] px-4 text-[13px] font-medium whitespace-nowrap text-[#000a14]">Review held order</button>
        <button disabled={cancel.isPending} aria-label="Cancel hold" onClick={() => cancel.mutate()} className="text-[20px] text-white/60">×</button>
      </div>
      <Notice error={cancel.error} />
    </>
  )
}
