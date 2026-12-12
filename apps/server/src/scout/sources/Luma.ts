import { DateTime, Effect, Option, Schema } from "effect"
import { type ListingDraft, ScanError } from "@open-seats/domain"
import type { StringWebAccess } from "../../string/StringWebAccess.ts"
import { classify, tagsFor } from "../Classifier.ts"
import { isSpecificNeighborhood, placeFromCity, placeFromZip, zipInAddress } from "../Neighborhoods.ts"
import { parseInstant } from "../NewYorkTime.ts"
import {
  asScanError,
  clip,
  expectOk,
  nullish,
  scanWindow,
  type ScanWindow,
  type ScoutSource,
  seatCount,
  selectDrafts,
  startsInWindow,
  Tally
} from "../SourceKit.ts"

/**
 * Luma (lu.ma): the New York discover feed, the events Luma itself features
 * for the city. Mostly free RSVPs (talks, meetups, openings, run clubs) plus
 * some paid workshops. The feed is Luma's own public JSON API, so every field
 * is first-hand: real start instants, `spots_remaining` when the host set a
 * capacity, and whether registration is open, sold out or waitlist-only.
 *
 * String calls per scan: 1 (50 events, about a week of the feed), 2 when the
 * horizon reaches past the first page. Plain requests: $0.00025 each.
 *
 * Not in the feed: the event description (it needs one more call per event),
 * so the draft's description is assembled from the facts the feed does give.
 */
export const LUMA = "luma"

const NEW_YORK_PLACE = "discplace-Izx1rQVSh8njYpP"
const PAGE_SIZE = 50
const MAX_PAGES = 2

export const lumaFeedUrl = (cursor: string | null): string =>
  `https://api.lu.ma/discover/get-paginated-events?discover_place_api_id=${NEW_YORK_PLACE}&pagination_limit=${PAGE_SIZE}` +
  (cursor === null ? "" : `&pagination_cursor=${encodeURIComponent(cursor)}`)

// ---- wire format -----------------------------------------------------------

const Money = Schema.Struct({
  cents: nullish(Schema.Number),
  currency: nullish(Schema.String),
  is_flexible: nullish(Schema.Boolean),
  min_cents: nullish(Schema.Number)
})

const LumaEntry = Schema.Struct({
  event: Schema.Struct({
    api_id: Schema.String,
    name: Schema.String,
    start_at: Schema.String,
    end_at: nullish(Schema.String),
    url: Schema.String,
    cover_url: nullish(Schema.String),
    location_type: nullish(Schema.String),
    visibility: nullish(Schema.String),
    geo_address_info: nullish(Schema.Struct({
      /** The venue's name, when the address is shown. */
      address: nullish(Schema.String),
      full_address: nullish(Schema.String),
      city: nullish(Schema.String),
      city_state: nullish(Schema.String),
      region: nullish(Schema.String),
      country_code: nullish(Schema.String),
      sublocality: nullish(Schema.String),
      /** "shown", or "obfuscated" when the address is revealed only to registered guests. */
      mode: nullish(Schema.String)
    }))
  }),
  calendar: nullish(Schema.Struct({
    name: nullish(Schema.String),
    is_personal: nullish(Schema.Boolean),
    description_short: nullish(Schema.String)
  })),
  hosts: nullish(Schema.Array(Schema.Struct({ name: nullish(Schema.String) }))),
  guest_count: nullish(Schema.Number),
  ticket_info: nullish(Schema.Struct({
    price: nullish(Money),
    is_free: nullish(Schema.Boolean),
    is_sold_out: nullish(Schema.Boolean),
    spots_remaining: nullish(Schema.Number),
    is_near_capacity: nullish(Schema.Boolean),
    require_approval: nullish(Schema.Boolean)
  })),
  /** "open", "sold-out" or "waitlist". */
  registration_availability: nullish(Schema.String)
})
type LumaEntry = typeof LumaEntry.Type

const LumaFeed = Schema.Struct({
  entries: Schema.Array(Schema.Unknown),
  has_more: nullish(Schema.Boolean),
  next_cursor: nullish(Schema.String)
})

const decodeFeed = Schema.decodeUnknownOption(LumaFeed)
const decodeEntry = Schema.decodeUnknownOption(LumaEntry)

export interface LumaFeedPage {
  readonly entries: ReadonlyArray<unknown>
  readonly nextCursor: string | null
}

/** The feed envelope. Entries stay undecoded so one malformed event cannot spoil the page. */
export const parseLumaFeed = (data: unknown): Option.Option<LumaFeedPage> =>
  Option.map(decodeFeed(data), (feed) => ({
    entries: feed.entries,
    nextCursor: feed.has_more === true ? feed.next_cursor ?? null : null
  }))

// ---- one entry -> one draft ------------------------------------------------

type Outcome =
  | { readonly _tag: "Draft"; readonly draft: ListingDraft }
  | { readonly _tag: "Dropped"; readonly reason: string }

const dropped = (reason: string): Outcome => ({ _tag: "Dropped", reason })

const priceOf = (
  ticket: NonNullable<LumaEntry["ticket_info"]>
): Option.Option<{ readonly cents: number; readonly free: boolean }> => {
  if (ticket.is_free === true) return Option.some({ cents: 0, free: true })
  const price = ticket.price
  if (price === null || price === undefined) return Option.none()
  if (typeof price.currency === "string" && price.currency.toLowerCase() !== "usd") return Option.none()
  // "Pay what you want" tickets state a floor; the floor is the lowest price unless it is zero, in
  // which case the suggested amount is the honest list price (the page still asks for payment).
  const floor = price.is_flexible === true && typeof price.min_cents === "number" && price.min_cents > 0
    ? price.min_cents
    : price.cents
  return typeof floor === "number" && Number.isInteger(floor) && floor > 0
    ? Option.some({ cents: floor, free: false })
    : Option.none()
}

const hostNames = (entry: LumaEntry): ReadonlyArray<string> =>
  (entry.hosts ?? []).flatMap((host) => {
    const name = host.name?.trim() ?? ""
    return name.length > 0 ? [name] : []
  })

const merchantOf = (entry: LumaEntry): string => {
  const calendar = entry.calendar?.name?.trim() ?? ""
  if (calendar.length > 0 && entry.calendar?.is_personal !== true && calendar.toLowerCase() !== "personal") {
    return calendar
  }
  return hostNames(entry)[0] ?? "Luma host"
}

/** The feed has no event description; say what it does state, then who the organizer is. */
const describe = (entry: LumaEntry, venue: string | null, free: boolean): string => {
  const hosts = hostNames(entry).slice(0, 2)
  const ticket = entry.ticket_info
  const sentences = [
    `${free ? "Free RSVP" : "Ticketed event"} on Luma${venue === null ? "" : ` at ${venue}`}.`,
    hosts.length > 0 ? `Hosted by ${hosts.join(" and ")}.` : "",
    typeof entry.guest_count === "number" && entry.guest_count > 0 ? `${entry.guest_count} people are going.` : "",
    ticket?.require_approval === true ? "The host approves each registration." : "",
    entry.event.geo_address_info?.mode === "obfuscated" ? "The exact address is shared after you register." : "",
    entry.calendar?.is_personal !== true && (entry.calendar?.description_short?.trim().length ?? 0) > 0
      ? `About the organizer: ${entry.calendar?.description_short?.trim() ?? ""}`
      : ""
  ]
  return clip(sentences.filter((sentence) => sentence.length > 0).join(" "))
}

const lumaDraft = (raw: unknown, window: ScanWindow): Outcome => {
  const decoded = decodeEntry(raw)
  if (Option.isNone(decoded)) return dropped("unreadable")
  const entry = decoded.value
  const event = entry.event

  const startsAt = parseInstant(event.start_at)
  if (Option.isNone(startsAt)) return dropped("no parseable start")
  if (!startsInWindow(window, startsAt.value)) return dropped("outside the time window")
  if (event.location_type !== "offline") return dropped("online or no venue")
  if (typeof event.visibility === "string" && event.visibility !== "public") return dropped("not public")

  const geo = event.geo_address_info
  if (geo === null || geo === undefined) return dropped("no location")
  if (typeof geo.country_code === "string" && geo.country_code.toUpperCase() !== "US") {
    return dropped("outside New York City")
  }
  const zip = Option.flatMap(Option.fromNullishOr(geo.full_address), zipInAddress)
  const byZip = Option.flatMap(zip, placeFromZip)
  const cityName = geo.city ?? geo.city_state?.split(",")[0] ?? ""
  const byCity = placeFromCity(cityName)
  // A ZIP outside the five boroughs settles it; without a ZIP the city has to be one of ours.
  if (Option.isSome(zip) ? Option.isNone(byZip) : Option.isNone(byCity)) return dropped("outside New York City")
  const sublocality = geo.sublocality?.trim() ?? ""
  const neighborhood = Option.isSome(byZip)
    ? byZip.value.neighborhood
    : isSpecificNeighborhood(sublocality)
    ? sublocality
    : Option.match(byCity, { onNone: () => "New York", onSome: (place) => place.neighborhood })

  const ticket = entry.ticket_info
  if (ticket === null || ticket === undefined) return dropped("no ticket information")
  const availability = entry.registration_availability ?? "open"
  if (availability !== "open" || ticket.is_sold_out === true || ticket.spots_remaining === 0) {
    return dropped("sold out or waitlist only")
  }
  const price = priceOf(ticket)
  if (Option.isNone(price)) return dropped("no usable price")

  const title = event.name.replace(/\s+/g, " ").trim()
  if (title.length === 0) return dropped("no title")
  const shown = geo.mode !== "obfuscated"
  const venue = shown && (geo.address?.trim().length ?? 0) > 0 ? geo.address?.trim() ?? null : null
  const address = shown && (geo.full_address?.trim().length ?? 0) > 0
    ? (geo.full_address ?? "").replace(/,\s*(?:USA|United States)\s*$/i, "").trim()
    : null
  const merchantName = merchantOf(entry)
  const description = describe(entry, venue, price.value.free)
  const organizerText = entry.calendar?.is_personal === true ? "" : entry.calendar?.description_short ?? ""
  const url = `https://lu.ma/${event.url}`
  const endsAt = Option.getOrNull(
    Option.filter(
      Option.flatMap(Option.fromNullishOr(event.end_at), parseInstant),
      (end) => DateTime.isGreaterThan(end, startsAt.value)
    )
  )

  return {
    _tag: "Draft",
    draft: {
      source: "scouted",
      sourceName: LUMA,
      sourceKey: `${event.api_id}@${DateTime.formatIso(startsAt.value)}`,
      sourceUrl: url,
      bookingUrl: url,
      bookingKind: price.value.free ? "free_rsvp" : "paid_ticket",
      merchantName,
      title,
      description,
      category: classify({ title, sourceTags: [merchantName], description: organizerText }),
      tags: tagsFor({
        title,
        extra: [
          price.value.free ? "free" : "ticketed",
          ...(ticket.require_approval === true ? ["approval required"] : []),
          ...(ticket.is_near_capacity === true ? ["almost full"] : [])
        ]
      }),
      imageUrl: event.cover_url ?? null,
      neighborhood,
      address,
      startsAt: startsAt.value,
      endsAt,
      capacity: null,
      seatsLeft: seatCount(ticket.spots_remaining),
      listPriceCents: price.value.cents
    }
  }
}

/** Every feed entry that is a bookable New York session inside the window, as a draft. */
export const lumaDrafts = (
  entries: ReadonlyArray<unknown>,
  window: ScanWindow,
  tally: Tally = new Tally()
): ReadonlyArray<ListingDraft> =>
  entries.flatMap((entry) => {
    const outcome = lumaDraft(entry, window)
    if (outcome._tag === "Dropped") {
      tally.add(outcome.reason)
      return []
    }
    return [outcome.draft]
  })

/** The start of the last entry on a page: paging stops once the feed is past the window. */
const lastStart = (entries: ReadonlyArray<unknown>): Option.Option<DateTime.Utc> =>
  Option.flatMap(
    Option.flatMap(Option.fromNullishOr(entries[entries.length - 1]), decodeEntry),
    (entry) => parseInstant(entry.event.start_at)
  )

// ---- the source ------------------------------------------------------------

export const makeLumaSource = (string: StringWebAccess["Service"]): ScoutSource => {
  const fetchPage = Effect.fnUntraced(function*(cursor: string | null) {
    const page = yield* string.fetch(lumaFeedUrl(cursor)).pipe(
      asScanError(LUMA, "read Luma's New York feed"),
      Effect.flatMap(expectOk(LUMA, "Luma's discover API"))
    )
    const feed = parseLumaFeed(page.data)
    if (Option.isNone(feed)) {
      return yield* new ScanError({
        source: LUMA,
        message: "Luma's discover API answered, but not with a list of events. Its response format may have changed " +
          "(expected { entries, has_more, next_cursor })."
      })
    }
    return feed.value
  })

  return {
    descriptor: {
      name: LUMA,
      description: "Luma's New York feed: free RSVPs and small ticketed events, with real spots remaining"
    },
    scan: Effect.fn("Scout.luma")(function*(options) {
      const window = scanWindow(yield* DateTime.now, options.horizonHours)
      const tally = new Tally()
      const drafts: Array<ListingDraft> = []
      let cursor: string | null = null
      for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber++) {
        const page: LumaFeedPage = yield* fetchPage(cursor)
        drafts.push(...lumaDrafts(page.entries, window, tally))
        const reachedEnd = Option.match(lastStart(page.entries), {
          onNone: () => true,
          onSome: (start) => DateTime.isGreaterThan(start, window.until)
        })
        if (page.nextCursor === null || reachedEnd) break
        cursor = page.nextCursor
      }
      yield* Effect.logDebug(`luma: ${drafts.length} sessions; ${tally.summary()}`)
      return selectDrafts(drafts, options.limit)
    })
  }
}
