/**
 * The concierge's tools: their definitions for Claude and their
 * implementations over the Marketplace and BiltMember contracts.
 *
 * Every tool returns a `ToolOutcome`: compact JSON text for Claude, whether it
 * is an error, and the `ConciergeAction`s the web app turns into cards. Domain
 * errors become error results so Claude can explain them to the member; they
 * never fail the chat. Dates and times cross this boundary only in the
 * member's local form and are converted here.
 */
import type Anthropic from "@anthropic-ai/sdk"
import { DateTime, Effect, Option, Schema } from "effect"
import {
  Category,
  type ConciergeAction,
  type Listing,
  ListingId,
  type OrderStatus,
  type Watch
} from "@open-seats/domain"
import type { BiltMember } from "../bilt/BiltMember.ts"
import type { Marketplace, OrderWithListing } from "../core/Marketplace.ts"
import {
  addDays,
  compareLocalDates,
  formatClock,
  formatLocalDateTime,
  type LocalDate,
  localToUtc,
  type MinuteOfDay,
  parseLocalDate,
  parseMinuteOfDay,
  toLocal
} from "./LocalTime.ts"
import { describeWindows } from "./WatchIntent.ts"

// ---- outcome ---------------------------------------------------------------

export interface ToolOutcome {
  /** The `tool_result` content: JSON for a result, a sentence for an error. */
  readonly content: string
  readonly isError: boolean
  readonly actions: ReadonlyArray<ConciergeAction>
  /**
   * For tools that changed something: what the member must be told, in a
   * sentence the concierge can fall back on if Claude's reply leaves it out.
   */
  readonly receipt: Option.Option<Receipt>
}

export interface Receipt {
  readonly kind: "order_held" | "watch_created"
  readonly sentence: string
  /** The held-until clock time ("7:42 PM") for a hold. */
  readonly heldUntil: string | null
}

const ok = (
  value: unknown,
  actions: ReadonlyArray<ConciergeAction> = [],
  receipt: Option.Option<Receipt> = Option.none()
): ToolOutcome => ({ content: JSON.stringify(value), isError: false, actions, receipt })

const failed = (message: string): ToolOutcome => ({
  content: message,
  isError: true,
  actions: [],
  receipt: Option.none()
})

const info = (overrides: Partial<Omit<ConciergeAction, "kind">> = {}): ConciergeAction => ({
  kind: "info",
  listingIds: [],
  watchId: null,
  orderId: null,
  ...overrides
})

// ---- definitions for Claude -------------------------------------------------
// `strict: true` makes Claude's input follow the schema, which strict mode
// requires to be closed with `additionalProperties: false`.

const SEARCH_DEFAULT_LIMIT = 6
const SEARCH_MAX_LIMIT = 12
/** How many listings we read from the marketplace before the local-time filter. */
const SEARCH_FETCH_LIMIT = 50
const MAX_SEATS_PER_HOLD = 8
const MAX_ROWS = 10

export const conciergeTools: Array<Anthropic.Tool> = [
  {
    name: "search_open_seats",
    description:
      "Search the open seats that have not started yet, soonest first. Call this whenever the member asks what is available, and before recommending or holding anything: listing ids from earlier turns are not kept. Every filter is optional; with none it returns the next sessions coming up. Dates and times are the member's local ones.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Words to look for in the title, merchant or description, e.g. \"wheel throwing\", \"salsa\""
        },
        category: { type: "string", enum: [...Category.literals] },
        neighborhood: { type: "string", description: "A neighbourhood name, e.g. \"Williamsburg\"" },
        date_from: {
          type: "string",
          description: "First local date to include, YYYY-MM-DD. For a single day pass the same date in date_to."
        },
        date_to: {
          type: "string",
          description: "Last local date to include, YYYY-MM-DD. Without it the search runs on from date_from."
        },
        time_from: {
          type: "string",
          description: "Earliest local start time on each day, 24-hour HH:mm, e.g. \"17:00\" for evenings"
        },
        time_to: { type: "string", description: "Latest local start time on each day, 24-hour HH:mm" },
        max_points: { type: "integer", description: "Highest price in Bilt points per seat" },
        limit: { type: "integer", description: `How many to return (default ${SEARCH_DEFAULT_LIMIT}, at most ${SEARCH_MAX_LIMIT})` }
      },
      additionalProperties: false
    }
  },
  {
    name: "hold_seat",
    description:
      "Hold seats on one listing for the member for a few minutes so they can pay. Call it only when the member has clearly asked to hold, book, grab or reserve that specific listing. It does not pay and does not book: afterwards tell the member the seat is held until the heldUntil time and that they pay with one tap from the order page.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        listing_id: { type: "string", description: "The id of a listing returned by search_open_seats in this turn" },
        quantity: { type: "integer", description: "Seats to hold, counting the member (default 1)" }
      },
      required: ["listing_id"],
      additionalProperties: false
    }
  },
  {
    name: "create_watch",
    description:
      "Set up a watch: a standing instruction that keeps looking for a seat that fits when the member is free and what they like, and either tells them or holds it for them. Call it when the member asks to be told about or booked into something that may come up, or agrees to a watch after a search found nothing. Open Seats parses the sentence itself, so pass the request in the member's own words.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        request: {
          type: "string",
          description:
            "One or two sentences in the member's words with the day, the hours, what they like, any place, budget or party size, and whether to book it or just let them know. Example: \"I am free Thursday night between 5 and 9 and want something artsy; if a pottery or tufting class comes up, book it for me.\""
        }
      },
      required: ["request"],
      additionalProperties: false
    }
  },
  {
    name: "list_watches",
    description: "List the member's watches and their status. Call it when they ask what you are watching or looking out for.",
    strict: true,
    input_schema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "list_orders",
    description:
      "List the member's orders, newest first: held seats waiting for payment, paid orders and bookings. Call it when they ask about a hold, a payment or a booking. Statuses: held and checkout_open are reserved but not paid; paid is paid and waiting to be booked; booking is being booked now; confirmed is booked; needs_attention is paid but the booking did not go through; expired, cancelled and refunded are closed.",
    strict: true,
    input_schema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "get_bilt_account",
    description:
      "Read the member's Bilt account: points balance, status tier, Bilt Cash and home neighbourhood. Call it when they ask about their points or whether they can afford a seat. It only reads. If Bilt is not connected it says so.",
    strict: true,
    input_schema: { type: "object", properties: {}, additionalProperties: false }
  }
]

// ---- inputs (what Claude sends) ---------------------------------------------

const optionalString = Schema.optionalKey(Schema.NullOr(Schema.String))
const optionalNumber = Schema.optionalKey(Schema.NullOr(Schema.Finite))

const SearchInput = Schema.Struct({
  query: optionalString,
  category: Schema.optionalKey(Schema.NullOr(Category)),
  neighborhood: optionalString,
  date_from: optionalString,
  date_to: optionalString,
  time_from: optionalString,
  time_to: optionalString,
  max_points: optionalNumber,
  limit: optionalNumber
})

const HoldInput = Schema.Struct({
  listing_id: Schema.String,
  quantity: optionalNumber
})

const WatchInput = Schema.Struct({ request: Schema.String })

const decodeInput = <S extends Schema.Top>(schema: S, input: unknown) =>
  Schema.decodeUnknownEffect(schema)(input).pipe(
    Effect.mapError((error) => failed(`The tool input was not valid: ${error.message}`))
  )

// ---- rows (what Claude reads) ------------------------------------------------

/** "$18", "$18.50", "free". */
export const formatDollars = (cents: number): string => {
  if (cents <= 0) return "free"
  const dollars = Math.floor(cents / 100)
  const rest = cents % 100
  return rest === 0 ? `$${dollars}` : `$${dollars}.${String(rest).padStart(2, "0")}`
}

const listingRow = (listing: Listing, zone: DateTime.TimeZone) => ({
  id: listing.id,
  title: listing.title,
  merchant: listing.merchantName,
  category: listing.category,
  starts: formatLocalDateTime(listing.startsAt, zone),
  neighborhood: listing.neighborhood,
  points: listing.pointsPrice,
  price: formatDollars(listing.openSeatPriceCents),
  listPrice: formatDollars(listing.listPriceCents),
  discountPct: listing.discountPct,
  seatsLeft: listing.seatsLeft,
  source: listing.source
})

const AWAITING_PAYMENT: ReadonlyArray<OrderStatus> = ["held", "checkout_open"]

/** "7:42 PM" when it is today for the member, otherwise "Thu Dec 17, 7:42 PM". */
const formatDeadline = (instant: DateTime.Utc, now: DateTime.Utc, zone: DateTime.TimeZone): string => {
  const local = toLocal(instant, zone)
  return compareLocalDates(local.date, toLocal(now, zone).date) === 0
    ? formatClock(local.minuteOfDay)
    : formatLocalDateTime(instant, zone)
}

const orderRow = (held: OrderWithListing, now: DateTime.Utc, zone: DateTime.TimeZone) => {
  const { listing, order } = held
  return {
    orderId: order.id,
    status: order.status,
    title: listing.title,
    merchant: listing.merchantName,
    starts: formatLocalDateTime(listing.startsAt, zone),
    neighborhood: listing.neighborhood,
    source: listing.source,
    seats: order.quantity,
    points: order.pointsPrice,
    amount: formatDollars(order.amountCents),
    heldUntil: AWAITING_PAYMENT.includes(order.status) ? formatDeadline(order.holdExpiresAt, now, zone) : null,
    paid: !["held", "checkout_open", "expired", "cancelled"].includes(order.status),
    booking: order.booking === null
      ? null
      : {
        mode: order.booking.mode,
        outcome: order.booking.outcome,
        summary: order.booking.summary,
        confirmationCode: order.booking.confirmationCode
      },
    problem: order.failureReason
  }
}

const watchRow = (watch: Watch, zone: DateTime.TimeZone) => ({
  watchId: watch.id,
  status: watch.status,
  summary: watch.rule.summary,
  request: watch.prompt,
  when: describeWindows(watch.rule.windows, zone),
  categories: watch.rule.categories,
  keywords: watch.rule.keywords,
  neighborhoods: watch.rule.neighborhoods,
  maxPoints: watch.rule.maxPoints,
  seats: watch.rule.partySize,
  onMatch: watch.rule.autoHold ? "holds the seat and sends a checkout link" : "tells the member",
  heldOrderId: watch.fulfilledOrderId
})

const heldReceipt = (held: OrderWithListing, now: DateTime.Utc, zone: DateTime.TimeZone): Receipt => {
  const heldUntil = formatDeadline(held.order.holdExpiresAt, now, zone)
  const seats = held.order.quantity === 1 ? "Your seat" : `Your ${held.order.quantity} seats`
  return {
    kind: "order_held",
    heldUntil,
    sentence:
      `${seats} for ${held.listing.title} ${held.order.quantity === 1 ? "is" : "are"} held until ${heldUntil}. Pay with one tap from the order page; nothing is charged or booked until you do.`
  }
}

const heldAction = (held: OrderWithListing): ConciergeAction => ({
  kind: "order_held",
  listingIds: [held.listing.id],
  watchId: held.order.watchId,
  orderId: held.order.id
})

const NOT_PAID_NOTE =
  "Held, not paid and not booked. The member pays with one tap from the order page (the order card under your reply). The hold is released at heldUntil if they do not."

// ---- the tools ---------------------------------------------------------------

export interface ToolContext {
  readonly marketplace: Marketplace["Service"]
  readonly bilt: BiltMember["Service"]
  readonly zone: DateTime.TimeZone
}

/** Runs one tool call. Never fails: every problem is an error outcome for Claude to read. */
export const runTool = (
  context: ToolContext,
  name: string,
  input: unknown
): Effect.Effect<ToolOutcome> => {
  switch (name) {
    case "search_open_seats":
      return searchOpenSeats(context, input)
    case "hold_seat":
      return holdSeat(context, input)
    case "create_watch":
      return createWatch(context, input)
    case "list_watches":
      return listWatches(context)
    case "list_orders":
      return listOrders(context)
    case "get_bilt_account":
      return getBiltAccount(context)
    default:
      return Effect.succeed(failed(`There is no tool named "${name}".`))
  }
}

const present = (value: string | null | undefined): Option.Option<string> =>
  Option.fromNullishOr(value).pipe(Option.map((text) => text.trim()), Option.filter((text) => text.length > 0))

/** A field Claude may leave out; when it is there it has to parse. */
const parseOptional = <A>(
  field: string,
  shape: string,
  value: string | null | undefined,
  parse: (text: string) => Option.Option<A>
): Effect.Effect<Option.Option<A>, ToolOutcome> =>
  Option.match(present(value), {
    onNone: () => Effect.succeed(Option.none()),
    onSome: (text) =>
      Option.match(parse(text), {
        onNone: () => Effect.fail(failed(`${field} must be ${shape}, got "${text}".`)),
        onSome: (parsed) => Effect.succeed(Option.some(parsed))
      })
  })

const searchOpenSeats = Effect.fn("Concierge.searchOpenSeats")(
  function*(context: ToolContext, raw: unknown): Effect.fn.Return<ToolOutcome, ToolOutcome> {
    const input = yield* decodeInput(SearchInput, raw)
    const { marketplace, zone } = context
    const now = yield* DateTime.now

    const dateFrom = yield* parseOptional("date_from", "a date like 2026-12-17", input.date_from, parseLocalDate)
    const dateTo = yield* parseOptional("date_to", "a date like 2026-12-17", input.date_to, parseLocalDate)
    const timeFrom = yield* parseOptional("time_from", "a 24-hour time like 17:00", input.time_from, parseMinuteOfDay)
    const timeTo = yield* parseOptional("time_to", "a 24-hour time like 21:00", input.time_to, parseMinuteOfDay)

    // A date range is whole local days; the hours are applied to each day below.
    const firstDay: Option.Option<LocalDate> = Option.isSome(dateFrom)
      ? dateFrom
      : Option.map(dateTo, () => toLocal(now, zone).date)
    if (Option.isSome(firstDay) && Option.isSome(dateTo) && compareLocalDates(dateTo.value, firstDay.value) < 0) {
      return failed("date_to is before date_from.")
    }
    const startsAfter = Option.flatMap(firstDay, (date) => localToUtc(date, 0, zone))
    // A time range past midnight ("21:00" to "01:00") reaches into the day after date_to.
    const pastMidnight = Option.isSome(timeFrom) && Option.isSome(timeTo) && timeTo.value < timeFrom.value
    const startsBefore = Option.flatMap(dateTo, (date) => localToUtc(addDays(date, pastMidnight ? 2 : 1), 0, zone))

    const limit = Math.min(
      SEARCH_MAX_LIMIT,
      Math.max(1, Math.round(input.limit ?? SEARCH_DEFAULT_LIMIT))
    )
    const query = present(input.query)
    const neighborhood = present(input.neighborhood)
    const maxPoints = Option.fromNullishOr(input.max_points).pipe(Option.map(Math.round))

    const found = yield* marketplace.searchListings({
      ...(Option.isSome(query) ? { q: query.value } : {}),
      ...(input.category !== undefined && input.category !== null ? { category: input.category } : {}),
      ...(Option.isSome(neighborhood) ? { neighborhood: neighborhood.value } : {}),
      // One second of slack on each side: the exact bounds are applied to local times below.
      ...(Option.isSome(startsAfter) ? { startsAfter: DateTime.subtract(startsAfter.value, { seconds: 1 }) } : {}),
      ...(Option.isSome(startsBefore) ? { startsBefore: DateTime.add(startsBefore.value, { seconds: 1 }) } : {}),
      ...(Option.isSome(maxPoints) ? { maxPoints: maxPoints.value } : {}),
      limit: SEARCH_FETCH_LIMIT
    })

    const inHours = (minute: MinuteOfDay): boolean => {
      const from = Option.getOrElse(timeFrom, () => 0)
      const to = Option.getOrElse(timeTo, () => 1440)
      return to < from ? minute >= from || minute <= to : minute >= from && minute <= to
    }
    const matching = found.filter((listing) => {
      const local = toLocal(listing.startsAt, zone)
      // After midnight in a range like 21:00–01:00 belongs to the evening before.
      const day = pastMidnight && Option.isSome(timeFrom) && local.minuteOfDay < timeFrom.value
        ? addDays(local.date, -1)
        : local.date
      return inHours(local.minuteOfDay) &&
        Option.match(firstDay, { onNone: () => true, onSome: (first) => compareLocalDates(day, first) >= 0 }) &&
        Option.match(dateTo, { onNone: () => true, onSome: (last) => compareLocalDates(day, last) <= 0 })
    })
    const shown = matching.slice(0, limit)

    return ok(
      {
        count: shown.length,
        more: matching.length - shown.length,
        listings: shown.map((listing) => listingRow(listing, zone)),
        ...(shown.length === 0 ? { note: "No open seats match. Offer to widen the search or to set up a watch." } : {})
      },
      shown.length === 0
        ? []
        : [{ kind: "listings", listingIds: shown.map((listing) => listing.id), watchId: null, orderId: null }]
    )
  },
  Effect.catch((outcome) => Effect.succeed(outcome))
)

const holdSeat = Effect.fn("Concierge.holdSeat")(
  function*(context: ToolContext, raw: unknown): Effect.fn.Return<ToolOutcome, ToolOutcome> {
    const input = yield* decodeInput(HoldInput, raw)
    const quantity = Math.round(input.quantity ?? 1)
    if (quantity < 1 || quantity > MAX_SEATS_PER_HOLD) {
      return failed(`quantity must be between 1 and ${MAX_SEATS_PER_HOLD}.`)
    }
    const held = yield* context.marketplace.hold({ listingId: ListingId.make(input.listing_id.trim()), quantity }).pipe(
      Effect.catchTags({
        ListingNotFound: (error) =>
          Effect.fail(failed(`There is no listing with id "${error.id}". Search again to get a current id.`)),
        ListingUnavailable: (error) => Effect.fail(failed(`That listing cannot be held: ${error.reason}`))
      })
    )
    const now = yield* DateTime.now
    return ok(
      { ...orderRow(held, now, context.zone), note: NOT_PAID_NOTE },
      [heldAction(held)],
      Option.some(heldReceipt(held, now, context.zone))
    )
  },
  Effect.catch((outcome) => Effect.succeed(outcome))
)

const createWatch = Effect.fn("Concierge.createWatch")(
  function*(context: ToolContext, raw: unknown): Effect.fn.Return<ToolOutcome, ToolOutcome> {
    const input = yield* decodeInput(WatchInput, raw)
    const watch = yield* context.marketplace.createWatch(input.request).pipe(
      Effect.catchTags({
        // The message says what the member should add; Claude passes it on.
        IntentError: (error) => Effect.fail(failed(`The watch could not be set up: ${error.message}`)),
        LlmError: (error) =>
          Effect.fail(failed(`The watch could not be set up right now (${error.message}). The member can try again.`)),
        ServiceNotConfigured: (error) =>
          Effect.fail(failed(`Watches are not available: ${error.message}. Nothing was created.`))
      })
    )
    // Creating a watch runs the matcher once, so it may already have held a seat.
    const held = watch.fulfilledOrderId === null
      ? Option.none<OrderWithListing>()
      : yield* Effect.option(context.marketplace.getOrder(watch.fulfilledOrderId))
    const now = yield* DateTime.now
    const created: ConciergeAction = {
      kind: "watch_created",
      listingIds: [],
      watchId: watch.id,
      orderId: watch.fulfilledOrderId
    }
    return ok(
      {
        ...watchRow(watch, context.zone),
        heldNow: Option.match(held, {
          onNone: () => null,
          onSome: (order) => ({ ...orderRow(order, now, context.zone), note: NOT_PAID_NOTE })
        })
      },
      Option.match(held, { onNone: () => [created], onSome: (order) => [created, heldAction(order)] }),
      Option.some(Option.match(held, {
        onNone: (): Receipt => ({
          kind: "watch_created",
          heldUntil: null,
          sentence: `Your watch is set: ${watch.rule.summary}.`
        }),
        onSome: (order) => heldReceipt(order, now, context.zone)
      }))
    )
  },
  Effect.catch((outcome) => Effect.succeed(outcome))
)

const listWatches = Effect.fn("Concierge.listWatches")(function*(context: ToolContext) {
  const watches = yield* context.marketplace.listWatches
  const current = watches.filter((watch) => watch.status === "active" || watch.status === "paused")
  const rest = watches.filter((watch) => !current.includes(watch))
  const shown = [...current, ...rest].slice(0, MAX_ROWS)
  return ok(
    { count: watches.length, watches: shown.map((watch) => watchRow(watch, context.zone)) },
    [info()]
  )
})

const listOrders = Effect.fn("Concierge.listOrders")(function*(context: ToolContext) {
  const orders = yield* context.marketplace.listOrders
  const now = yield* DateTime.now
  const shown = orders.slice(0, MAX_ROWS)
  const awaitingPayment = shown.find((held) => AWAITING_PAYMENT.includes(held.order.status))
  return ok(
    { count: orders.length, orders: shown.map((held) => orderRow(held, now, context.zone)) },
    [info({
      listingIds: [...new Set(shown.map((held) => held.listing.id))],
      orderId: awaitingPayment?.order.id ?? null
    })]
  )
})

const getBiltAccount = Effect.fn("Concierge.getBiltAccount")(
  function*(context: ToolContext) {
    const profile = yield* context.bilt.profile()
    return ok(
      {
        connected: true,
        name: profile.displayName,
        points: profile.pointsBalance,
        statusTier: profile.statusTier,
        biltCash: profile.biltCashCents === null ? null : formatDollars(profile.biltCashCents),
        homeNeighborhood: profile.homeNeighborhood,
        homeCity: profile.homeCity,
        asOf: formatLocalDateTime(profile.fetchedAt, context.zone)
      },
      [info()]
    )
  },
  Effect.catchTags({
    // Not an error for the member: they have simply not linked Bilt yet.
    BiltNotConnected: () =>
      Effect.succeed(ok(
        {
          connected: false,
          note:
            "The member has not connected their Bilt account. Tell them so, and that they can connect it on the Account page. Searching, watches and holds work without it."
        },
        [info()]
      )),
    BiltMcpError: (error) => Effect.succeed(failed(`Bilt could not be reached: ${error.message}`)),
    BiltRateLimited: (error) =>
      Effect.succeed(
        failed(`Bilt is rate limiting us. Try again in about ${Math.ceil(error.retryAfterSeconds)} seconds.`)
      )
  })
)
