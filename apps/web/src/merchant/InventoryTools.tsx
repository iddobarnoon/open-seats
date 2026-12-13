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
import { dayDiff, formatDate, formatTime, fromLocalInput, formatDateTime, toLocalInput, toMillis } from "../lib/time.ts"
import { Icon } from "../components/Shell.tsx"
import { ActivityFeed, Notice, Result } from "../shared.tsx"

const primary = "h-11 rounded-full bg-[#000a14] px-5 text-[14px] font-medium text-white hover:bg-[#253341] disabled:opacity-50"
const secondary = "h-9 rounded-full bg-[#f0f0f0] px-4 text-[13px] font-medium hover:bg-[#e6e6e6] disabled:opacity-50"

const field = "mt-1.5 w-full rounded-[12px] bg-[#f8f8f8] p-3"
const GOLD = "#8d6100"
const Eyebrow = ({ children }: { children: React.ReactNode }) => <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-[#6b6b6b]">{children}</p>
const G = ({ children }: { children: React.ReactNode }) => <span style={{ color: GOLD }}>{children}</span>
const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <section className={`rounded-[24px] border border-[#e7e7e7] p-6 ${className}`}>{children}</section>
const H2 = ({ children, sub }: { children: React.ReactNode; sub?: string }) => <div><h2 className="text-[18px] font-medium">{children}</h2>{sub && <p className="mt-1 text-[13px] text-[#6b6b6b]">{sub}</p>}</div>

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
      if (!text("merchant") || !text("title") || !text("description") || !text("area")) {
        return Promise.reject(new Error("Add a title, merchant, description and neighborhood."))
      }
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
    <Card>
      <H2 sub="Enter the regular price to preview the member price.">Release unsold seats</H2>
      <form
        className="mt-5 space-y-4 text-[14px] [&_label]:block [&_label]:min-w-0"
        onChange={() => {
          if (!release.isPending) release.reset()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!release.isPending && !release.isSuccess) release.mutate(new FormData(e.currentTarget))
        }}
      >
        <label>
          Experience title
          <input className={field} name="title" required />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Merchant name
            <input className={field} name="merchant" required />
          </label>
          <label>
            Category
            <select className={field}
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
          <textarea className={field} name="description" required />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Neighborhood
            <input className={field} name="area" required />
          </label>
          <label>
            Address (optional)
            <input className={field} name="address" />
          </label>
        </div>
        <label>
          Start time ({zone})
          <input className={field}
            type="datetime-local"
            required
            min={toLocalInput(now, zone)}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Capacity
            <input className={field} type="number" required min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
          </label>
          <label>
            Seats to release
            <input className={field}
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
          <input className={field}
            type="number"
            required
            step=".01"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <div className="rounded-[20px] bg-[#f0f7fe] p-5">
          <Eyebrow>Estimated member price</Eyebrow>
          <h3 className="mt-2 text-[22px] font-medium">
            {points(quote.pointsPrice)} · {dollars(quote.openSeatPriceCents)}
          </h3>
          {quote.discountPct > 0 && <p>{quote.discountPct}% off, based on time to start and remaining seats.</p>}
        </div>
        <button className={primary + " w-full"} disabled={release.isPending || release.isSuccess}>
          {release.isPending ? "Releasing…" : release.isSuccess ? "Seats released" : "Release seats"}
        </button>
      </form>
      <Notice error={release.error} />
      {release.data && (
        <p role="status" className="mt-4 text-center text-[14px] underline underline-offset-4">
          <Link to={"/listing/" + release.data.id}>View released listing →</Link>
        </p>
      )}
    </Card>
  )
}

function MerchantRow({ listing, zone, inactive = false }: { listing: Listing; zone: string; inactive?: boolean }) {
  const api = useApi()
  const refresh = useRefreshListings()
  const patch = useMutation({
    mutationFn: (input: ListingPatch) => api.merchant.updateListing(listing.id, input),
    onSuccess: refresh
  })
  const start = toMillis(listing.startsAt)
  const hidden = listing.status === "hidden"
  return (
    <article className="border-t border-[#f0f0f0] py-4 first:border-t-0">
      <div className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3">
        <div className="text-[14px] font-medium">
          {formatTime(start, zone)}
          <p className="text-[12px] font-normal text-[#6b6b6b]">{formatDate(start, zone)}</p>
        </div>
        <div className="min-w-0">
          <Link className="block truncate text-[15px] font-medium hover:underline" to={"/listing/" + listing.id}>
            {listing.title}
          </Link>
          <p className="truncate text-[12.5px] text-[#6b6b6b]">{listing.merchantName} · {listing.neighborhood}</p>
          <p className="text-[12.5px] text-[#6b6b6b]">
            {dollars(listing.listPriceCents)} direct · <G>{dollars(listing.openSeatPriceCents)} on Open Seats</G>
          </p>
        </div>
        <div className="text-right text-[12px] text-[#6b6b6b]">
          {!inactive && (
            <button
              role="switch"
              aria-checked={!hidden}
              aria-label={(hidden ? "Reopen " : "Hide ") + listing.title}
              title={hidden ? "Reopen" : "Hide"}
              disabled={patch.isPending}
              onClick={() => patch.mutate({ status: hidden ? "open" : "hidden" })}
              className={`relative h-6 w-10 rounded-full transition-colors disabled:opacity-50 ${hidden ? "bg-[#d9d9d9]" : "bg-[#000a14]"}`}
            >
              <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${hidden ? "left-0.5" : "left-[18px]"}`} />
            </button>
          )}
          <p className="capitalize">{inactive ? "Past" : listing.status.replaceAll("_", " ")}</p>
        </div>
      </div>
      {!inactive && (
        <form
          className="mt-3 flex flex-wrap items-center gap-3 text-[13px]"
          onSubmit={(e) => {
            e.preventDefault()
            patch.mutate({ seatsLeft: Number(new FormData(e.currentTarget).get("count")) })
          }}
        >
          {listing.capacity != null && listing.capacity > 0 && listing.seatsLeft != null && (
            <div className="min-w-24 flex-1">
              <div className="h-2 overflow-hidden rounded-full bg-[#f0f0f0]">
                <div className="h-full bg-[#8d6100]/55" style={{ width: `${(listing.seatsLeft / listing.capacity) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-[12px] text-[#6b6b6b]">{listing.seatsLeft}/{listing.capacity} remaining</p>
            </div>
          )}
          <label>
            Seats left
            <input
              key={listing.seatsLeft}
              className="ml-2 w-16 rounded-full bg-[#f0f0f0] px-3 py-2"
              type="number"
              min="0"
              required
              max={listing.capacity ?? undefined}
              name="count"
              defaultValue={listing.seatsLeft ?? ""}
            />
          </label>
          <button className={secondary} disabled={patch.isPending}>Save</button>
        </form>
      )}
      <Notice error={patch.error} />
    </article>
  )
}

function Inventory({ rows }: { rows: ReadonlyArray<Listing> }) {
  const zone = useTimeZone()
  const now = useNow()
  const future = rows.filter((l) => toMillis(l.startsAt) > now && l.status !== "expired")
  const past = rows.filter((l) => toMillis(l.startsAt) <= now || l.status === "expired")
  const open = future.filter((l) => l.status === "open")
  const seats = open.reduce((total, l) => total + (l.seatsLeft ?? 0), 0)
  const today = open.filter((l) => dayDiff(toMillis(l.startsAt), now, zone) === 0)
  return (
    <>
      <section className="mt-8 rounded-[24px] bg-[#000a14] p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-[560px]">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/60">Your next release</p>
            <p className="mt-2 text-[22px] font-medium leading-snug">
              Turn empty spots into <span className="underline decoration-[#99d5ff] decoration-2 underline-offset-4">last-minute seats</span>.
            </p>
            <p className="mt-3 text-[13px] text-white/70">Choose how many seats to offer. We adjust the member price as the start time approaches.</p>
            <Link to="#release" className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#99d5ff] px-5 text-[14px] font-medium text-[#000a14]">
              <Icon name="plus" size={16} /> Release seats
            </Link>
          </div>
          <div className="w-full rounded-[18px] bg-white/10 p-4 @3xl:w-[240px]">
            <p className="text-[12px] text-white/70">Available today</p>
            <p className="mt-1 text-[28px] font-medium">{today.reduce((sum, l) => sum + (l.seatsLeft ?? 0), 0)} seats</p>
            <p className="text-[13px] text-white/70">across {today.length} {today.length === 1 ? "experience" : "experiences"}</p>
          </div>
        </div>
      </section>
      <div className="mt-6 grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        {[
          [future.length, "Upcoming releases"], [seats, "Open seats"],
          [future.filter((l) => l.status === "sold_out").length, "Sold out"],
          [future.filter((l) => l.status === "hidden").length, "Hidden"]
        ].map(([value, label]) => (
          <div key={label} className="rounded-[20px] bg-[#f8f8f8] p-5">
            <p className="text-[28px] font-medium tracking-[-0.02em]">{value}</p>
            <p className="mt-1 text-[13px] text-[#6b6b6b]">{label}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-1 items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <H2 sub="Toggle a release to hide it or make it visible again.">Your inventory</H2>
          <div className="mt-4">
            {future.length === 0 && <p className="text-[14px] text-[#6b6b6b]">No upcoming releases.</p>}
            {future.map((l) => <MerchantRow listing={l} zone={zone} key={l.id} />)}
            {past.length > 0 && (
              <details className="mt-4 border-t border-[#f0f0f0] pt-4">
                <summary className="cursor-pointer text-[14px] text-[#6b6b6b]">Past releases ({past.length})</summary>
                {past.map((l) => <MerchantRow listing={l} zone={zone} inactive key={l.id} />)}
              </details>
            )}
          </div>
        </Card>
        <ActivityFeed merchant />
      </div>
    </>
  )
}

function Sources() {
  const api = useApi()
  const sources = useSources()
  const zone = useTimeZone()
  const scan = useMutation({
    mutationFn: (name: string | undefined) => api.merchant.scan(name),
    onSuccess: () => sources.refetch()
  })
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <H2>Scouted by String</H2>
          <button className={secondary} onClick={() => void sources.refetch()} disabled={sources.isFetching}>Refresh results</button>
        </div>
        <Result query={sources}>
          {(rows) => (
            <div className="mt-5 text-[14px]">
              {rows.map((s) => (
                <section key={s.name} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f0f0] py-5">
                  <div className="min-w-48 flex-1">
                    <h3 className="text-[15px] font-medium">{sourceLabel(s.name)}</h3>
                    <p className="mt-1 text-[13px] text-[#6b6b6b]">{s.description}</p>
                    <p className="mt-1 text-[12px] text-[#6b6b6b]">
                      {s.lastScanAt ? formatDateTime(toMillis(s.lastScanAt), zone) + " · " + (s.lastFound ?? 0) + " found" : "No scans yet"}
                    </p>
                    {s.lastError && <p className="mt-2 text-[13px] text-red-700">{s.lastError}</p>}
                  </div>
                  <button className={secondary} disabled={scan.isPending} onClick={() => scan.mutate(s.name)}>
                    Scan {sourceLabel(s.name)}
                  </button>
                </section>
              ))}
              {rows.length ? (
                <button className={primary} disabled={scan.isPending} onClick={() => scan.mutate(undefined)}>Scan all sources</button>
              ) : <p>No sources configured.</p>}
            </div>
          )}
        </Result>
        <Notice error={scan.error} />
        {scan.isSuccess && <p role="status" className="mt-3 text-[13px]">Scan requested. Refresh results to check its progress.</p>}
      </Card>
      <ActivityFeed merchant />
    </div>
  )
}

export function InventoryTools({source}: {source: "release" | "sources" | "inventory"}) {
  const list = useMerchantListings()
  if (source === "sources") return <Sources />
  if (source === "release") return <div className="mt-8 grid grid-cols-1 items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_340px]"><ReleaseForm /><ActivityFeed merchant /></div>
  return <Result query={list}>{rows => <Inventory rows={rows} />}</Result>
}
