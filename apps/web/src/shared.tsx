import { useState, type ReactNode } from "react"
import { Link } from "react-router"
import { useActivityFeed } from "./api/activity.tsx"
import { errorMessage } from "./api/errors.ts"
import { useTimeZone } from "./api/queries.ts"
import type { Listing, Order } from "./api/types.ts"
import { categoryLabel } from "./lib/category.ts"
import { useNow } from "./lib/clock.ts"
import { experiencePhoto, listingImage } from "./lib/experiencePhotos.ts"
import { relativeTime, toMillis } from "./lib/time.ts"

export const Notice = ({ error }: { error: unknown }) =>
  error ? (
    <p className="my-3 rounded-[12px] bg-[#fff6e5] px-4 py-3 text-[14px] text-[#7a5200]" role="alert">
      {errorMessage(error)}
    </p>
  ) : null

export function Result<T>({
  query,
  children
}: {
  query: { data: T | undefined; error: Error | null; refetch(): Promise<unknown> }
  children(data: T): ReactNode
}) {
  if (query.data !== undefined) return children(query.data)
  if (query.error)
    return (
      <div className="p-8 text-center text-sm text-ink-2">
        <Notice error={query.error} />
        <button className="rounded-full bg-soft px-4 py-2" onClick={() => void query.refetch()}>Try again</button>
      </div>
    )
  return (
    <p role="status" className="p-8 text-center text-sm text-ink-2">
      Loading…
    </p>
  )
}

export const labelStatus = (order: Order) => {
  if (order.status === "refunded") return "Refunded"
  if (order.booking?.outcome === "dry_run_complete") return "Practice run complete"
  if (order.booking?.outcome === "ready_for_merchant_payment") return "Merchant payment needed"
  return order.status.replaceAll("_", " ")
}

const tones = {
  pottery: "#d9c3a8", tufting: "#c9cfe0", art: "#e3d2cf", craft: "#d6dcc8", cooking: "#e6d3b8", fitness: "#d0d8d8",
  dance: "#e2cbd8", music: "#cdc8dc", comedy: "#e6dcb6", theater: "#d8c4c4", wellness: "#c8d8cc", social: "#dccfc2",
  talk: "#cfd4da", other: "#dcdcdc"
}

export function Art({ listing, small }: { listing: Listing; small?: boolean }) {
  const [broken, setBroken] = useState<readonly string[]>([])
  const preferred = listingImage(listing)
  const image = broken.includes(preferred) ? experiencePhoto(listing) : preferred
  return !broken.includes(image) ? (
    <img src={image} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setBroken(previous => [...previous, image])} />
  ) : (
    <span className="flex h-full w-full items-end p-4" style={{ background: tones[listing.category] }}>
      {!small && <span className="text-[28px] font-semibold tracking-[-0.03em] text-black/25">{categoryLabel(listing.category)}</span>}
    </span>
  )
}

export function ActivityFeed({ merchant = false }: { merchant?: boolean }) {
  const feed = useActivityFeed()
  const now = useNow()
  const zone = useTimeZone()
  const rows = feed.items.filter((a) => !merchant || a.kind === "scan" || a.kind === "listing").slice(0, 12)
  return (
    <section className="rounded-[24px] border border-[#e7e7e7] p-6 text-[14px]">
      <div className="flex items-center justify-between text-[18px] font-medium">
        <h2>Activity</h2>
        <small className="rounded-full bg-soft px-3 py-1 text-[12px]">{feed.status}</small>
      </div>
      {rows.length === 0 && <p>{feed.loaded ? "No activity yet." : "Loading activity…"}</p>}
      {rows.map((a) => (
        <div className="mt-3 border-t border-line pt-3" key={a.id}>
          <span className="text-[12px] text-ink-2">
            {a.kind} · {relativeTime(toMillis(a.createdAt), now, zone)}
          </span>
          <p>{a.message}</p>
          {a.orderId && (
            <Link className="underline underline-offset-4" to={(typeof a.data?.payUrl === "string" ? "/pay/" : "/orders/") + a.orderId}>
              {typeof a.data?.payUrl === "string" ? "Review checkout" : "View order"} →
            </Link>
          )}
        </div>
      ))}
    </section>
  )
}

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-8 flex items-center gap-3">
      <Link to="/" aria-label="Back to Neighborhood" className="grid size-10 shrink-0 place-items-center rounded-full bg-soft">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Link>
      <h1 className="text-[22px] font-semibold">{title}</h1>
      {children}
    </header>
  )
}
