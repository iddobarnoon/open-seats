import { dateNightIdeas, DATE_NIGHT_PROMPT } from "@open-seats/domain/Discovery"
import { listingQuestion, listingWatch, listingDescription, missingListing, watchConfirmation } from "@open-seats/domain/ListingQuestions"
import { cheaperAlternatives } from "@open-seats/domain/Alternatives"
import { BILT_CASH_PROMPT, cashSuggestions, connectForCash } from "@open-seats/domain/BiltCash"
import {
  ActivityId,
  BiltAuthError,
  IntentError,
  InvalidOrderState,
  ListingId,
  ListingNotFound,
  ListingUnavailable,
  OrderId,
  OrderNotFound,
  PaymentNotCompleted,
  WatchId,
  WatchNotFound,
  type WatchRule
} from "@open-seats/domain"
import { DateTime } from "effect"
import { ApiError } from "../api/errors.ts"
import type { HoldRequest, ListingPatch, ListingQuery, OpenSeatsApi } from "../api/live.ts"
import type {
  Activity,
  ActivityKind,
  ActivitySubscription,
  BiltConnection,
  BookingInfo,
  BookingOutcome,
  ChatMessage,
  ConciergeReply,
  Listing,
  MemberUpdate,
  MerchantRelease,
  Order,
  OrderView,
  PublicConfig,
  Watch
} from "../api/types.ts"
import { expiringCashFor } from "../lib/demo.ts"
import { nowMs } from "../lib/clock.ts"
import { points, seatsLeft } from "../lib/format.ts"
import { formatWhen, toMillis, whenWindow } from "../lib/time.ts"
import { categoriesIn, matches, parseIntent } from "./intent.ts"
import { screenshotDataUrl } from "./pictures.ts"
import { FIXTURE_HOLD_MINUTES, FIXTURE_MEMBER_ID, FIXTURE_TIME_ZONE, priceListing } from "./seed.ts"
import { type FixtureState, getState, resetState, setState, uuid } from "./state.ts"

const config: PublicConfig = {
  bookerMode: "dry_run",
  holdMinutes: FIXTURE_HOLD_MINUTES,
  pointsPerDollar: 100,
  timeZone: FIXTURE_TIME_ZONE,
  services: { claude: false, string: true, biltCheckout: true }
}

const at = (ms: number): DateTime.Utc => DateTime.makeUnsafe(ms)

const respond = <A>(produce: () => A, delayMs = 220): Promise<A> =>
  new Promise((resolve, reject) => {
    window.setTimeout(() => {
      try {
        advance()
        resolve(produce())
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    }, delayMs)
  })

const subscribers = new Set<ActivitySubscription>()

interface ActivityDraft {
  readonly kind: ActivityKind
  readonly message: string
  readonly orderId?: OrderId | null
  readonly listingId?: ListingId | null
  readonly watchId?: WatchId | null
  readonly data?: Record<string, unknown> | null
}

const publish = (draft: ActivityDraft): void => {
  const activity: Activity = {
    id: ActivityId.make(uuid()),
    memberId: FIXTURE_MEMBER_ID,
    kind: draft.kind,
    message: draft.message,
    orderId: draft.orderId ?? null,
    listingId: draft.listingId ?? null,
    watchId: draft.watchId ?? null,
    data: draft.data ?? null,
    createdAt: at(nowMs())
  }
  setState((state) => ({ ...state, activity: [...state.activity, activity].slice(-200) }))
  for (const subscriber of subscribers) subscriber.onActivity(activity)
}

const findListing = (state: FixtureState, id: ListingId): Listing => {
  const listing = state.listings.find((candidate) => candidate.id === id)
  if (listing === undefined) throw new ApiError(new ListingNotFound({ id }))
  return listing
}

const findOrder = (state: FixtureState, id: OrderId): Order => {
  const order = state.orders.find((candidate) => candidate.id === id)
  if (order === undefined) throw new ApiError(new OrderNotFound({ id }))
  return order
}

const findWatch = (state: FixtureState, id: WatchId): Watch => {
  const watch = state.watches.find((candidate) => candidate.id === id)
  if (watch === undefined) throw new ApiError(new WatchNotFound({ id }))
  return watch
}

const viewOf = (state: FixtureState, order: Order): OrderView => ({
  order,
  listing: findListing(state, order.listingId)
})

const patchOrder = (id: OrderId, patch: Partial<Order>): Order => {
  const next = setState((state) => ({
    ...state,
    orders: state.orders.map((order) => (order.id === id ? { ...order, ...patch, updatedAt: at(nowMs()) } : order))
  }))
  return findOrder(next, id)
}

const patchListing = (id: ListingId, patch: Partial<Listing>): Listing => {
  const next = setState((state) => ({
    ...state,
    listings: state.listings.map((listing) =>
      listing.id === id ? { ...listing, ...patch, updatedAt: at(nowMs()) } : listing
    )
  }))
  return findListing(next, id)
}

const patchWatch = (id: WatchId, patch: Partial<Watch>): Watch => {
  const next = setState((state) => ({
    ...state,
    watches: state.watches.map((watch) => (watch.id === id ? { ...watch, ...patch, updatedAt: at(nowMs()) } : watch))
  }))
  return findWatch(next, id)
}

const releaseSeats = (listing: Listing, quantity: number): void => {
  if (listing.seatsLeft === null) return
  const stillUpcoming = toMillis(listing.startsAt) > nowMs()
  patchListing(listing.id, {
    seatsLeft: listing.seatsLeft + quantity,
    status: listing.status === "sold_out" && stillUpcoming ? "open" : listing.status
  })
}

const orderUrl = (id: OrderId): string => `${window.location.origin}/orders/${id}`
const payUrl = (id: OrderId): string => `${window.location.origin}/pay/${id}`

const invalidState = (order: Order, action: string): ApiError =>
  new ApiError(new InvalidOrderState({ orderId: order.id, status: order.status, action }))

const hold = (request: HoldRequest): OrderView => {
  const state = getState()
  const listing = findListing(state, request.listingId)
  const quantity = Math.max(1, request.quantity ?? 1)
  const now = nowMs()
  if (toMillis(listing.startsAt) <= now) {
    throw new ApiError(new ListingUnavailable({ id: listing.id, reason: "this session has already started." }))
  }
  if (listing.status !== "open") {
    throw new ApiError(
      new ListingUnavailable({
        id: listing.id,
        reason: listing.status === "sold_out" ? "the last seat was just taken." : "it is no longer open."
      })
    )
  }
  if (listing.seatsLeft !== null && listing.seatsLeft < quantity) {
    throw new ApiError(
      new ListingUnavailable({
        id: listing.id,
        reason: listing.seatsLeft === 1 ? "only 1 seat is left." : `only ${listing.seatsLeft} seats are left.`
      })
    )
  }

  const order: Order = {
    id: OrderId.make(uuid()),
    memberId: FIXTURE_MEMBER_ID,
    listingId: listing.id,
    watchId: request.watchId ?? null,
    quantity,
    status: "held",
    holdExpiresAt: at(now + FIXTURE_HOLD_MINUTES * 60_000),
    amountCents: listing.openSeatPriceCents * quantity,
    pointsPrice: listing.pointsPrice * quantity,
    checkoutSessionId: null,
    checkoutPaymentId: null,
    booking: null,
    failureReason: null,
    createdAt: at(now),
    updatedAt: at(now)
  }
  setState((current) => ({ ...current, orders: [...current.orders, order] }))
  if (listing.seatsLeft !== null) {
    const remaining = listing.seatsLeft - quantity
    patchListing(listing.id, { seatsLeft: remaining, status: remaining === 0 ? "sold_out" : "open" })
  }
  publish({
    kind: "hold",
    message: `Held ${quantity === 1 ? "1 seat" : `${quantity} seats`} for ${listing.title} at ${listing.merchantName}. Pay within ${FIXTURE_HOLD_MINUTES} minutes to keep ${quantity === 1 ? "it" : "them"}.`,
    orderId: order.id,
    listingId: listing.id,
    watchId: order.watchId,
    data: { orderUrl: orderUrl(order.id), payUrl: payUrl(order.id) }
  })
  return viewOf(getState(), order)
}

type ScriptEvent =
  | { readonly at: number; readonly kind: "start" }
  | { readonly at: number; readonly kind: "step"; readonly text: string }
  | {
      readonly at: number
      readonly kind: "finish"
      readonly outcome: BookingOutcome
      readonly summary: string
      readonly confirmationCode: string | null
      readonly screenshot: boolean
    }
  | { readonly at: number; readonly kind: "fail"; readonly reason: string }

const BROWSER_RUN_SECONDS = 15

const confirmationCode = (order: Order): string =>
  `OS-${order.id.replaceAll("-", "").slice(0, 6).toUpperCase()}`

const scriptFor = (order: Order, listing: Listing, attempt: number, failsFirst: boolean): ReadonlyArray<ScriptEvent> => {
  const tickets = order.quantity === 1 ? "1 ticket" : `${order.quantity} tickets`
  const seats = order.quantity === 1 ? "1 seat" : `${order.quantity} seats`
  if (listing.bookingKind === "partner_direct") {
    return [
      { at: 0.8, kind: "start" },
      { at: 1.6, kind: "step", text: `Sent your booking to ${listing.merchantName}` },
      { at: 3.4, kind: "step", text: `${listing.merchantName} confirmed ${seats}` },
      {
        at: 4.2,
        kind: "finish",
        outcome: "confirmed",
        summary: `${listing.merchantName} confirmed ${seats}. Show this code at the door.`,
        confirmationCode: confirmationCode(order),
        screenshot: false
      }
    ]
  }
  const opening: ReadonlyArray<ScriptEvent> = [
    { at: 0.8, kind: "start" },
    { at: 2.2, kind: "step", text: "Started a String stealth browser" },
    { at: 4.0, kind: "step", text: "Opened the event page" }
  ]
  if (failsFirst && attempt === 1) {
    return [
      ...opening,
      { at: 6.2, kind: "step", text: `Chose ${tickets}` },
      { at: 8.4, kind: "step", text: "The page asked the agent to sign in to an account" },
      {
        at: 9.4,
        kind: "fail",
        reason:
          "The organiser's page asked for an account sign-in, and the agent never creates accounts or signs in for you."
      }
    ]
  }
  if (listing.bookingKind === "paid_ticket") {
    return [
      ...opening,
      { at: 6.2, kind: "step", text: `Found the session: ${formatWhen(toMillis(listing.startsAt), nowMs(), FIXTURE_TIME_ZONE)}` },
      { at: 8.4, kind: "step", text: `Chose ${tickets}` },
      { at: 10.6, kind: "step", text: "Filled in your name and email" },
      { at: 12.8, kind: "step", text: "Reached the organiser's payment page and stopped" },
      {
        at: BROWSER_RUN_SECONDS,
        kind: "finish",
        outcome: "ready_for_merchant_payment",
        summary: `Got ${tickets} to the organiser's payment page and stopped there. The agent never enters payment details.`,
        confirmationCode: null,
        screenshot: true
      }
    ]
  }
  return [
    ...opening,
    { at: 6.2, kind: "step", text: `Chose ${tickets}` },
    { at: 8.4, kind: "step", text: "Filled in your name and email" },
    { at: 10.6, kind: "step", text: "Ticked the organiser's terms box" },
    { at: 12.8, kind: "step", text: "Reached the final Register button and stopped" },
    {
      at: BROWSER_RUN_SECONDS,
      kind: "finish",
      outcome: "dry_run_complete",
      summary: `Practice run: filled in the registration for ${seats} and stopped before the final Register click.`,
      confirmationCode: null,
      screenshot: true
    }
  ]
}

const liveViewUrl = (order: Order, listing: Listing, startedAt: number): string => {
  const url = new URL("/fixtures/live-view", window.location.origin)
  url.searchParams.set("title", listing.title)
  url.searchParams.set("merchant", listing.merchantName)
  url.searchParams.set("kind", listing.bookingKind)
  url.searchParams.set("quantity", String(order.quantity))
  url.searchParams.set("start", String(startedAt))
  url.searchParams.set("end", String(startedAt + BROWSER_RUN_SECONDS * 1000))
  return url.href
}

const applyEvent = (orderId: OrderId, event: ScriptEvent, startedAt: number): void => {
  const state = getState()
  const order = findOrder(state, orderId)
  const listing = findListing(state, order.listingId)
  const usesBrowser = listing.bookingKind !== "partner_direct"
  const booking: BookingInfo = order.booking ?? {
    mode: config.bookerMode,
    outcome: null,
    browserSessionId: null,
    watchUrl: null,
    replayUrl: null,
    confirmationCode: null,
    summary: null,
    screenshotPath: null,
    steps: []
  }

  switch (event.kind) {
    case "start": {
      const watchUrl = usesBrowser ? liveViewUrl(order, listing, startedAt) : null
      patchOrder(orderId, {
        status: "booking",
        failureReason: null,
        booking: {
          ...booking,
          outcome: null,
          summary: null,
          confirmationCode: null,
          screenshotPath: null,
          steps: [],
          browserSessionId: usesBrowser ? `sess_fixture_${orderId.slice(0, 8)}` : null,
          watchUrl
        }
      })
      publish({
        kind: "booking",
        message: usesBrowser
          ? `Booking ${listing.title}: opening ${listing.merchantName}'s page in a String browser`
          : `Booking ${listing.title}: telling ${listing.merchantName} directly`,
        orderId,
        listingId: listing.id,
        data: { orderUrl: orderUrl(orderId), ...(watchUrl === null ? {} : { watchUrl }) }
      })
      return
    }
    case "step": {
      patchOrder(orderId, {
        booking: { ...booking, steps: [...booking.steps, { at: at(nowMs()), text: event.text }] }
      })
      publish({ kind: "booking", message: `${event.text}`, orderId, listingId: listing.id, data: { orderUrl: orderUrl(orderId) } })
      return
    }
    case "finish": {
      patchOrder(orderId, {
        status: "confirmed",
        booking: {
          ...booking,
          outcome: event.outcome,
          summary: event.summary,
          confirmationCode: event.confirmationCode,
          watchUrl: null,
          replayUrl: null,
          screenshotPath: event.screenshot ? `fixture/${orderId}.svg` : null
        }
      })
      publish({ kind: "booking", message: event.summary, orderId, listingId: listing.id, data: { orderUrl: orderUrl(orderId) } })
      return
    }
    case "fail": {
      patchOrder(orderId, {
        status: "needs_attention",
        failureReason: event.reason,
        booking: { ...booking, outcome: "failed", summary: event.reason, watchUrl: null }
      })
      publish({
        kind: "error",
        message: `Booking ${listing.title} needs attention: ${event.reason}`,
        orderId,
        listingId: listing.id,
        data: { orderUrl: orderUrl(orderId) }
      })
      return
    }
  }
}

const startBooking = (order: Order, attempt: number): void => {
  setState((state) => ({
    ...state,
    bookingRuns: [
      ...state.bookingRuns.filter((run) => run.orderId !== order.id),
      { orderId: order.id, startedAt: nowMs(), attempt, applied: 0 }
    ]
  }))
}

const SCAN_SECONDS = 4
const MATCH_SECONDS = 5

const scoutedExtra = (now: number, count: number): Listing => {
  const startsAt = at(now + (26 + count * 3) * 3_600_000)
  const listPriceCents = 3000
  const quote = priceListing(now, { listPriceCents, startsAt, capacity: 24, seatsLeft: 10 })
  const id = ListingId.make(uuid())
  return {
    id,
    source: "scouted",
    sourceName: "eventbrite",
    sourceKey: `eventbrite:${id}`,
    sourceUrl: "https://example.com/eventbrite/linocut-printing-for-beginners",
    bookingUrl: "https://example.com/eventbrite/linocut-printing-for-beginners",
    bookingKind: "paid_ticket",
    merchantName: "Gouge & Brayer",
    title: "Linocut Printing for Beginners",
    description:
      "Carve a small block and pull a short edition of prints by hand. Tools, ink and paper are provided, and you keep the block.",
    category: "art",
    tags: ["beginner friendly", "take it home"],
    imageUrl: null,
    neighborhood: "East Village",
    address: "64 E 4th St, New York",
    startsAt,
    endsAt: DateTime.add(startsAt, { minutes: 120 }),
    capacity: 24,
    seatsLeft: 10,
    listPriceCents,
    openSeatPriceCents: quote.openSeatPriceCents,
    pointsPrice: quote.pointsPrice,
    discountPct: quote.discountPct,
    status: "open",
    lastSeenAt: at(now),
    createdAt: at(now),
    updatedAt: at(now)
  }
}

const sourceTitle = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1)

const advance = (): void => {
  const now = nowMs()

  for (const order of getState().orders) {
    if ((order.status === "held" || order.status === "checkout_open") && toMillis(order.holdExpiresAt) <= now) {
      const paid = getState().paidCheckouts.some((entry) => entry.orderId === order.id)
      if (paid) continue
      patchOrder(order.id, { status: "expired" })
      const listing = findListing(getState(), order.listingId)
      releaseSeats(listing, order.quantity)
      publish({
        kind: "hold",
        message: `The hold on ${listing.title} ran out, so the seat went back on Open Seats.`,
        orderId: order.id,
        listingId: listing.id,
        data: { orderUrl: orderUrl(order.id) }
      })
    }
  }

  for (const listing of getState().listings) {
    if ((listing.status === "open" || listing.status === "sold_out") && toMillis(listing.startsAt) <= now) {
      patchListing(listing.id, { status: "expired" })
    }
  }

  for (const run of getState().bookingRuns) {
    const state = getState()
    const order = state.orders.find((candidate) => candidate.id === run.orderId)
    if (order === undefined) continue
    const listing = findListing(state, order.listingId)
    const script = scriptFor(order, listing, run.attempt, state.failFirstAttempt.includes(listing.id))
    const due = script.filter((event) => event.at * 1000 <= now - run.startedAt)
    for (const event of due.slice(run.applied)) applyEvent(order.id, event, run.startedAt)
    setState((current) => ({
      ...current,
      bookingRuns:
        due.length >= script.length
          ? current.bookingRuns.filter((candidate) => candidate.orderId !== run.orderId)
          : current.bookingRuns.map((candidate) =>
              candidate.orderId === run.orderId ? { ...candidate, applied: due.length } : candidate
            )
    }))
  }

  for (const pending of getState().pendingMatches.filter((entry) => entry.dueAt <= now)) {
    setState((state) => ({
      ...state,
      pendingMatches: state.pendingMatches.filter((entry) => entry.watchId !== pending.watchId)
    }))
    const state = getState()
    const watch = state.watches.find((candidate) => candidate.id === pending.watchId)
    if (watch === undefined || watch.status !== "active") continue
    const match = state.listings
      .filter((listing) => matches(watch.rule, listing, now))
      .sort((a, b) => toMillis(a.startsAt) - toMillis(b.startsAt))[0]
    if (match === undefined) continue
    const when = formatWhen(toMillis(match.startsAt), now, FIXTURE_TIME_ZONE)
    publish({
      kind: "match",
      message: `Found a match for "${watch.rule.summary}": ${match.title} at ${match.merchantName}, ${when}, ${match.pointsPrice === 0 ? "free" : points(match.pointsPrice)}.`,
      listingId: match.id,
      watchId: watch.id
    })
    if (!watch.rule.autoHold) continue
    try {
      const held = hold({ listingId: match.id, watchId: watch.id, quantity: watch.rule.partySize })
      patchWatch(watch.id, { status: "fulfilled", fulfilledOrderId: held.order.id })
    } catch {
    }
  }

  for (const pending of getState().pendingScans.filter((entry) => entry.dueAt <= now)) {
    setState((state) => ({
      ...state,
      pendingScans: state.pendingScans.filter((entry) => entry !== pending)
    }))
    const state = getState()
    const source = state.sources.find((candidate) => candidate.name === pending.source)
    if (source === undefined) continue
    const isEventbrite = source.name === "eventbrite"
    const extras = state.listings.filter((listing) => listing.merchantName === "Gouge & Brayer").length
    const found = isEventbrite ? 15 + extras : source.name === "luma" ? 6 : 4
    setState((current) => ({
      ...current,
      sources: current.sources.map((candidate) =>
        candidate.name === source.name ? { ...candidate, lastScanAt: at(now), lastFound: found, lastError: null } : candidate
      )
    }))
    if (isEventbrite && extras < 2) {
      const added = scoutedExtra(now, extras)
      setState((current) => ({ ...current, listings: [...current.listings, added] }))
      publish({ kind: "scan", message: `${sourceTitle(source.name)}: found ${found} sessions, 1 new` })
      publish({
        kind: "listing",
        message: `New on Open Seats: ${added.title} at ${added.merchantName}, ${added.discountPct}% off`,
        listingId: added.id
      })
    } else {
      publish({ kind: "scan", message: `${sourceTitle(source.name)}: found ${found} sessions, none new` })
    }
  }
}

let ticker: number | null = null

const subscribe = (subscription: ActivitySubscription): () => void => {
  subscribers.add(subscription)
  subscription.onStatus?.("live")
  if (ticker === null) ticker = window.setInterval(advance, 1000)
  return () => {
    subscribers.delete(subscription)
    if (subscribers.size === 0 && ticker !== null) {
      window.clearInterval(ticker)
      ticker = null
    }
  }
}

const feed = (query: ListingQuery): ReadonlyArray<Listing> => {
  const now = nowMs()
  const text = query.q?.trim().toLowerCase() ?? ""
  const after = query.startsAfter === undefined ? now : toMillis(query.startsAfter)
  const before = query.startsBefore === undefined ? Number.POSITIVE_INFINITY : toMillis(query.startsBefore)
  return getState()
    .listings.filter((listing) => {
      const start = toMillis(listing.startsAt)
      if (listing.status !== "open" && listing.status !== "sold_out") return false
      if (start < Math.max(after, now) || start > before) return false
      if (query.category !== undefined && listing.category !== query.category) return false
      if (query.neighborhood !== undefined && listing.neighborhood !== query.neighborhood) return false
      if (query.maxPoints !== undefined && listing.pointsPrice > query.maxPoints) return false
      if (text.length > 0 && !`${listing.title} ${listing.merchantName} ${listing.description}`.toLowerCase().includes(text)) {
        return false
      }
      return true
    })
    .sort((a, b) => toMillis(a.startsAt) - toMillis(b.startsAt))
    .slice(0, query.limit ?? 200)
}

const createWatch = (text: string): Watch => {
  const state = getState()
  const now = nowMs()
  const parsed = parseIntent(text, {
    now,
    timeZone: FIXTURE_TIME_ZONE,
    homeNeighborhood: state.member.homeNeighborhood,
    knownNeighborhoods: [...new Set(state.listings.map((listing) => listing.neighborhood))]
  })
  if (!parsed.ok) throw new ApiError(new IntentError({ message: parsed.message }))
  return saveWatch(text, parsed.rule)
}

const saveWatch = (text: string, rule: WatchRule): Watch => {
  const state = getState()
  const now = nowMs()
  const watch: Watch = {
    id: WatchId.make(uuid()),
    memberId: FIXTURE_MEMBER_ID,
    prompt: text.trim(),
    rule,
    status: "active",
    fulfilledOrderId: null,
    createdAt: at(now),
    updatedAt: at(now)
  }
  setState((current) => ({
    ...current,
    watches: [...current.watches, watch],
    pendingMatches: [...current.pendingMatches, { watchId: watch.id, dueAt: now + MATCH_SECONDS * 1000 }]
  }))
  publish({
    kind: "watch",
    message: `Watching for: ${watch.rule.summary}${watch.rule.autoHold ? ". I'll hold the first match and send you a pay link." : ""}`,
    watchId: watch.id
  })
  return watch
}

const chat = (messages: ReadonlyArray<ChatMessage>): ConciergeReply => {
  const last = [...messages].reverse().find((message) => message.role === "user")
  const question = listingQuestion(last?.content ?? "")
  const text = (question?.text ?? last?.content ?? "").toLowerCase()
  const now = nowMs()
  const state = getState()
  if (text.trim() === DATE_NIGHT_PROMPT.toLowerCase()) {
    return dateNightIdeas(feed({}), state.member, at(now), DateTime.zoneMakeNamedUnsafe(FIXTURE_TIME_ZONE))
  }
  const selected = question ? state.listings.find(l => l.id === question.id) : undefined
  if (question) {
    if (!selected) return missingListing
    if (question.kind === "cheaper") return cheaperAlternatives(selected, feed({}), state.member.preferences?.partySize ?? 1)
    if (question.kind === "describe") return listingDescription(selected)
    if (question.kind === "nextWeek" || question.kind === "similar") {
      const rule = listingWatch(selected, question.kind, at(now), DateTime.zoneMakeNamedUnsafe(FIXTURE_TIME_ZONE))
      return watchConfirmation(saveWatch(rule.summary, rule))
    }
  }
  if (last?.content.trim() === BILT_CASH_PROMPT) {
    if (!state.bilt.connected) return connectForCash
    const balance = state.profile?.biltCashCents ?? null
    return cashSuggestions(
      balance,
      feed({}),
      state.member.preferences?.partySize ?? 1,
      expiringCashFor(balance, now, FIXTURE_TIME_ZONE)
    )
  }
  if (/^book a soulcycle class[.!]?$/i.test(text.trim())) {
    const classes = feed({ q: "SoulCycle" }).filter(l => l.status === "open" && l.seatsLeft !== 0).slice(0, 3)
    if (!classes.length) return { reply: "There are no open SoulCycle classes right now. No seats were held.", actions: [] }
    return {
      reply: "Which SoulCycle class would you like to hold?",
      actions: [{ kind: "listings", listingIds: classes.map(l => l.id), orderId: null, watchId: null }]
    }
  }
  const categories = categoriesIn(text)
  const wantsTonight = /tonight|today|this evening|right now/.test(text)
  const window = whenWindow(wantsTonight ? "tonight" : "any", now, FIXTURE_TIME_ZONE)
  const candidates = feed({
    startsAfter: window.startsAfter,
    ...(window.startsBefore === null ? {} : { startsBefore: window.startsBefore })
  }).filter(
    (listing) => listing.status === "open" && (categories.length === 0 || categories.includes(listing.category))
  )

  if (/\b(book|hold|reserve|grab|get me)\b/.test(text) && !/\b(if|when|free|let me know)\b/.test(text)) {
    const pick = selected ?? candidates[0]
    if (pick === undefined) {
      return {
        reply: "Nothing with open seats fits that right now. Tell me when you're free and I'll watch for one.",
        actions: [{ kind: "info", listingIds: [], watchId: null, orderId: null }]
      }
    }
    const quantity = Number(text.match(/\b(\d+) seats?\b/)?.[1] ?? 1)
    if (quantity < 1 || quantity > 8) return { reply: "Choose between 1 and 8 seats.", actions: [] }
    if (pick.status !== "open" || (pick.seatsLeft !== null && pick.seatsLeft < quantity)) {
      return { reply: `There aren’t enough seats left for that hold at ${pick.title}. Nothing was held.`, actions: [] }
    }
    const held = hold({ listingId: pick.id, quantity })
    return {
      reply: `I'm holding ${quantity === 1 ? "one seat" : quantity + " seats"} at ${pick.title} (${formatWhen(toMillis(pick.startsAt), now, FIXTURE_TIME_ZONE)}) for ${FIXTURE_HOLD_MINUTES} minutes. Nothing has been charged.`,
      actions: [{ kind: "order_held", listingIds: [pick.id], watchId: null, orderId: held.order.id }]
    }
  }

  if (/\b(free|watch|let me know|keep an eye|tell me|notify)\b/.test(text)) {
    const parsed = parseIntent(text, {
      now,
      timeZone: FIXTURE_TIME_ZONE,
      homeNeighborhood: state.member.homeNeighborhood,
      knownNeighborhoods: [...new Set(state.listings.map((listing) => listing.neighborhood))]
    })
    if (parsed.ok) {
      const watch = createWatch(question?.text ?? last?.content ?? text)
      return {
        reply: `I'll keep watch: ${watch.rule.summary}. ${watch.rule.autoHold ? "When something fits I'll hold it and send you a pay link." : "I'll tell you as soon as something fits."}`,
        actions: [{ kind: "watch_created", listingIds: [], watchId: watch.id, orderId: null }]
      }
    }
  }

  if (candidates.length > 0 && (categories.length > 0 || wantsTonight || /what|show|find|any|recommend|suggest|something/.test(text))) {
    const picks = candidates.slice(0, 3)
    const lead =
      categories.length > 0
        ? `Here ${picks.length === 1 ? "is one" : `are ${picks.length}`} with open seats${wantsTonight ? " tonight" : ""}:`
        : `Here's what's closest to starting${wantsTonight ? " tonight" : ""}:`
    return {
      reply: `${lead} ${picks.map((listing) => `${listing.title} (${listing.pointsPrice === 0 ? "free" : points(listing.pointsPrice)}${listing.seatsLeft === null ? "" : `, ${seatsLeft(listing.seatsLeft)}`})`).join("; ")}. Say "book the first one" and I'll hold it.`,
      actions: [{ kind: "listings", listingIds: picks.map((listing) => listing.id), watchId: null, orderId: null }]
    }
  }

  return {
    reply:
      "I can look for open seats, hold one for you, or keep watch for a time you're free. Try \"anything artsy tonight?\" or \"I'm free Thursday after 6, book me a pottery class\".",
    actions: [{ kind: "info", listingIds: [], watchId: null, orderId: null }]
  }
}

const connect = (): BiltConnection => {
  const now = nowMs()
  const next = setState((state) => ({
    ...state,
    bilt: {
      connected: true,
      accessTokenExpiresAt: at(now + 15 * 60_000),
      refreshTokenExpiresAt: at(now + 5 * 24 * 3_600_000),
      toolCount: 31
    },
    profile: {
      displayName: state.member.displayName,
      pointsBalance: 48_210,
      statusTier: "Gold",
      biltCashCents: 3500,
      homeNeighborhood: "Murray Hill",
      homeCity: "New York",
      fetchedAt: at(now)
    }
  }))
  publish({ kind: "bilt", message: "Connected your Bilt account and read your profile: 48,210 points, Gold" })
  return next.bilt
}

const fixturesApi: OpenSeatsApi = {
  system: {
    config: () => respond(() => config, 60)
  },
  listings: {
    list: (query: ListingQuery = {}) => respond(() => feed(query)),
    get: (id) => respond(() => findListing(getState(), id))
  },
  me: {
    get: () =>
      respond(() => {
        const state = getState()
        return { member: state.member, bilt: state.bilt, profile: state.profile }
      }, 120),
    update: (payload: MemberUpdate) =>
      respond(() => {
        const next = setState((state) => ({
          ...state,
          member: {
            ...state.member,
            ...(payload.displayName === undefined ? {} : { displayName: payload.displayName }),
            ...(payload.email === undefined ? {} : { email: payload.email }),
            ...(payload.phone === undefined ? {} : { phone: payload.phone }),
            ...(payload.homeNeighborhood === undefined ? {} : { homeNeighborhood: payload.homeNeighborhood }),
            ...(payload.interests === undefined ? {} : { interests: payload.interests }),
            saved: payload.saved ?? state.member.saved,
            ...(payload.preferences === undefined ? {} : { preferences: payload.preferences }),
            updatedAt: at(nowMs())
          }
        }))
        return next.member
      }, 350)
  },
  bilt: {
    signIn: () =>
      respond(() => {
        connect()
        return { authorizationUrl: `${window.location.origin}/account?bilt=connected` }
      }, 400),
    complete: (redirectUrl) =>
      respond(() => {
        if (!/[?&]code=[^&]+/.test(redirectUrl)) {
          throw new ApiError(new BiltAuthError({ message: "that address has no sign-in code in it." }))
        }
        return connect()
      }, 600),
    disconnect: () =>
      respond(() => {
        const next = setState((state) => ({
          ...state,
          bilt: { connected: false, accessTokenExpiresAt: null, refreshTokenExpiresAt: null, toolCount: null },
          profile: null
        }))
        publish({ kind: "bilt", message: "Disconnected your Bilt account" })
        return next.bilt
      }, 300),
    tools: () =>
      respond(() => [
        { name: "get_member_profile", description: "Read the member's profile, tier and points balance", mutates: false },
        { name: "search_dining", description: "Find neighbourhood dining partners", mutates: false },
        { name: "make_reservation", description: "Book a table at a dining partner", mutates: true }
      ]),
    refreshProfile: () =>
      respond(() => {
        const state = getState()
        const profile = state.profile ?? {
          displayName: state.member.displayName,
          pointsBalance: 48_210,
          statusTier: "Gold",
          biltCashCents: 3500,
          homeNeighborhood: "Murray Hill",
          homeCity: "New York",
          fetchedAt: at(nowMs())
        }
        const refreshed = { ...profile, fetchedAt: at(nowMs()) }
        setState((current) => ({ ...current, profile: refreshed }))
        publish({ kind: "bilt", message: `Read your Bilt profile: ${points(refreshed.pointsBalance ?? 0).replace(" pts", " points")}, ${refreshed.statusTier ?? "member"}` })
        return refreshed
      }, 900)
  },
  watches: {
    list: () => respond(() => [...getState().watches].reverse()),
    create: (text) => respond(() => createWatch(text), 1100),
    setAutoHold: (id, autoHold) => respond(() => {
      const watch = findWatch(getState(), id)
      return patchWatch(id, { rule: { ...watch.rule, autoHold } })
    }),
    pause: (id) =>
      respond(() => {
        findWatch(getState(), id)
        return patchWatch(id, { status: "paused" })
      }),
    resume: (id) =>
      respond(() => {
        findWatch(getState(), id)
        setState((state) => ({
          ...state,
          pendingMatches: [...state.pendingMatches, { watchId: id, dueAt: nowMs() + MATCH_SECONDS * 1000 }]
        }))
        return patchWatch(id, { status: "active" })
      }),
    cancel: (id) =>
      respond(() => {
        findWatch(getState(), id)
        return patchWatch(id, { status: "cancelled" })
      })
  },
  orders: {
    list: () =>
      respond(() => {
        const state = getState()
        return [...state.orders].reverse().map((order) => viewOf(state, order))
      }),
    get: (id) =>
      respond(() => {
        const state = getState()
        return viewOf(state, findOrder(state, id))
      }, 140),
    hold: (payload) => respond(() => hold(payload), 500),
    checkout: (id, returnOrigin) =>
      respond(() => {
        const state = getState()
        const order = findOrder(state, id)
        if (order.status !== "held" && order.status !== "checkout_open") throw invalidState(order, "be paid for")
        if (order.amountCents === 0) throw invalidState(order, "go through checkout because it is free")
        const listing = findListing(state, order.listingId)
        const updated = patchOrder(id, { status: "checkout_open", checkoutSessionId: `cs_fixture_${id.slice(0, 8)}` })
        publish({
          kind: "checkout",
          message: `Opened Bilt Checkout for ${listing.title}: ${points(order.pointsPrice)}`,
          orderId: id,
          listingId: listing.id,
          data: { orderUrl: orderUrl(id) }
        })
        const launch = new URL("/fixtures/bilt-checkout", window.location.origin)
        launch.searchParams.set("order", id)
        launch.searchParams.set("return", returnOrigin)
        return { order: updated, launchUrl: launch.href, launchExpiresAt: at(nowMs() + 5 * 60_000) }
      }, 600),
    confirm: (id) =>
      respond(() => {
        const state = getState()
        const order = findOrder(state, id)
        const listing = findListing(state, order.listingId)
        if (order.status === "paid" || order.status === "booking" || order.status === "confirmed") {
          return viewOf(state, order)
        }
        if (order.status !== "held" && order.status !== "checkout_open") throw invalidState(order, "be confirmed")
        const free = order.amountCents === 0
        if (!free) {
          const paid = state.paidCheckouts.find((entry) => entry.orderId === id)
          if (paid === undefined) {
            throw new ApiError(new PaymentNotCompleted({ orderId: id, sessionStatus: order.status === "held" ? "NOT_STARTED" : "OPEN" }))
          }
          if (nowMs() - paid.paidAt < 2500) {
            throw new ApiError(new PaymentNotCompleted({ orderId: id, sessionStatus: "PROCESSING" }))
          }
        }
        const updated = patchOrder(id, {
          status: "paid",
          checkoutPaymentId: free ? null : `pay_fixture_${id.slice(0, 8)}`
        })
        publish({
          kind: "payment",
          message: free
            ? `Confirmed your free seat for ${listing.title}`
            : `Bilt Checkout (staging) reports the payment for ${listing.title} as complete: ${points(order.pointsPrice)}`,
          orderId: id,
          listingId: listing.id,
          data: { orderUrl: orderUrl(id) }
        })
        startBooking(updated, 1)
        return viewOf(getState(), updated)
      }, 500),
    cancel: (id) =>
      respond(() => {
        const state = getState()
        const order = findOrder(state, id)
        if (order.status !== "held" && order.status !== "checkout_open") throw invalidState(order, "be cancelled")
        const updated = patchOrder(id, { status: "cancelled" })
        releaseSeats(findListing(state, order.listingId), order.quantity)
        if (order.watchId !== null) {
          const watch = getState().watches.find((candidate) => candidate.id === order.watchId)
          if (watch !== undefined && watch.status === "fulfilled") patchWatch(watch.id, { status: "active", fulfilledOrderId: null })
        }
        return viewOf(getState(), updated)
      }, 350),
    retryBooking: (id) =>
      respond(() => {
        const state = getState()
        const order = findOrder(state, id)
        if (order.status !== "needs_attention") throw invalidState(order, "be retried")
        const updated = patchOrder(id, { status: "paid", failureReason: null })
        startBooking(updated, 2)
        return viewOf(getState(), updated)
      }, 400)
  },
  agent: {
    chat: (messages) => respond(() => chat(messages), 1300)
  },
  activity: {
    recent: (limit) => respond(() => [...getState().activity].reverse().slice(0, limit ?? 50), 160),
    subscribe
  },
  merchant: {
    listings: () =>
      respond(() =>
        getState()
          .listings.filter((listing) => listing.source === "partner")
          .sort((a, b) => toMillis(a.startsAt) - toMillis(b.startsAt))
      ),
    release: (payload: MerchantRelease) =>
      respond(() => {
        const now = nowMs()
        const quote = priceListing(now, payload)
        const id = ListingId.make(uuid())
        const listing: Listing = {
          id,
          source: "partner",
          sourceName: "partner",
          sourceKey: `partner:${id}`,
          sourceUrl: null,
          bookingUrl: null,
          bookingKind: "partner_direct",
          merchantName: payload.merchantName,
          title: payload.title,
          description: payload.description,
          category: payload.category,
          tags: [],
          imageUrl: payload.imageUrl ?? null,
          neighborhood: payload.neighborhood,
          address: payload.address ?? null,
          startsAt: payload.startsAt,
          endsAt: payload.endsAt ?? null,
          capacity: payload.capacity,
          seatsLeft: payload.seatsLeft,
          listPriceCents: payload.listPriceCents,
          openSeatPriceCents: quote.openSeatPriceCents,
          pointsPrice: quote.pointsPrice,
          discountPct: quote.discountPct,
          status: "open",
          lastSeenAt: at(now),
          createdAt: at(now),
          updatedAt: at(now)
        }
        setState((state) => ({ ...state, listings: [...state.listings, listing] }))
        publish({
          kind: "listing",
          message: `${listing.merchantName} released ${listing.seatsLeft === 1 ? "1 seat" : `${listing.seatsLeft ?? 0} seats`} for ${listing.title}`,
          listingId: id
        })
        return listing
      }, 600),
    updateListing: (id, payload: ListingPatch) =>
      respond(() => {
        const listing = findListing(getState(), id)
        const seats = payload.seatsLeft ?? listing.seatsLeft
        const status = payload.status ?? (seats === 0 ? "sold_out" : listing.status === "sold_out" ? "open" : listing.status)
        return patchListing(id, { seatsLeft: seats, status })
      }, 300),
    sources: () => respond(() => getState().sources),
    scan: (source) =>
      respond(() => {
        const state = getState()
        const names = source === undefined ? state.sources.map((candidate) => candidate.name) : [source]
        names.forEach((name, index) => {
          setState((current) => ({
            ...current,
            pendingScans: [...current.pendingScans, { source: name, dueAt: nowMs() + (SCAN_SECONDS + index * 1.5) * 1000 }]
          }))
          publish({ kind: "scan", message: `Scanning ${sourceTitle(name)} with String for sessions that still have seats` })
        })
        return { started: true }
      }, 250)
  },
  files: {
    url: (path) => {
      const orderId = path.replace(/^fixture\//, "").replace(/\.svg$/, "")
      const state = getState()
      const order = state.orders.find((candidate) => candidate.id === orderId)
      const listing = order === undefined ? undefined : state.listings.find((candidate) => candidate.id === order.listingId)
      const wine = state.listings.find((candidate) => candidate.title === "Natural Wine 101")
      const shown = listing ?? wine
      return screenshotDataUrl({
        title: shown?.title ?? "Event registration",
        merchant: shown?.merchantName ?? "Organiser",
        payment: shown?.bookingKind === "paid_ticket"
      })
    }
  }
}

export const makeFixturesApi = (): OpenSeatsApi => {
  getState()
  return fixturesApi
}

export const fixtureControls = {
  payCheckout: (orderId: OrderId): void => {
    setState((state) => ({
      ...state,
      paidCheckouts: [...state.paidCheckouts.filter((entry) => entry.orderId !== orderId), { orderId, paidAt: nowMs() }]
    }))
  },
  orderSummary: (orderId: OrderId): OrderView | null => {
    const state = getState()
    const order = state.orders.find((candidate) => candidate.id === orderId)
    return order === undefined ? null : viewOf(state, order)
  },
  reset: (): void => {
    resetState()
  }
}
