import maplibregl from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import { useEffect, useRef, useState } from "react"
import { useTimeZone } from "../api/queries.ts"
import type { Listing } from "../api/types.ts"
import { useNow } from "../lib/clock.ts"
import { ratingFor } from "../lib/demo.ts"
import { coordsFor, coverImage, type Coordinates } from "../lib/discovery.ts"
import { AskBell } from "./Ask.tsx"
import { dollars, points } from "../lib/format.ts"
import { shortDuration, formatTime, dayLabel, toMillis } from "../lib/time.ts"

const FALLBACK: Coordinates = [40.7359, -73.9911]
const STYLE = "https://tiles.openfreemap.org/styles/liberty"
const paint = (m: maplibregl.Map) => {
  const set = (id: string, prop: string, value: string) => { if (m.getLayer(id)) m.setPaintProperty(id, prop, value) }
  const hide = (id: string) => { if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", "none") }
  set("background", "background-color", "#f3f4f6")
  for (const id of ["natural_earth", "landuse_residential", "park_outline", "building-3d", "road_area_pattern"]) hide(id)
  for (const id of ["park", "landcover_grass", "landcover_wood", "landuse_pitch", "landuse_cemetery", "landuse_track"]) set(id, "fill-color", "#cdebc4")
  set("landuse_hospital", "fill-color", "#fbe4e2")
  set("landuse_school", "fill-color", "#f4ecdc")
  set("water", "fill-color", "#9fcff4")
  for (const id of ["waterway_river", "waterway_other", "waterway_tunnel"]) set(id, "line-color", "#9fcff4")
  set("building", "fill-color", "#e7e8eb")
  set("building", "fill-outline-color", "#e7e8eb")
  if (m.getLayer("building")) m.setLayerZoomRange("building", 13, 24)
  for (const layer of m.getStyle().layers) {
    if (layer.type !== "line" || !/^(road|bridge|tunnel)_/.test(layer.id)) continue
    if (/rail|hatching/.test(layer.id)) set(layer.id, "line-color", "#c9ccd1")
    else if (/casing/.test(layer.id)) set(layer.id, "line-color", "#d8dbe0")
    else if (/motorway|trunk_primary/.test(layer.id)) set(layer.id, "line-color", "#c3d1e2")
    else if (!/path_pedestrian/.test(layer.id)) set(layer.id, "line-color", "#ffffff")
  }
}
const lngLat = (c: Coordinates): [number, number] => [c[1], c[0]]

const spread = (id: string): [number, number] => {
  let h = 2166136261
  for (const char of id) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  const a = ((h >>> 0) % 360) * Math.PI / 180
  const r = 0.0018 + ((h >>> 9) % 100) / 100 * 0.0034
  return [Math.sin(a) * r, Math.cos(a) * r * 1.3]
}

const placeKey = (l: Listing): string => `${l.merchantName}|${l.neighborhood}`
export const pinFor = (l: Listing): Coordinates | null => {
  const c = coordsFor(l.neighborhood)
  if (!c) return null
  // A studio has one place: every session there shares its spot (the markers fan out on the map).
  const [dy, dx] = spread(placeKey(l))
  return [c[0] + dy, c[1] + dx]
}

type Kind = { light: string; dark: string; icon: string }
const KINDS: Record<string, Kind> = {
  eat: { light: "#b07a4a", dark: "#7f4f27", icon: '<path d="M6.5 3v5.5a2 2 0 0 0 2 2V17M6.5 3v4M10.5 3v4M10.5 3v5.5a2 2 0 0 1-2 2M14 17V3c-1.6.9-2.4 3.3-2.4 6.2 0 1.9.8 2.8 2.4 2.8" />' },
  fitness: { light: "#8a9340", dark: "#5f6826", icon: '<path d="M3 10h14M5.5 6.5v7M3.2 8.2v3.6M14.5 6.5v7M16.8 8.2v3.6" />' },
  make: { light: "#2f62a8", dark: "#183f78", icon: '<path d="M10 3c-4 0-7 2.8-7 6.6 0 3.4 2.6 6.4 6 6.4 1 0 1.5-.6 1.5-1.4 0-.5-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.4 1.5-1.4H13c2.2 0 4-1.6 4-3.8C17 5.4 13.9 3 10 3Z" /><circle cx="6.6" cy="9" r=".6" fill="#fff" /><circle cx="9" cy="6.2" r=".6" fill="#fff" /><circle cx="12.6" cy="6.6" r=".6" fill="#fff" />'  },
  wellness: { light: "#9a6a93", dark: "#6c4166", icon: '<path d="M10 16.5c-3.8-1.4-6-4.2-6-7.8 2.3 0 4.4.9 6 2.8 1.6-1.9 3.7-2.8 6-2.8 0 3.6-2.2 6.4-6 7.8ZM10 11.2c-.9-2.4-.9-5 0-7.7.9 2.7.9 5.3 0 7.7Z" />' },
  shows: { light: "#b0546a", dark: "#7e3045", icon: '<path d="M8 14.5V4.5l8-1.8v10" /><circle cx="5.8" cy="14.5" r="2.2" /><circle cx="13.8" cy="12.7" r="2.2" />' },
  home: { light: "#6a93c4", dark: "#3e6699", icon: '<path d="M3.5 9.5 10 4l6.5 5.5M5.5 8v8h9V8" />' }
}
const PIN = "M17 43c-1.5-4.5-4.8-8.6-8.3-12.4C5.4 27 2 23.4 2 17.2 2 8.8 8.7 2 17 2s15 6.8 15 15.2c0 6.2-3.4 9.8-6.7 13.4-3.5 3.8-6.8 7.9-8.3 12.4Z"
const pinSvg = (key: string, k: Kind) => `<svg viewBox="0 0 34 44" width="34" height="44" aria-hidden="true"><defs><linearGradient id="os-pin-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k.light}"/><stop offset="1" stop-color="${k.dark}"/></linearGradient></defs><path d="${PIN}" fill="url(#os-pin-${key})"/><g transform="translate(9.8 9.6) scale(0.72)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${k.icon}</g></svg>`
const kindOf = (l: Listing): string =>
  ["pottery", "tufting", "art", "craft"].includes(l.category) ? "make"
    : ["fitness", "dance"].includes(l.category) ? "fitness"
    : l.category === "wellness" ? "wellness"
    : ["cooking", "social"].includes(l.category) ? "eat" : "shows"
/** Straight-line miles from origin to the listing's pin. */
export const milesTo = (l: Listing, origin: Coordinates | null): number => {
  const at = pinFor(l)
  if (!at || !origin) return Infinity
  return Math.hypot((at[0] - origin[0]) * 69, (at[1] - origin[1]) * 52.3)
}
export const milesLabel = (m: number, short = false): string | null =>
  !Number.isFinite(m) ? null : m < 0.1 ? (short ? "<0.1 mi" : "Under 0.1 mi") : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi${short ? "" : " away"}`

/**
 * The starting view: you plus what's close, not every outlier across the river. Takes the
 * pins within 1.2 miles, or the nearest six when fewer are that close. Farther pins stay on
 * the map, just past the edge. Without a starting point, every pin is in view.
 */
const viewFor = (listings: readonly Listing[], origin: Coordinates | null): maplibregl.LngLatBounds | null => {
  const near = listings
    .map(l => ({ at: pinFor(l), miles: milesTo(l, origin) }))
    .filter((p): p is { at: Coordinates; miles: number } => p.at !== null)
    .sort((a, b) => a.miles - b.miles)
  if (near.length === 0) return null
  const reach = Math.max(1.2, near[Math.min(5, near.length - 1)]?.miles ?? 0)
  const pick = origin && Number.isFinite(reach) ? near.filter(p => p.miles <= reach) : near
  const bounds = new maplibregl.LngLatBounds()
  for (const p of pick) bounds.extend(lngLat(p.at))
  if (origin) bounds.extend(lngLat(origin))
  return bounds
}

/** Room around the pins when fitting, scaled down for small map boxes. */
const fitPadding = (box: HTMLElement): number => Math.max(24, Math.min(70, Math.min(box.clientWidth, box.clientHeight) * 0.12))

const ZOOMED = 13.3

const PIN_GAP = 30
const CHIP_GAP = 104
const priceLabel = (l: Listing) => l.pointsPrice > 0 ? points(l.pointsPrice) : l.openSeatPriceCents ? dollars(l.openSeatPriceCents).replace(/\.00$/, "") : "Free"

export function PinMap({ listings, origin, me, home, activeId, focusId, onPick, onHover }: {
  listings: readonly Listing[]; origin: Coordinates | null; me: Coordinates | null; home: Coordinates | null; activeId: string | null; focusId: string | null
  onPick: (id: string | null) => void; onHover: (id: string | null) => void
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const zoomedRef = useRef(false)
  const pins = useRef(new globalThis.Map<string, { marker: maplibregl.Marker; node: HTMLElement; slot: number }>())
  const meMarker = useRef<maplibregl.Marker | null>(null)
  const homeMarker = useRef<maplibregl.Marker | null>(null)
  const fitted = useRef("")
  const [zoom, setZoom] = useState(0)

  const touched = useRef(false)
  const lastBounds = useRef<maplibregl.LngLatBounds | null>(null)
  const clear = useRef(onPick)
  clear.current = onPick
  useEffect(() => {
    if (!el.current || map.current) return
    const m = new maplibregl.Map({ container: el.current, style: STYLE, center: lngLat(me ?? FALLBACK), zoom: 13, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false })
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right")
    m.touchZoomRotate.disableRotation()
    m.on("style.load", () => paint(m))
    const track = () => setZoom(m.getZoom())
    m.on("zoomend", track)
    m.on("load", track)
    m.on("click", () => clear.current(null))
    // Once the member pans or zooms, stop re-fitting the view for them.
    const touch = (e: { originalEvent?: unknown }) => { if (e.originalEvent) touched.current = true }
    m.on("dragstart", touch)
    m.on("zoomstart", touch)
    // The map's box changes size with the layout (window resize, breakpoints), not only the window.
    // Keep the canvas in step and, until the member moves the map, re-fit the pins to the new box.
    const box = el.current
    const ro = new ResizeObserver(() => {
      m.resize()
      const b = lastBounds.current
      if (b && !touched.current && box.clientWidth > 0) m.fitBounds(b, { padding: fitPadding(box), maxZoom: 15, duration: 0 })
    })
    ro.observe(box)
    map.current = m
    const markers = pins.current
    return () => { ro.disconnect(); m.remove(); map.current = null; markers.clear() }
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    for (const { marker } of pins.current.values()) marker.remove()
    pins.current.clear()
    const bounds = new maplibregl.LngLatBounds()
    // Sessions at the same studio sit side by side: slot is this one's place in that row, centered on 0.
    const sharing = new globalThis.Map<string, number>()
    const seen = new globalThis.Map<string, number>()
    for (const l of listings) sharing.set(placeKey(l), (sharing.get(placeKey(l)) ?? 0) + 1)
    for (const l of listings) {
      const at = pinFor(l)
      if (!at) continue
      bounds.extend(lngLat(at))
      const key = kindOf(l)
      const kind = KINDS[key] ?? KINDS.shows ?? { light: "#6a93c4", dark: "#3e6699", icon: "" }
      const node = document.createElement("button")
      node.type = "button"
      node.className = "os-mappin"
      node.setAttribute("aria-label", `${l.title}, ${priceLabel(l)}`)
      node.innerHTML = `<span class="os-mappin-body"><span class="os-mappin-price">${priceLabel(l)}</span>${pinSvg(key, kind)}</span><span class="os-mapchip"><span class="os-mapchip-icon" style="background:${kind.dark}"><svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${kind.icon}</svg></span>${priceLabel(l)}</span>`
      node.addEventListener("click", e => { e.stopPropagation(); onPick(l.id) })
      node.addEventListener("mouseenter", () => onHover(l.id))
      node.addEventListener("mouseleave", () => onHover(null))
      const nth = seen.get(placeKey(l)) ?? 0
      seen.set(placeKey(l), nth + 1)
      const slot = nth - ((sharing.get(placeKey(l)) ?? 1) - 1) / 2
      const marker = new maplibregl.Marker({ element: node, anchor: "bottom", offset: [slot * (zoomedRef.current ? CHIP_GAP : PIN_GAP), 0] }).setLngLat(lngLat(at)).addTo(m)
      pins.current.set(l.id, { marker, node, slot })
    }
    const key = JSON.stringify([origin, listings.map(l => l.id).sort()])
    if (key !== fitted.current && !bounds.isEmpty()) {
      const first = fitted.current === ""
      fitted.current = key
      touched.current = false
      lastBounds.current = viewFor(listings, origin) ?? bounds
      m.fitBounds(lastBounds.current, { padding: fitPadding(m.getContainer()), maxZoom: 15, duration: first ? 0 : 600 })
    }
  }, [listings, origin, onPick, onHover])

  useEffect(() => {
    for (const [id, { node }] of pins.current) {
      const on = id === activeId
      node.classList.toggle("os-mappin-on", on)
      node.style.zIndex = on ? "10" : ""
    }
  }, [activeId, listings])

  useEffect(() => {
    const m = map.current
    const l = focusId ? listings.find(x => x.id === focusId) : undefined
    const at = l ? pinFor(l) : null
    if (!m || !at) return
    const pos = m.project(lngLat(at))
    const { clientWidth: w, clientHeight: h } = m.getContainer()
    if (pos.x < 60 || pos.y < 80 || pos.x > w - 60 || pos.y > h - 40) m.easeTo({ center: lngLat(at), duration: 500 })
  }, [focusId, listings])

  useEffect(() => {
    const m = map.current
    homeMarker.current?.remove()
    homeMarker.current = null
    const k = KINDS.home
    if (!m || !home || !k) return
    const node = document.createElement("span")
    node.className = "os-mappin os-mappin-home"
    node.setAttribute("aria-label", "Home")
    node.innerHTML = `<span class="os-mappin-body">${pinSvg("home", k)}</span>`
    homeMarker.current = new maplibregl.Marker({ element: node, anchor: "bottom" }).setLngLat(lngLat(home)).addTo(m)
  }, [home])

  useEffect(() => {
    const m = map.current
    meMarker.current?.remove()
    meMarker.current = null
    if (!m || !me) return
    const node = document.createElement("span")
    node.className = "os-me"
    meMarker.current = new maplibregl.Marker({ element: node }).setLngLat(lngLat(me)).addTo(m)
    m.flyTo({ center: lngLat(me), zoom: Math.max(m.getZoom(), 14), duration: 800 })
  }, [me])

  // Price chips (zoomed in) are wider than teardrop pins, so neighbors need more room.
  const zoomed = zoom >= ZOOMED
  zoomedRef.current = zoomed
  useEffect(() => {
    for (const { marker, slot } of pins.current.values()) marker.setOffset([slot * (zoomed ? CHIP_GAP : PIN_GAP), 0])
  }, [zoomed])

  return <div data-zoom={zoom.toFixed(1)} className={`size-full ${zoom >= ZOOMED ? "os-map-zoomed" : ""}`}><div ref={el} className="size-full" /></div>
}

function Row({ l, origin, on, selected, onSelect, onHover, onBook }: {
  l: Listing; origin: Coordinates | null; on: boolean; selected: boolean; onSelect: () => void; onHover: (id: string | null) => void; onBook: () => void
}) {
  const zone = useTimeZone()
  const now = useNow()
  const rating = ratingFor(l)
  const start = toMillis(l.startsAt)
  const end = l.endsAt ? toMillis(l.endsAt) : null
  return (
    <article id={`map-row-${l.id}`} onMouseEnter={() => onHover(l.id)} onMouseLeave={() => onHover(null)}
      onClick={e => { if (!(e.target instanceof Element && e.target.closest("button"))) onSelect() }}
      aria-current={selected || undefined}
      className={`flex cursor-pointer gap-4 rounded-[20px] p-3 ring-inset transition-colors ${selected ? "bg-[#f0f7fe] ring-[1.5px] ring-[#5aa2e6]" : on ? "bg-[#f8f8f8]" : "hover:bg-[#f8f8f8]"}`}>
      <button onClick={onBook} aria-label={`Book ${l.title}`} className="h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[14px] bg-[#f0f0f0]">{coverImage(l) && <img src={coverImage(l) ?? undefined} alt="" loading="lazy" className="size-full object-cover" />}</button>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-[12.5px] text-[#6b6b6b]">{dayLabel(start, now, zone)} · {formatTime(start, zone)}{end ? ` · ${shortDuration(end - start)}` : ""}</p>
        <p className="truncate text-[15px] font-medium">{l.title}</p>
        <p className="truncate text-[13px] text-[#6b6b6b]">{l.merchantName} · {milesLabel(milesTo(l, origin)) ?? l.neighborhood}</p>
        <p className="mt-auto flex items-center gap-2 text-[12.5px] text-[#6b6b6b]">
          {rating && <span><span className="font-medium text-[#000a14]">★ {rating.score.toFixed(1)}</span> ({rating.count})</span>}
          {l.seatsLeft !== null && <span>{rating ? "· " : ""}<span className={l.seatsLeft <= 3 ? "font-medium text-[#8d6100]" : ""}>{l.seatsLeft} left</span></span>}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end justify-between">
        <span className="flex flex-col items-end">
          <span className="text-[15px] font-semibold">{l.pointsPrice > 0 ? points(l.pointsPrice) : l.openSeatPriceCents ? dollars(l.openSeatPriceCents) : "Free"}</span>
          {l.pointsPrice > 0 && <span className="text-[11.5px] text-[#6b6b6b]">or {l.openSeatPriceCents ? dollars(l.openSeatPriceCents) : "free"}</span>}
        </span>
        <span className="flex items-center gap-1.5">
          <AskBell ctx={{ kind: "listing", id: l.id, title: l.title, place: `${l.merchantName} · ${l.neighborhood}`, ...(coverImage(l) ? { img: coverImage(l) ?? "" } : { bg: "#f0f0f0", glyph: "🎟️" }), prompts: ["Hold 2 seats for me", "Is it good for a first-timer?", "Find something similar but cheaper", "What else is near there after?"] }} />
          <button onClick={onBook} className="h-8 rounded-full border border-[#000a14] px-4 text-[13px] font-medium text-[#000a14] transition-colors hover:bg-[#f5f5f5]">Book</button>
        </span>
      </div>
    </article>
  )
}

export function MapSplit({ listings, origin, me, home, onLocate, onBook }: {
  listings: readonly Listing[]; origin: Coordinates | null; me: Coordinates | null; home: Coordinates | null
  onLocate: (at: Coordinates) => void; onBook: (l: Listing) => void
}) {
  const [hover, setHover] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [locating, setLocating] = useState<string | null>(null)
  const active = hover ?? picked
  // Clicking a pin highlights its row and opens that session's details and booking.
  const open = useRef<(id: string) => void>(() => {})
  open.current = id => { const l = listings.find(x => x.id === id); if (l) onBook(l) }
  const onPick = useRef((id: string | null) => {
    setPicked(id)
    if (!id) return
    document.getElementById(`map-row-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    open.current(id)
  }).current
  const onHover = useRef((id: string | null) => setHover(id)).current
  const offMap = listings.filter(l => !pinFor(l)).length

  const locate = () => {
    if (!navigator.geolocation) return setLocating("Location isn’t available in this browser.")
    setLocating("Finding you…")
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setLocating(null); onLocate([coords.latitude, coords.longitude]) },
      () => setLocating("Couldn’t get your location. Check your browser’s location permission."),
      { timeout: 8000 }
    )
  }

  return (
    <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:gap-5">
      <div className="order-2 flex min-w-0 flex-col gap-1 lg:order-none lg:flex-1 lg:basis-0">
        {offMap > 0 && <p className="px-3 pb-1 text-[13px] text-[#6b6b6b]">{offMap} without a map location</p>}
        {listings.map(l => <Row key={l.id} l={l} origin={origin} on={active === l.id} selected={picked === l.id} onSelect={() => setPicked(picked === l.id ? null : l.id)} onHover={onHover} onBook={() => onBook(l)} />)}
      </div>
      <div className="relative order-1 h-[clamp(260px,45dvh,380px)] min-w-0 lg:sticky lg:top-[92px] lg:order-none lg:h-[min(640px,calc(100dvh-112px))] lg:flex-1 lg:basis-0 lg:self-start overflow-hidden rounded-[28px] border border-[#e2e4e6] bg-[#f2f2f0]">
        <PinMap listings={listings} origin={origin} me={me} home={home} activeId={active} focusId={picked} onPick={onPick} onHover={onHover} />
        <div className="absolute bottom-4 left-4 z-[500] flex flex-col items-start gap-2">
          {locating && <p className="rounded-full bg-white px-3 py-1.5 text-[12.5px] shadow-[0_2px_8px_rgba(0,0,0,0.12)]">{locating}</p>}
          <button onClick={locate} className="flex h-10 items-center gap-2 rounded-full bg-white px-4 text-[14px] font-medium text-[#2f6aa3] shadow-[0_2px_10px_rgba(0,10,20,0.15)] hover:bg-[#f8f8f8]">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="M17.6 2.4a.6.6 0 0 0-.66-.13L2.8 8.2a.6.6 0 0 0 .07 1.13l5.6 1.6 1.6 5.6a.6.6 0 0 0 1.13.07l5.93-14.14a.6.6 0 0 0-.13-.66Z" /></svg>
            Near me
          </button>
        </div>
      </div>
    </div>
  )
}
