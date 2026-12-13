import { useEffect, useRef, useState } from "react"
import type { ConciergeBlock, ListingId, OrderId } from "@open-seats/domain"
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query"
import { useSearchParams } from "react-router"
import { isApiError } from "../api/errors.ts"
import { rememberCheckout } from "./checkout.ts"
import type { Thread } from "./conversation.ts"
import { useApi } from "../api/context.tsx"
import { keys, useListing, useMe, useOrder, useOrderCache, useTimeZone } from "../api/queries.ts"
import type { Listing, MeView, OrderView } from "../api/types.ts"
import { PinMap } from "../components/ExploreMap.tsx"
import { Icon } from "../components/Shell.tsx"
import { useNow } from "../lib/clock.ts"
import { dollars, plural, points, seatsLeft } from "../lib/format.ts"
import { countdown, formatDateTime, formatDate, formatTime, toMillis } from "../lib/time.ts"
import { Art, labelStatus, Notice } from "../shared.tsx"
import { pill, primary } from "./Forms.tsx"

type PicksBlock = Extract<ConciergeBlock, { type: "picks" }>
type Props = {
  contextId: ListingId | null
  select(id: ListingId | null): void
  quantity: number
  review(listingId: ListingId, quantity: number): void
}
function SeatMenu({ seats, max, onPick }: { seats: number; max: number; onPick: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (e.target instanceof Node && !ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const label = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;
  return (
    <div ref={ref} className="relative mt-0.5 w-fit">
      <button onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} className="flex items-center gap-1.5 text-[16px] font-medium tabular-nums active:scale-100 hover:text-[#1f5a85]">
        {label(seats)}
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className={`text-[#6b6b6b] transition-transform duration-200 ${open ? "rotate-180" : ""}`}><path d="M3 4.5l3 3 3-3" /></svg>
      </button>
      {open && (
        <div role="listbox" aria-label="Seats" className="os-menu absolute left-[-10px] top-[calc(100%+8px)] z-30 w-[148px] rounded-[16px] border border-[#eceef0] bg-white p-1.5 shadow-[0_12px_32px_rgba(0,10,20,0.14)]">
          {Array.from({ length: max }, (_, k) => k + 1).map((n) => (
            <button key={n} role="option" aria-selected={n === seats} onClick={() => { onPick(n); setOpen(false); }} className={`flex h-9 w-full items-center justify-between rounded-[10px] px-2.5 text-[14px] tabular-nums active:scale-100 ${n === seats ? "bg-[#f0f7fe] font-medium text-[#000a14]" : "text-[#3d4247] hover:bg-[#f5f6f7]"}`}>
              {label(n)}
              {n === seats && <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="#1f5a85" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.2l2.3 2.3 4.7-5" /></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Favorite({ id }: { id: ListingId }) {
  const api = useApi()
  const client = useQueryClient()
  const me = useMe().data
  const saved = me?.member.saved.listings.includes(id)
  const change = useMutation({
    scope: { id: "concierge-saved" },
    mutationFn: async () => {
      const { member } = client.getQueryData<MeView>(keys.me) ?? await api.me.get()
      const ids = member.saved.listings
      return api.me.update({ saved: { ...member.saved, listings: ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id] } })
    },
    onSuccess: member => client.setQueryData<MeView>(keys.me, old => old && { ...old, member })
  })
  return <><button className="grid size-9 shrink-0 place-items-center rounded-full text-ink-2 aria-pressed:text-[#f04e6a]" aria-label={saved ? "Remove saved listing" : "Save listing"}
    aria-pressed={!!saved} disabled={!me || change.isPending} onClick={() => change.mutate()}>
    <svg viewBox="0 0 20 20" className="size-5" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5"><path d="M10 16.5s-6.5-3.9-6.5-8.4A3.6 3.6 0 0 1 10 6a3.6 3.6 0 0 1 6.5 2.1c0 4.5-6.5 8.4-6.5 8.4Z" /></svg>
  </button><Notice error={change.error} /></>
}

function CompactCard({ l, why, detail, open, close, contextId, select, quantity, review }: Props & {
  l: Listing; why: string; detail: boolean; open(): void; close(): void
}) {
  const zone = useTimeZone()
  const now = useNow()
  const start = toMillis(l.startsAt)
  const available = l.status === "open" && start > now && l.seatsLeft !== 0
  return <article className="flex min-w-0 flex-col rounded-[24px] border border-[#e8eaeb] bg-white p-2.5 transition-shadow hover:shadow-md">
    <div className="relative h-[200px] overflow-hidden rounded-[18px] bg-soft">
      <button aria-label={"Open " + l.title} className="absolute inset-0" disabled={detail} onClick={open}><Art listing={l} /></button>
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2 text-[13px] font-medium">
        <span className="rounded-full bg-white px-3 py-1.5 capitalize">{l.category}</span>
        <span className="rounded-full bg-ink/65 px-2.5 py-1 text-white">{!available ? "Unavailable" : l.seatsLeft === null ? "Open" : seatsLeft(l.seatsLeft)}</span>
      </div>
    </div>
    <div className="flex flex-1 flex-col px-2 pt-3.5 pb-1.5">
      <div className="flex items-start gap-1">
        <button className="min-w-0 flex-1 text-left" disabled={detail} onClick={open}>
          <span className="block text-[17px] leading-tight font-semibold">{l.merchantName}</span>
          <span className="mt-1 block text-[14.5px] leading-snug">{l.title}</span>
        </button>
        <Favorite id={l.id} />
        <button className="grid size-9 shrink-0 place-items-center rounded-full bg-soft aria-pressed:bg-sky" aria-label={"Ask about " + l.title}
          aria-pressed={contextId === l.id} onClick={() => { select(contextId === l.id ? null : l.id); close() }}><Icon name="bell" size={16} /></button>
      </div>
      <p className="mt-2 text-[13px] text-ink-2">{l.neighborhood} · {formatDate(start, zone)}</p>
      {detail && <div className="mt-4 flex flex-col gap-3 text-sm"><p>{l.description}</p>{l.address && <p>{l.address}</p>}
        {why && <div className="rounded-xl bg-info p-3"><strong>Why this one</strong><p>{why}</p></div>}</div>}
      <div className="my-3.5 border-t border-dashed border-line" />
      <div className="mb-4"><button onClick={open} disabled={detail} className="rounded-[10px] bg-info px-3 py-2 text-sm font-medium text-blue">{formatTime(start, zone)}</button></div>
      <div className="mt-auto flex items-center justify-between gap-2">
        {l.openSeatPriceCents ? <div><p className="text-[17px] font-semibold">{points(l.pointsPrice)}</p><p className="text-[13px] text-ink-2">or {dollars(l.openSeatPriceCents)} {l.listPriceCents > l.openSeatPriceCents && <s>{dollars(l.listPriceCents)}</s>}</p></div> : <strong>Free</strong>}
        <button className="h-10 rounded-full border border-blue px-6 text-sm font-medium text-blue hover:bg-info disabled:opacity-40" disabled={!available} onClick={() => { review(l.id, quantity); close() }}>Book</button>
      </div>
    </div>
  </article>
}

export function SidePanel({ title, close, children }: { title: string; close(): void; children: React.ReactNode }) {
  return <dialog ref={node => { if (node && !node.open) node.showModal() }} aria-label={title} onCancel={close}
    className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(430px,100%)] max-w-none overflow-auto bg-white p-4 text-ink shadow-2xl backdrop:bg-ink/15"
    onClick={e => { if (e.clientX < e.currentTarget.getBoundingClientRect().left) close() }}>
    <div className="mb-4 flex items-center justify-between font-semibold">{title}<button className={pill} onClick={close} aria-label={"Close " + title}>×</button></div>
    {children}
  </dialog>
}

export function Picks({ block, single = false, ...props }: Props & { block: PicksBlock; single?: boolean }) {
  const [detail, show] = useState<ListingId | null>(() => single ? block.items[0]?.listingId ?? null : null)
  const api = useApi()
  const zone = useTimeZone()
  const rows = useQueries({ queries: block.items.map(({ listingId }) => ({
    queryKey: keys.listing(listingId), queryFn: () => api.listings.get(listingId), refetchInterval: 30000
  })) })
  const listings = rows.flatMap(r => r.data ? [r.data] : [])
  const open = (id: string | null) => show(listings.find(l => l.id === id)?.id ?? null)
  const card = (l: Listing, full: boolean) => <CompactCard key={l.id} {...props} l={l} why={block.items.find(i => i.listingId === l.id)?.why ?? ""}
    detail={full} open={() => show(l.id)} close={() => show(null)} />
  const selected = listings.find(l => l.id === detail)
  return <>
    {rows.some(r => r.isPending) && <p role="status">Checking availability…</p>}
    {rows.map((r,i) => <Notice key={i} error={r.error} />)}
    {block.module === "map" && listings.length > 0 && <div className="h-52 overflow-hidden rounded-[20px]">
      <PinMap listings={listings} origin={null} me={null} home={null} activeId={detail} focusId={detail} onPick={open} onHover={() => {}} />
    </div>}
    {(block.module === "points" || block.module === "timeline") && <div className="flex flex-wrap gap-2 rounded-2xl bg-subtle p-3">
      {listings.map(l => <button key={l.id} className="min-w-0 flex-1 rounded-xl bg-white p-2 text-left text-xs hover:bg-info" onClick={() => show(l.id)}>
        <span className="block font-semibold">{block.module === "points" ? points(l.pointsPrice * props.quantity) : formatDateTime(toMillis(l.startsAt), zone)}</span>
        <span className="mt-1 block truncate text-ink-2">{l.title}</span></button>)}
    </div>}
    <div className={single || listings.length === 1 ? "max-w-[400px]" : "grid grid-cols-1 gap-3 sm:grid-cols-2"}>{listings.map(l => card(l, false))}</div>
    {selected && <SidePanel title="Experience" close={() => show(null)}>{card(selected, true)}</SidePanel>}
  </>
}

export function OrderDraft({ id, quantity, held, cancel }: { id: ListingId; quantity: number; held(id: OrderId): void; cancel(): void }) {
  const { data: l, error } = useListing(id)
  const zone = useTimeZone()
  const api = useApi()
  const update = useOrderCache()
  const [qty, set] = useState(quantity)
  const now = useNow()
  const hold = useMutation({ mutationFn: () => api.orders.hold({ listingId: id, quantity: qty }),
    onSuccess: view => { update(view); held(view.order.id) } })
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.scrollIntoView({ block: "nearest" }) }, [l?.id])
  if (!l) return error ? <Notice error={error} /> : <p>Checking availability…</p>
  const max = Math.min(8, l.seatsLeft ?? 8)
  const valid = qty <= max && qty > 0 && l.status === "open" && toMillis(l.startsAt) > now
  return <div ref={ref} className="w-full max-w-[460px] rounded-[22px] border border-line p-4">
    <p className="font-semibold">{l.title}</p><p className="text-sm text-ink-2">{l.merchantName}</p>
    <fieldset disabled={hold.isPending || hold.isSuccess}>
      <div className="my-4 flex flex-wrap justify-between gap-3 rounded-2xl bg-subtle p-4 text-sm">
        <div>When<p className="mt-1 font-medium">{formatDateTime(toMillis(l.startsAt), zone)}</p></div>
        <div>Seats{max ? <SeatMenu seats={qty} max={max} onPick={set} /> : <p>Sold out</p>}</div>
      </div>
      <div className="flex justify-between font-medium"><span>Total</span>{l.openSeatPriceCents ? dollars(l.openSeatPriceCents * qty) + " · " + points(l.pointsPrice * qty) : "Free"}</div>
      <p className="mt-2 text-[13px] text-ink-2">{valid ? "A hold saves your seats without charging you." : "That quantity is unavailable for this session."}</p>
      <div className="mt-4 flex gap-3"><button className={primary + " flex-1"} disabled={!valid} onClick={() => hold.mutate()}>{hold.isPending ? "Saving…" : "Hold my seat"}</button>
        <button className={pill} onClick={cancel}>Cancel</button></div>
    </fieldset><Notice error={hold.error} />
  </div>
}

function Receipt({ view: { order, listing } }: { view: OrderView }) {
  const zone = useTimeZone()
  const start = toMillis(listing.startsAt)
  const where = listing.address || listing.merchantName + ", " + listing.neighborhood
  const calendar = new URLSearchParams({ action: "TEMPLATE", text: listing.title, location: where,
    dates: [start, listing.endsAt ? toMillis(listing.endsAt) : start].map(t => new Date(t).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z").join("/") })
  return <div className="flex flex-col gap-4">
    <div className="h-48 overflow-hidden rounded-2xl"><Art listing={listing} /></div>
    <h2 className="text-xl font-semibold">{listing.title}</h2>
    <p>{formatDateTime(start, zone)} · {plural(order.quantity, "seat")}</p><p>{where}</p>
    <p>Paid · {dollars(order.amountCents)}{order.amountCents > 0 && " via Bilt Checkout (staging)"}</p>
    {order.booking?.confirmationCode && <p>Confirmation <strong>{order.booking.confirmationCode}</strong></p>}
    {order.booking?.steps.map((s, i) => <p className="text-sm text-ink-2" key={i}>{s.text}</p>)}
    <div className="flex flex-wrap gap-2"><a className={pill} target="_blank" rel="noreferrer" href={"https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(where)}>Directions</a>
      <a className={pill} target="_blank" rel="noreferrer" href={"https://calendar.google.com/calendar/render?" + calendar}>Add to calendar</a></div>
  </div>
}

export function OrderCard({ id, receipt = false }: { id: OrderId; receipt?: boolean }) {
  const [params] = useSearchParams()
  const returned = params.get("order") === id ? params.get("checkout") : null
  const me = useMe().data?.member
  const client = useQueryClient()
  const { data, error } = useOrder(id)
  const [show, set] = useState(receipt)
  const zone = useTimeZone()
  const now = useNow(1000)
  const api = useApi()
  const update = useOrderCache()
  const launch = useMutation({
    mutationFn: () => api.orders.checkout(id, window.location.origin),
    onSuccess: result => {
      const thread = client.getQueryData<readonly Thread[]>(["chat", me?.id])?.find(t => t.turns.some(v => v.orderId === id || v.previous?.includes(id)))
      if (thread && me) rememberCheckout(me.id, id, thread)
      window.location.assign(result.launchUrl)
    }
  })
  const action = useMutation({
    mutationFn: (op: "confirm" | "cancel" | "retryBooking") => api.orders[op](id), onSuccess: update,
    retry: (n, err) => returned === "success" && n < 4 && isApiError(err) && err.tag === "PaymentNotCompleted",
    retryDelay: 3500
  })
  const verified = useRef(false)
  const confirm = action.mutate
  useEffect(() => {
    if (!data || verified.current || returned !== "success" || !data.order.amountCents) return
    if (data.order.status !== "held" && data.order.status !== "checkout_open") return
    verified.current = true
    confirm("confirm")
  }, [data, returned, confirm])
  if (!data) return error ? <Notice error={error} /> : <p>Checking your order…</p>
  const { order, listing } = data
  const left = toMillis(order.holdExpiresAt) - now
  const held = order.status === "held" || order.status === "checkout_open"
  const booked = order.status === "confirmed" && order.booking?.outcome === "confirmed"
  return <div className="max-w-[460px] rounded-[22px] border border-line p-4">
    <div className="flex items-center justify-between gap-2"><strong>{listing.title}</strong>
      {held && left > 0 && <span className="rounded-full bg-[#fdecea] px-3 py-1 text-sm font-semibold whitespace-nowrap text-[#c8321f] tabular-nums">{countdown(left)} left</span>}</div>
    <p className="mt-1 text-sm text-ink-2">{listing.merchantName}</p>
    <div className="my-3 rounded-2xl bg-subtle p-4 text-sm">{formatDateTime(toMillis(listing.startsAt), zone)} · {plural(order.quantity, "seat")}
      <p className="mt-2 font-semibold">Total · {dollars(order.amountCents)}</p></div>
    <p role="status" className="text-sm font-medium">{held ? left <= 0 ? "Hold expired" : "Held · not paid yet" : booked ? "Booked with the merchant" : labelStatus(order)}</p>
    {booked && <><p className="mt-1 text-sm">{order.booking?.confirmationCode}</p><button className={primary + " mt-3"} onClick={() => set(true)}>View receipt</button>
      {show && <SidePanel title="Receipt" close={() => set(false)}><Receipt view={data} /></SidePanel>}</>}
    {held && returned === "cancel" && <p className="mt-2 text-sm">You returned without paying.</p>}
    {held && returned === "expired" && <p className="mt-2 text-sm">The checkout link expired.</p>}
    {held && returned === "success" ? <button className={primary + " mt-3"} disabled={action.isPending} onClick={() => action.mutate("confirm")}>{action.isPending ? "Verifying payment…" : "Check payment again"}</button> :
      held && left > 0 && <fieldset className="mt-3 flex flex-wrap items-center gap-2" disabled={action.isPending || launch.isPending}>
      {order.amountCents ? <><p className="w-full text-xs text-ink-2">Staging checkout uses a test card. Points are an estimate only.</p>
        <button className={primary} onClick={() => launch.mutate()}>{launch.isPending ? "Opening checkout…" : "Pay with Bilt Checkout"}</button></> :
        <button className={primary} onClick={() => action.mutate("confirm")}>Confirm free seat</button>}
      <button className={pill} onClick={() => action.mutate("cancel")}>Cancel hold</button></fieldset>}
    {order.failureReason && <p className="mt-3 text-sm">{order.failureReason}</p>}
    {order.status === "needs_attention" && <button className={pill} disabled={action.isPending} onClick={() => action.mutate("retryBooking")}>Retry booking</button>}
    <Notice error={action.error ?? launch.error} />
  </div>
}
