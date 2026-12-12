import { useState, type ReactNode } from "react"
import { Link } from "react-router"
import { useActivityFeed } from "./api/activity.tsx"
import { errorMessage } from "./api/errors.ts"
import { useTimeZone } from "./api/queries.ts"
import type { Listing, Order } from "./api/types.ts"
import { categoryLabel } from "./lib/category.ts"
import { useNow } from "./lib/clock.ts"
import { dollars, points } from "./lib/format.ts"
import { formatWhen, relativeTime, startsIn, toMillis } from "./lib/time.ts"

export const Notice = ({ error }: { error: unknown }) =>
  error ? (
    <p className="notice" role="alert">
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
      <div className="empty">
        <Notice error={query.error} />
        <button onClick={() => void query.refetch()}>Try again</button>
      </div>
    )
  return (
    <p role="status" className="empty">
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

export function Art({ listing }: { listing: Listing }) {
  const [broken, setBroken] = useState("")
  return (
    <div className={"art art-" + listing.category} aria-hidden="true">
      <span className="print">
        <i />
        <i />
        <i />
      </span>
      {listing.imageUrl && broken !== listing.imageUrl && (
        <img src={listing.imageUrl} alt="" loading="lazy" onError={() => setBroken(listing.imageUrl ?? "")} />
      )}
    </div>
  )
}

export function ListingCard({ listing }: { listing: Listing }) {
  const now = useNow()
  const zone = useTimeZone()
  return (
    <Link className="listing-card" to={"/listing/" + listing.id}>
      <div className="cover">
        <Art listing={listing} />
        <span className="paper-label">{categoryLabel(listing.category)}</span>
        {listing.discountPct > 0 && <span className="discount">{listing.discountPct}% off</span>}
      </div>
      <div className="card-body">
        <div className="eyebrow">
          {formatWhen(toMillis(listing.startsAt), now, zone)} · {listing.neighborhood}
        </div>
        <h3>{listing.title}</h3>
        <p>
          {listing.merchantName} · {startsIn(toMillis(listing.startsAt), now)}
        </p>
        <div className="prices">
          <strong>{listing.pointsPrice ? points(listing.pointsPrice) : "Free"}</strong>
          {listing.openSeatPriceCents > 0 && (
            <small>
              {dollars(listing.openSeatPriceCents)} <s>{dollars(listing.listPriceCents)}</s>
            </small>
          )}
        </div>
        <div className="fine">
          {listing.source === "partner" ? "Partner release" : "Scouted by String"}
          {listing.seatsLeft !== null && " · " + listing.seatsLeft + " seats left"}
        </div>
      </div>
    </Link>
  )
}

export function ActivityFeed({ merchant = false }: { merchant?: boolean }) {
  const feed = useActivityFeed()
  const now = useNow()
  const zone = useTimeZone()
  const rows = feed.items.filter((a) => !merchant || a.kind === "scan" || a.kind === "listing").slice(0, 12)
  return (
    <section className="panel">
      <div className="row">
        <h2>Activity</h2>
        <small className="badge">{feed.status}</small>
      </div>
      {rows.length === 0 && <p>{feed.loaded ? "No activity yet." : "Loading activity…"}</p>}
      {rows.map((a) => (
        <div className="activity" key={a.id}>
          <span className="eyebrow">
            {a.kind} · {relativeTime(toMillis(a.createdAt), now, zone)}
          </span>
          <p>{a.message}</p>
          {a.orderId && (
            <Link to={(typeof a.data?.payUrl === "string" ? "/pay/" : "/orders/") + a.orderId}>
              {typeof a.data?.payUrl === "string" ? "Review checkout" : "View order"} →
            </Link>
          )}
        </div>
      ))}
    </section>
  )
}

export function PageHeading({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <header className="page-heading">
      <span className="eyebrow">{kicker}</span>
      <h1>{title}</h1>
      {children}
    </header>
  )
}
