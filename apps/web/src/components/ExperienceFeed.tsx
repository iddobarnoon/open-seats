import { categoryGroups } from "@open-seats/domain/Alternatives"
import { Link } from "react-router"
import { useCallback, useRef, useState } from "react"
import { useMe, useTimeZone } from "../api/queries.ts"
import type { Listing } from "../api/types.ts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useApi } from "../api/context.tsx"
import { keys } from "../api/queries.ts"
import type { Member, MeView } from "../api/types.ts"
import { Notice } from "../shared.tsx"
import { useNow } from "../lib/clock.ts"
import { coordsFor, coverImage, matchesInterests, matchesSearch, fitsSchedule, milesFrom, type Coordinates } from "../lib/discovery.ts"
import { formatWhen, toMillis, dayLabel } from "../lib/time.ts"
import { points, dollars, seatsLeft } from "../lib/format.ts"
import { ratingFor } from "../lib/demo.ts"
import type { Place } from "./LocationPicker.tsx"
import { PledgeCard } from "./PledgeCard.tsx"
import { BookingModal } from "./BookingModal.tsx"
import { MapSplit, milesLabel, milesTo } from "./ExploreMap.tsx"
import { ActivityChips, matchesFilters, NO_FILTERS, SortMenu, type FilterState, type SortKey } from "./Filters.tsx"
import { RoundBtn } from "./Shell.tsx"
import { AskBell, FadeRail } from "./Ask.tsx"

export const CATS: { key: string; label: string; glyph: string; match: (l: Listing, now: number, zone: string) => boolean }[] = [
  { key: "eat", label: "Food", glyph: "🥗", match: (l) => categoryGroups.eat.has(l.category) },
  { key: "move", label: "Fitness", glyph: "🏋️", match: (l) => categoryGroups.move.has(l.category) },
  { key: "make", label: "Create", glyph: "🎨", match: (l) => categoryGroups.make.has(l.category) },
  { key: "unwind", label: "Wellness", glyph: "🪷", match: (l) => categoryGroups.unwind.has(l.category) },
  { key: "shows", label: "Shows", glyph: "🎸", match: (l) => categoryGroups.shows.has(l.category) },
];

const ROCKET = <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></svg>

function Card({ l, fav, onSave, onBook, miles, tag, tone }: { miles:number; tag:string; tone:string; l: Listing; fav: boolean; onSave: () => void; onBook: () => void }) {
  const zone = useTimeZone()
  const now = useNow()
  const image = coverImage(l)
  const rating = ratingFor(l)
  const tagCls = tone === "gold" ? "bg-[#99d5ff] text-[#000a14]" : tone === "sky" ? "bg-[#f0f7fe] text-[#2f6aa3]" : "bg-white text-[#000a14]"
  return (
    <article className="flex w-[min(330px,82vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06),0_0_0_1px_#eceff1]">
      <div className="relative m-1.5 h-[176px] overflow-hidden rounded-[16px]">
        <button onClick={onBook} aria-label={`Book ${l.title}`} className="block size-full bg-[#f0f0f0]">{image && <img src={image} alt="" loading="lazy" className="size-full object-cover" />}</button>
      {tag && <span className={`pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium ${tagCls}`}>{tag === "Top pick" && ROCKET}{tag}</span>}
      {l.seatsLeft !== null && <span className={`pointer-events-none absolute right-3.5 top-3.5 text-[13px] font-normal ${image ? "text-white" : "text-[#6b6b6b]"}`}>{seatsLeft(l.seatsLeft)}</span>}
      </div>
      <div className="flex flex-1 flex-col px-4 pb-2 pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><p className="truncate text-[16px] font-medium">{l.merchantName}</p><p className="truncate text-[14px] text-[#000a14]">{l.title}</p></div>
          <div className="-mr-1 flex shrink-0 items-center gap-1">
            <button onClick={onSave} aria-label={fav ? "Unsave" : "Save"} aria-pressed={fav} className={`grid size-8 place-items-center rounded-full transition-[color,transform] hover:bg-[#f5f5f5] active:scale-90 ${fav ? "text-[#e0483e]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={fav ? "animate-[pop_.3s_ease-out]" : ""}><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
            </button>
            <AskBell ctx={{ kind: "listing", id: l.id, title: l.title, place: `${l.merchantName} · ${l.neighborhood}`, ...(image ? {img:image} : {bg:"#efe6da",glyph:"🎟️"}), prompts: ["Hold 2 seats for me", "Is it good for a first-timer?", "Find something similar but cheaper", "What else is near there after?"] }} />
          </div>
        </div>
        <p className="mt-1 text-[13.5px] text-[#6b6b6b]">{rating && <span className="mr-1.5 inline-flex items-center gap-1 font-medium text-[#000a14]"><svg viewBox="0 0 20 20" width="12" height="12" fill="currentColor" aria-hidden><path d="m10 1.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8L10 1.5Z" /></svg>{rating.score.toFixed(1)} <span className="font-normal text-[#6b6b6b]">({rating.count})</span></span>}{rating && <span className="mr-1.5 text-[#d0d3d6]">|</span>}{formatWhen(toMillis(l.startsAt),now,zone)} <span className="mx-1.5 text-[#d0d3d6]">|</span> {milesLabel(miles, true) ?? l.neighborhood}</p>
      </div>
      <div className="mx-4 border-t border-dashed border-[#e1e4e6]" />
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="flex flex-col">
          {/* Points lead (Bilt members pay with points); the cash price and its discount come second. */}
          <span className="text-[17px] font-semibold">{l.pointsPrice ? points(l.pointsPrice) : l.openSeatPriceCents ? dollars(l.openSeatPriceCents) : "Free"}</span>
          <span className="flex items-baseline gap-1.5 text-[12px] text-[#6b6b6b]">{l.pointsPrice ? <>or {l.openSeatPriceCents ? dollars(l.openSeatPriceCents) : "free"}{l.discountPct > 0 && <span className="text-[#8f9294] line-through">{dollars(l.listPriceCents)}</span>}</> : "Free entry"}</span>
        </span>
        <button onClick={onBook} className="grid h-8 shrink-0 place-items-center rounded-full border border-[#000a14] px-5 text-[13px] font-medium text-[#000a14] transition-colors hover:bg-[#f5f5f5]">Book</button>
      </div>
    </article>
  );
}

function TabIcon({ k, glyph }: { k: string; glyph: string }) {
  const [missing, setMissing] = useState(false)
  return missing || !__CATEGORY_ICONS__.includes(`${k}.png`)
    ? <span aria-hidden className="grid size-9 place-items-center text-[30px] leading-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:scale-110">{glyph}</span>
    : <img src={`/img/icons/${k}.png`} alt="" onError={() => setMissing(true)} className="size-10 object-contain transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:scale-110" />
}

export function CategoryTabs({ value, onChange }: { value: string | null; onChange: (key: string | null) => void }) {
  return (
    <nav aria-label="Categories" className="flex items-end justify-center gap-7 md:gap-9">
      {CATS.map(c => {
        const on = value === c.key
        return (
          <button key={c.key} aria-pressed={on} onClick={() => onChange(on ? null : c.key)} className="group relative flex flex-col items-center gap-1.5 pb-3 outline-none">
            <TabIcon k={c.key} glyph={c.glyph} />
            <span className={`whitespace-nowrap text-[14px] font-medium transition-colors ${on ? "text-[#000a14]" : "text-[#6b6b6b] group-hover:text-[#000a14]"}`}>{c.label}</span>
            <span className={`absolute inset-x-0 bottom-0 h-[2.5px] rounded-full transition-colors ${on ? "bg-[#000a14]" : "bg-transparent group-hover:bg-[#dddfe1]"}`} />
          </button>
        )
      })}
    </nav>
  )
}

/* The way from the curated rows into the list-and-map view: a card shaped like the others, with a
   drawn map for its picture (Airbnb puts a "Search with map" tile in the row the same way). */
function MapCard({ count, near, onOpen }: { count: number; near: string; onOpen: () => void }) {
  const chips: [number, number, string, string][] = [[70, 58, "$42", "#183f78"], [196, 44, "Free", "#7f4f27"], [182, 108, "$18", "#6c4166"], [58, 136, "$35", "#7e3045"], [236, 140, "$23", "#5f6826"]]
  return (
    <article className="flex w-[min(330px,82vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06),0_0_0_1px_#eceff1]">
      <button onClick={onOpen} aria-label={`Search with map: all ${count} experiences near ${near}`} className="group relative m-1.5 block h-[176px] overflow-hidden rounded-[16px] bg-[#eef0f2]">
        <svg viewBox="0 0 318 176" preserveAspectRatio="xMidYMid slice" className="size-full transition-transform duration-300 group-hover:scale-[1.04]" aria-hidden>
          <rect width="318" height="176" fill="#eef0f2" />
          <path d="M262 0c-8 40 6 70-4 104s4 56 2 72h58V0Z" fill="#cfe3f5" />
          <rect x="96" y="96" width="44" height="34" rx="4" fill="#dcebd9" />
          <g stroke="#fff" strokeWidth="7" strokeLinecap="round">
            <path d="M-10 30 330 70M-10 92 330 132M-10 154 330 194" />
            <path d="M40 -10 10 190M120 -10 90 190M200 -10 170 190" />
          </g>
          <g stroke="#fff" strokeWidth="3"><path d="M-10 61 330 101M-10 123 330 163M80 -10 50 190M160 -10 130 190M240 -10 210 190" /></g>
          <path d="M-10 6 330 48" stroke="#c9d6e6" strokeWidth="9" strokeLinecap="round" />
          <g>
            <path d="M159 70c-9 0-15 6-15 14 0 10 15 22 15 22s15-12 15-22c0-8-6-14-15-14Z" fill="#2f6aa3" stroke="#fff" strokeWidth="2" />
            <circle cx="159" cy="84" r="4.5" fill="#fff" />
          </g>
          {chips.map(([x, y, t, c]) => (
            <g key={t + x} transform={`translate(${x} ${y})`}>
              <rect x="-2" y="-1" width={t.length * 7 + 26} height="22" rx="11" fill="#fff" stroke="#e3e5e8" />
              <circle cx="9" cy="10" r="6" fill={c} />
              <text x="19" y="14.5" fontSize="11" fontWeight="600" fill="#000a14">{t}</text>
            </g>
          ))}
        </svg>
      </button>
      <div className="flex flex-1 flex-col px-4 pb-4 pt-2.5">
        <h3 className="text-[17px] font-medium leading-6">Search with map</h3>
        <p className="mt-0.5 text-[14px] text-[#6b6b6b]">All {count} experiences near {near}, by distance</p>
        <div className="mt-auto flex justify-end border-t border-dashed border-[#e3e5e8] pt-3">
          <button onClick={onOpen} className="flex h-9 items-center gap-2 rounded-full border border-[#000a14] px-4 text-[14px] font-medium text-[#000a14] transition-colors hover:bg-[#f5f5f5]">
            <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden><path d="m2.5 5 5-2 5 2 5-2v12l-5 2-5-2-5 2V5ZM7.5 3v12M12.5 5v12" /></svg>
            Show map
          </button>
        </div>
      </div>
    </article>
  )
}

function Row({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="mt-9">
      <div className="flex items-end justify-between">
        <div><h2 className="text-[21px] font-medium leading-[28px]">{title}</h2>{sub && <p className="mt-0.5 text-[14px] text-[#6b6b6b]">{sub}</p>}</div>
        <div className="flex gap-2">
          <AskBell size={40} ctx={{ kind: "row", title, place: sub ?? "From your feed", glyph: "✨", bg: "#f0f7fe", prompts: ["Only show me what starts after 7 PM", "Narrow this to under $40", "Which of these would you pick for me?"] }} />
          <RoundBtn icon="left" label="Scroll left" size={40} onClick={() => ref.current?.scrollBy({ left: -360, behavior: "smooth" })} /><RoundBtn icon="right" label="Scroll right" size={40} onClick={() => ref.current?.scrollBy({ left: 360, behavior: "smooth" })} />
        </div>
      </div>
      <FadeRail railRef={ref} className="-mx-1 mt-3 flex snap-x gap-4 px-1 pb-2 pt-1">{children}</FadeRail>
    </section>
  );
}

export function ExperienceFeed({ listings, near, place, radius, query = "", onClearQuery, onLocate, filters = NO_FILTERS, onFilters, cat = null, mapOn = true, onMapOn, results = false, onResults }: { radius: number; place: Place; listings: readonly Listing[]; near: string; query?: string; onClearQuery?: () => void; onLocate?: (at: Coordinates) => void; filters?: FilterState; onFilters?: (f: FilterState) => void; cat?: string | null; mapOn?: boolean; onMapOn?: (on: boolean) => void; results?: boolean; onResults?: () => void }) {
  const setMapOn = (on: boolean) => onMapOn?.(on)
  const [sort, setSort] = useState<SortKey>("closest")
  const setFilters = (f: FilterState) => onFilters?.(f)
  const [booking, setBooking] = useState<Listing | null>(null)
  const closeBooking = useCallback(() => setBooking(null), [])
  const {data} = useMe()
  const member = data?.member
  const now = useNow()
  const zone = useTimeZone()
  const client = useQueryClient()
  const api = useApi()
  const save = useMutation({
    mutationFn: (saved: Member["saved"]) => api.me.update({saved}),
    onSuccess: async updated => {
      await client.cancelQueries({queryKey:keys.me})
      client.setQueryData<MeView>(keys.me, old => old && {...old, member:updated})
    }
  })
  const saved = member?.saved ?? {listings:[], pledges:[]}
  const toggle = (id: Listing["id"]) => {
    if (save.isPending) return
    const listings = saved.listings.includes(id) ? saved.listings.filter(x => x !== id) : [...saved.listings, id]
    save.mutate({...saved, listings})
  }
  const pledge = (key:string) => {
    if (save.isPending) return
    const pledges = saved.pledges.includes(key) ? saved.pledges.filter(x => x !== key) : [...saved.pledges,key]
    save.mutate({...saved, pledges})
  }
  const active = CATS.find(c => c.key === cat)
  const origin = place.coords ?? coordsFor(place.short)
  const distance = (l: Listing) => milesFrom(place.coords ?? place.short,l.neighborhood)
  const q = query.trim().toLowerCase()
  const pool = listings.filter(l => toMillis(l.startsAt) > now && distance(l) <= radius && (!active || active.match(l,now,zone)) && matchesFilters(l, filters, now, zone) && matchesSearch(l, q))
  const score = (l: Listing) => {
    const prefs = member?.preferences
    if (prefs?.less && matchesInterests(l, prefs.less)) return -1
    return Number(l.source === "partner") + (prefs && member && matchesInterests(l,member.interests) && fitsSchedule(l,prefs,zone) ? 2 : 0)
  }
  const top = [...pool].sort((a,b) => score(b) - score(a) || milesTo(a, origin) - milesTo(b, origin))
  // Sorting the flat list (map view and search results). Every comparator ends in a stable tie-break,
  // and listings that can't be placed or rated go last instead of being dropped.
  const located = pool.some(l => Number.isFinite(milesTo(l, origin)))
  const rated = pool.some(l => ratingFor(l) !== null)
  const sortOff: Partial<Record<SortKey, string>> = {
    ...(located ? {} : { closest: "Set a location to sort by distance" }),
    ...(rated ? {} : { rating: "No ratings for these yet" })
  }
  const by: SortKey = sortOff[sort] !== undefined ? "match" : sort
  const near_ = (a: Listing, b: Listing) => {
    const x = milesTo(a, origin), y = milesTo(b, origin)
    return x === y ? 0 : !Number.isFinite(x) ? 1 : !Number.isFinite(y) ? -1 : x - y
  }
  const starts = (a: Listing, b: Listing) => toMillis(a.startsAt) - toMillis(b.startsAt)
  const stars = (l: Listing) => ratingFor(l)
  const compare: Record<SortKey, (a: Listing, b: Listing) => number> = {
    match: (a, b) => score(b) - score(a) || near_(a, b) || starts(a, b),
    closest: (a, b) => near_(a, b) || starts(a, b),
    soonest: (a, b) => starts(a, b) || near_(a, b),
    price: (a, b) => a.openSeatPriceCents - b.openSeatPriceCents || near_(a, b) || starts(a, b),
    rating: (a, b) => {
      const x = stars(a), y = stars(b)
      if (!x || !y) return x ? -1 : y ? 1 : near_(a, b)
      return y.score - x.score || y.count - x.count || near_(a, b)
    }
  }
  const ranked = [...pool].sort((a, b) => compare[by](a, b) || a.id.localeCompare(b.id))
  const soon = pool.filter(l => toMillis(l.startsAt) - now < 12 * 3600000)
  const later = pool.filter(l => !soon.includes(l))
  const cash = data?.profile?.biltCashCents ?? 0
  const covered = pool.filter(l => l.openSeatPriceCents > 0 && l.openSeatPriceCents <= cash)
  const cards = (rows: Listing[], tone = "white") => rows.map((l,i) => {
    const tag = tone === "gold" ? "Starting soon" :
      tone === "sky" ? "Fully covered" : i === 0 && tone === "white" ? "Top pick" : l.source === "partner" ? "Bilt partner" : ""
    return <Card key={l.id} l={l} miles={milesTo(l, origin)} tag={tag} tone={tone} fav={saved.listings.includes(l.id)} onSave={() => toggle(l.id)} onBook={() => setBooking(l)} />
  })
  return (
    <div id="explore">
      <Notice error={save.error} />
      {booking && <BookingModal key={booking.id} listing={booking} onClose={closeBooking} />}
      <ActivityChips group={cat} value={filters} onChange={setFilters} />
      {results ? (
        <div className="mt-10 flex items-center justify-between gap-3">
          <p className="text-[14px] text-[#6b6b6b]">
            <span className="font-medium text-[#000a14]">{pool.length} {pool.length === 1 ? "experience" : "experiences"}</span>{q ? <> for “{query.trim()}”</> : null} near {near}
            {(filters.activities.length > 0 || filters.times.length > 0 || filters.day !== null) && <> · <button onClick={() => setFilters(NO_FILTERS)} className="font-medium text-[#000a14] underline underline-offset-4">Clear filters</button></>}
          </p>
          <div className="flex items-center gap-4">
            {pool.length > 1 && <SortMenu value={by} onChange={setSort} disabled={sortOff} />}
            <label className="flex cursor-pointer select-none items-center gap-2.5 text-[14px] font-medium">
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden><path d="m2.5 5 5-2 5 2 5-2v12l-5 2-5-2-5 2V5ZM7.5 3v12M12.5 5v12" /></svg>
              Map
              <input type="checkbox" role="switch" className="peer sr-only" checked={mapOn} onChange={e => setMapOn(e.target.checked)} />
              <span className="relative h-6 w-10 rounded-full bg-[#d5d8db] transition-colors peer-checked:bg-[#2f6aa3] peer-focus-visible:ring-2 peer-focus-visible:ring-[#99d5ff] after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4" />
            </label>
          </div>
        </div>
      ) : null}

      {pool.length === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <p className="text-[17px] font-medium">Nothing matches right now</p>
          <p className="mt-1 max-w-[340px] text-[14px] text-[#6b6b6b]">{q ? `Nothing matches “${query.trim()}”. Check the spelling, or try an activity like pottery or pilates.` : "Try another day, a wider area, or fewer filters. New seats open up all the time."}</p>
          {(filters.activities.length > 0 || filters.times.length > 0 || filters.day !== null || q) && (
            <button onClick={() => { setFilters(NO_FILTERS); onClearQuery?.() }} className="mt-5 h-10 rounded-full border border-[#000a14] px-5 text-[14px] font-medium text-[#000a14] hover:bg-[#f5f5f5]">{!q ? "Clear filters" : filters.activities.length === 0 && filters.times.length === 0 && filters.day === null ? "Clear search" : "Clear search and filters"}</button>
          )}
        </div>
      ) : results && mapOn ? (
        <MapSplit listings={ranked} origin={origin} me={place.coords ?? null} home={place.id === "home" ? origin : null} onLocate={at => onLocate?.(at)} onBook={setBooking} />
      ) : results ? (
        <section className="mt-5">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-4 [&>article]:w-full">{cards(ranked, "plain")}</div>
        </section>
      ) : <>
      {top.length > 0 && <Row title="Top picks near you" sub="Bilt partners first">{onResults && <MapCard count={pool.length} near={near} onOpen={onResults} />}{cards(top)}</Row>}
      {soon.length > 0 && <Row title="Save before it's too late" sub="Starting in the next few hours">{cards(soon,"gold")}</Row>}
      {covered.length > 0 && <Row title="Covered by your Bilt Cash" sub={`${dollars(cash)} available`}>{cards(covered, "sky")}</Row>}
      {!cat && (
        <Row title="Opens if neighbors want it" sub="Partners add these once enough people commit">
          <div className="w-[300px] shrink-0"><PledgeCard joined={saved.pledges} onToggle={pledge} studio="Kiln & Co." cls="Thursday 7 PM wheel throwing" when="Greenpoint · weekly" have={5} need={8} tone="linear-gradient(135deg,#d9c3a5,#8a6a48)" /></div>
          <div className="w-[300px] shrink-0"><PledgeCard joined={saved.pledges} onToggle={pledge} studio="Loop Studio" cls="Sunday morning tufting" when="Bushwick · twice a month" have={3} need={6} tone="linear-gradient(135deg,#e7c6d7,#a46a8a)" /></div>
          <div className="w-[300px] shrink-0"><PledgeCard joined={saved.pledges} onToggle={pledge} studio="Casa Ritmo" cls="Bachata for two, Fridays" when="Harlem · weekly" have={9} need={10} tone="linear-gradient(135deg,#f0a58e,#b5482c)" /></div>
        </Row>
      )}
      {later.length > 0 && <Row title="Coming up this week">{cards(later,"later")}</Row>}
      {pool.length === 0 && <p className="mt-10 text-[15px] text-ink-2">Nothing here yet. <Link className="underline underline-offset-4" to="/concierge">Ask your concierge to watch for it.</Link></p>}
      </>}
    </div>
  )
}
