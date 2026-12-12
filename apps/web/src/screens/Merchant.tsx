import { Pricing } from "@open-seats/domain"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "react-router"
import { useApi } from "../api/context.tsx"
import type { ListingPatch } from "../api/live.ts"
import { keys, useConfig, useMerchantListings, useSources, useTimeZone } from "../api/queries.ts"
import type { Listing, Category } from "../api/types.ts"
import { categoryOrder, categoryLabel, sourceLabel } from "../lib/category.ts"
import { useNow } from "../lib/clock.ts"
import { points, dollars } from "../lib/format.ts"
import { fromLocalInput, formatDateTime, toLocalInput, toMillis } from "../lib/time.ts"
import { ActivityFeed, Notice, PageHeading, Result } from "../shared.tsx"

function useRefreshListings() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: keys.merchantListings })
    void client.invalidateQueries({ queryKey: keys.listings })
    void client.invalidateQueries({ queryKey: ["listing"] })
  }
}
function ReleaseForm() {
  const api = useApi()
  const zone = useTimeZone()
  const config = useConfig()
  const now = useNow()
  const [start, setStart] = useState(() => toLocalInput(now + 4 * 3_600_000, zone))
  const [price, setPrice] = useState("40")
  const [capacity, setCapacity] = useState("12")
  const [left, setLeft] = useState("4")
  const [category, setCategory] = useState<Category>("pottery")
  const startsAt = fromLocalInput(start, zone)
  const cents = Math.round(Number(price) * 100)
  const quote = Pricing.quote(
    {
      listPriceCents: cents,
      capacity: Number(capacity),
      seatsLeft: Number(left),
      hoursUntilStart: startsAt ? (toMillis(startsAt) - now) / 3_600_000 : 0
    },
    {
      ...Pricing.defaultPricingOptions,
      pointsPerDollar: config.data?.pointsPerDollar ?? Pricing.defaultPricingOptions.pointsPerDollar
    }
  )
  const refresh = useRefreshListings()
  const release = useMutation({
    mutationFn: (data: FormData) => {
      if (!startsAt || toMillis(startsAt) <= now) return Promise.reject(new Error("Choose a future start time."))
      const text = (key: string) => String(data.get(key) ?? "").trim()
      return api.merchant.release({
        merchantName: text("merchant"),
        title: text("title"),
        description: text("description"),
        category,
        neighborhood: text("area"),
        address: text("address") || null,
        startsAt,
        capacity: Number(capacity),
        seatsLeft: Number(left),
        listPriceCents: cents
      })
    },
    onSuccess: refresh
  })
  return (
    <section className="panel">
      <h2>Release unsold seats</h2>
      <form
        onChange={() => {
          if (!release.isPending) release.reset()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          release.mutate(new FormData(e.currentTarget))
        }}
      >
        <label>
          Experience title
          <input name="title" required />
        </label>
        <div className="form-grid">
          <label>
            Merchant name
            <input name="merchant" required />
          </label>
          <label>
            Category
            <select
              value={category}
              onChange={(e) => setCategory(categoryOrder.find((c) => c === e.target.value) ?? "other")}
            >
              {categoryOrder.map((c) => (
                <option value={c} key={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Description
          <textarea name="description" required />
        </label>
        <div className="form-grid">
          <label>
            Neighborhood
            <input name="area" required />
          </label>
          <label>
            Address (optional)
            <input name="address" />
          </label>
        </div>
        <label>
          Start time ({zone})
          <input
            type="datetime-local"
            required
            min={toLocalInput(now, zone)}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <div className="form-grid">
          <label>
            Capacity
            <input type="number" required min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          </label>
          <label>
            Seats to release
            <input
              type="number"
              required
              min="1"
              max={capacity}
              value={left}
              onChange={(e) => setLeft(e.target.value)}
            />
          </label>
        </div>
        <label>
          Regular price per seat ($)
          <input
            type="number"
            required
            step=".01"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <div className="preview">
          <span className="eyebrow">Estimated member price</span>
          <h3>
            {points(quote.pointsPrice)} · {dollars(quote.openSeatPriceCents)}
          </h3>
          {quote.discountPct > 0 && <p>{quote.discountPct}% off, based on time to start and remaining seats.</p>}
        </div>
        <button className="primary" disabled={release.isPending || release.isSuccess}>
          {release.isPending ? "Releasing…" : release.isSuccess ? "Seats released" : "Release seats"}
        </button>
      </form>
      <Notice error={release.error} />
      {release.data && (
        <p role="status">
          <Link to={"/listing/" + release.data.id}>View released listing →</Link>
        </p>
      )}
    </section>
  )
}

function MerchantRow({ listing }: { listing: Listing }) {
  const api = useApi()
  const refresh = useRefreshListings()
  const patch = useMutation({
    mutationFn: (input: ListingPatch) => api.merchant.updateListing(listing.id, input),
    onSuccess: refresh
  })
  return (
    <article className="inventory">
      <div className="row">
        <h3>{listing.title}</h3>
        <span className="badge">{listing.status}</span>
      </div>
      <form
        className="buttons"
        onSubmit={(e) => {
          e.preventDefault()
          patch.mutate({ seatsLeft: Number(new FormData(e.currentTarget).get("count")) })
        }}
      >
        <label>
          Seats left
          <input
            key={listing.seatsLeft}
            type="number"
            min="0"
            required
            max={listing.capacity ?? undefined}
            name="count"
            defaultValue={listing.seatsLeft ?? ""}
          />
        </label>
        <button disabled={patch.isPending}>Save</button>
        <button
          type="button"
          disabled={patch.isPending}
          onClick={() => patch.mutate({ status: listing.status === "hidden" ? "open" : "hidden" })}
        >
          {listing.status === "hidden" ? "Reopen" : "Hide"}
        </button>
      </form>
      <Notice error={patch.error} />
    </article>
  )
}
export function Merchant() {
  const api = useApi()
  const list = useMerchantListings()
  const sources = useSources()
  const zone = useTimeZone()
  const scan = useMutation({
    mutationFn: (name: string | undefined) => api.merchant.scan(name),
    onSuccess: () => sources.refetch()
  })
  return (
    <>
      <PageHeading title="Merchant console" kicker="Open Seats for merchants" />
      <div className="split">
        <div className="stack">
          <ReleaseForm />
          <section className="panel">
            <h2>Your inventory</h2>
            <Result query={list}>
              {(rows) =>
                rows.length ? (
                  rows.map((l) => <MerchantRow listing={l} key={l.id} />)
                ) : (
                  <p>No partner releases yet.</p>
                )
              }
            </Result>
          </section>
        </div>
        <div className="stack">
          <section className="panel">
            <h2>Scouted by String</h2>
            <Result query={sources}>
              {(rows) => (
                <>
                  {rows.length ? (
                    <button disabled={scan.isPending} onClick={() => scan.mutate(undefined)}>
                      Scan all sources
                    </button>
                  ) : (
                    <p>No sources configured.</p>
                  )}
                  {rows.map((s) => (
                    <div className="activity" key={s.name}>
                      <h3>{sourceLabel(s.name)}</h3>
                      <p>{s.description}</p>
                      <p className="fine">
                        {s.lastScanAt
                          ? formatDateTime(toMillis(s.lastScanAt), zone) + " · " + (s.lastFound ?? 0) + " found"
                          : "No scans yet"}
                      </p>
                      {s.lastError && <p className="notice">{s.lastError}</p>}
                      <button disabled={scan.isPending} onClick={() => scan.mutate(s.name)}>
                        Scan {sourceLabel(s.name)}
                      </button>
                    </div>
                  ))}
                </>
              )}
            </Result>
            <Notice error={scan.error} />
            {scan.isSuccess && <p role="status">Scan requested. Results appear in activity.</p>}
          </section>
          <ActivityFeed merchant />
        </div>
      </div>
    </>
  )
}
