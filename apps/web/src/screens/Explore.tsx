import { useMutation } from "@tanstack/react-query"
import { ListingId } from "@open-seats/domain"
import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { useApi } from "../api/context.tsx"
import { useListing, useListings, useMe, useOrderCache, useTimeZone } from "../api/queries.ts"
import type { Category } from "../api/types.ts"
import { categoryLabel, categoryOrder, sourceLabel } from "../lib/category.ts"
import { useNow } from "../lib/clock.ts"
import { dollars, points } from "../lib/format.ts"
import { formatLongDate, formatWhen, localHour, startsIn, toMillis, type When } from "../lib/time.ts"
import { Art, ListingCard, Notice, Result } from "../shared.tsx"

const periods: ReadonlyArray<[When, string]> = [
  ["any", "Any time"],
  ["tonight", "Tonight"],
  ["tomorrow", "Tomorrow"],
  ["weekend", "This weekend"]
]

export function Explore() {
  const [when, setWhen] = useState<When>("any")
  const [category, setCategory] = useState<Category | "">("")
  const [area, setArea] = useState("")
  const zone = useTimeZone()
  const now = useNow()
  const listings = useListings(when, zone)
  const areas = Array.from(new Set(listings.data?.map((l) => l.neighborhood))).sort()
  const available =
    listings.data?.filter((l) => (!category || l.category === category) && (!area || l.neighborhood === area)) ??
    []
  const hour = localHour(now, zone)
  return (
    <>
      <header className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="live-dot" /> New York City · {formatLongDate(now, zone)}
          </div>
          <h1>
            Going out <em>{hour >= 17 ? "tonight?" : "today?"}</em>
          </h1>
          <p>Last-minute seats at neighborhood classes, shows, and workshops. Find yours at a member price.</p>
          <Link className="hero-link" to="/agent">
            Ask the seat agent <span>↗</span>
          </Link>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="ticket back-ticket" />
          <div className="ticket front-ticket">
            <span className="ticket-rings" />
            <span className="ticket-stub" />
          </div>
        </div>
      </header>
      <section className="market">
        <div className="section-title">
          <h2>Open nearby</h2>
          <span className="fine">
            {listings.data && available.length + (available.length === 1 ? " experience" : " experiences")}
          </span>
        </div>
        <div className="filters">
          <div className="segments" aria-label="When">
            {periods.map(([value, text]) => (
              <button
                key={value}
                aria-pressed={when === value}
                onClick={() => {
                  setWhen(value)
                  setArea("")
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(categoryOrder.find((c) => c === e.target.value) ?? "")}
          >
            <option value="">All categories</option>
            {categoryOrder.map((c) => (
              <option value={c} key={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
          <select aria-label="Neighborhood" value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">All neighborhoods</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <Result query={listings}>
          {() =>
            available.length ? (
              <div className="cards">
                {available.map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </div>
            ) : (
              <div className="empty">
                <h3>No open seats for these filters.</h3>
                <Link to="/agent">Set a watch for the next release →</Link>
              </div>
            )
          }
        </Result>
      </section>
    </>
  )
}

export function ListingPage() {
  const id = ListingId.make(useParams().id ?? "")
  const listing = useListing(id)
  const zone = useTimeZone()
  const now = useNow()
  const me = useMe()
  const api = useApi()
  const navigate = useNavigate()
  const cache = useOrderCache()
  const [quantity, setQuantity] = useState(1)
  const hold = useMutation({
    mutationFn: () => api.orders.hold({ listingId: id, quantity }),
    onSuccess: (view) => {
      cache(view)
      void navigate("/orders/" + view.order.id)
    }
  })
  return (
    <>
      <Link className="back" to="/">
        ← Explore seats
      </Link>
      <Result query={listing}>
        {(l) => (
          <div className="split detail">
            <div>
              <Art listing={l} />
              <div className="eyebrow">
                {categoryLabel(l.category)} · {l.neighborhood}
              </div>
              <h1>{l.title}</h1>
              <h3>{l.merchantName}</h3>
              <p>{l.description}</p>
              <p className="fine">
                {l.source === "partner"
                  ? "Released by an Open Seats demo partner."
                  : "Discovered on " +
                    sourceLabel(l.sourceName) +
                    " by String. Open Seats estimates the discount."}
              </p>
            </div>
            <aside className="panel">
              <div className="eyebrow">Seat details</div>
              <h2>{formatWhen(toMillis(l.startsAt), now, zone)}</h2>
              <p>
                {l.address ?? l.neighborhood} · {startsIn(toMillis(l.startsAt), now)}
              </p>
              <hr />
              <div className="prices">
                <strong>{l.pointsPrice ? points(l.pointsPrice) : "Free"}</strong>
                {l.listPriceCents > 0 && (
                  <small>
                    {dollars(l.openSeatPriceCents)} <s>{dollars(l.listPriceCents)}</s>
                  </small>
                )}
              </div>
              <p>
                {l.seatsLeft !== null ? l.seatsLeft + " seats left" : "Seat count undisclosed"}
                {l.discountPct > 0 && " · " + l.discountPct + "% off as start time approaches"}
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  hold.mutate()
                }}
              >
                <label>
                  Seats
                  <input
                    type="number"
                    min="1"
                    max={l.seatsLeft ?? undefined}
                    value={quantity || ""}
                    required
                    onChange={(e) => setQuantity(e.target.valueAsNumber || 0)}
                  />
                </label>
                <button
                  className="primary"
                  disabled={hold.isPending || l.status !== "open" || toMillis(l.startsAt) <= now}
                >
                  {hold.isPending ? "Holding…" : "Hold my seat"}
                </button>
              </form>
              <Notice error={hold.error} />
              <p className="fine">Points are an estimate. Bilt staging checkout uses test payments.</p>
              {me.data?.profile?.pointsBalance != null &&
                l.pointsPrice * quantity > me.data.profile.pointsBalance && (
                  <p className="fine">The estimate exceeds your Bilt points balance.</p>
                )}
            </aside>
          </div>
        )}
      </Result>
    </>
  )
}
