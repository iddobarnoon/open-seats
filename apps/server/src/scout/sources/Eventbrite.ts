import { ScanError, type ListingDraft } from "@open-seats/domain"
import { DateTime, Effect, Option, Schema } from "effect"
import type { StringWebAccess } from "../../string/StringWebAccess.ts"
import { classify, tagsFor } from "../Classifier.ts"
import { placeFromZip } from "../Neighborhoods.ts"
import { newYorkDate, newYorkInstantFrom } from "../NewYorkTime.ts"
import { asScanError, clip, embeddedJson, expectOk, nullish, plainText, scanWindow, selectDrafts, startsInWindow, type ScanWindow, type ScoutSource } from "../SourceKit.ts"

const source = "eventbrite"
const searchData = Schema.Struct({
  search_data: Schema.Struct({ events: Schema.Struct({ results: Schema.Array(Schema.Unknown) }) })
})
const idRow = Schema.Struct({ id: Schema.String })
const destination = Schema.Struct({ events: Schema.Array(Schema.Unknown) })
const event = Schema.Struct({
  id: Schema.String, name: Schema.String, summary: nullish(Schema.String), url: Schema.String,
  timezone: Schema.String, start_date: Schema.String, start_time: Schema.String,
  end_date: nullish(Schema.String), end_time: nullish(Schema.String),
  is_cancelled: nullish(Schema.Boolean), is_online_event: Schema.Boolean,
  is_protected_event: nullish(Schema.Boolean), hide_start_date: nullish(Schema.Boolean),
  status: Schema.String, event_sales_status: Schema.Struct({ sales_status: Schema.String }),
  primary_venue: Schema.Struct({ address: Schema.Struct({
    postal_code: Schema.String, localized_address_display: nullish(Schema.String)
  }) }),
  primary_organizer: Schema.Struct({ name: Schema.String }),
  ticket_availability: Schema.Struct({
    is_sold_out: Schema.Boolean, has_available_tickets: Schema.Boolean, is_free: Schema.Boolean,
    minimum_ticket_price: nullish(Schema.Struct({ currency: Schema.String, value: Schema.Int }))
  }),
  image: nullish(Schema.Struct({ url: Schema.String }))
})

export const eventbriteDraft = (raw: unknown, window: ScanWindow): ListingDraft | undefined => {
  const row = Option.getOrUndefined(Schema.decodeUnknownOption(event)(raw))
  if (!row || row.is_cancelled || row.is_online_event || row.is_protected_event || row.hide_start_date ||
    row.status !== "live" || row.event_sales_status.sales_status !== "on_sale" || row.timezone !== "America/New_York") return
  const available = row.ticket_availability
  if (available.is_sold_out || !available.has_available_tickets) return
  const price = available.minimum_ticket_price
  const cents = available.is_free ? 0 : price?.currency === "USD" && price.value > 0 ? price.value : undefined
  const place = Option.getOrUndefined(placeFromZip(row.primary_venue.address.postal_code))
  const startsAt = Option.getOrUndefined(newYorkInstantFrom(row.start_date, row.start_time))
  if (cents === undefined || !place || !startsAt || !startsInWindow(window, startsAt)) return
  if (!/^https:\/\/(?:www\.)?eventbrite\.com\/e\//i.test(row.url)) return
  const end = row.end_date && row.end_time ? Option.getOrNull(newYorkInstantFrom(row.end_date, row.end_time)) : null
  const title = plainText(row.name)
  const description = clip(plainText(row.summary ?? ""))
  if (!title.trim()) return
  return {
    source: "scouted", sourceName: source, sourceKey: `${row.id}:${DateTime.formatIso(startsAt)}`, sourceUrl: row.url,
    bookingUrl: row.url, bookingKind: available.is_free ? "free_rsvp" : "paid_ticket",
    merchantName: plainText(row.primary_organizer.name), title, description, category: classify({ title, description }),
    tags: tagsFor({ title, description }), imageUrl: row.image?.url ?? null, neighborhood: place.neighborhood,
    address: row.primary_venue.address.localized_address_display ?? null, startsAt,
    endsAt: end && DateTime.isGreaterThan(end, startsAt) ? end : null, capacity: null, seatsLeft: null,
    listPriceCents: cents
  }
}

// Three public discovery pages supply the event IDs. One batched lookup verifies sales status and price.
export const makeEventbriteSource = (web: StringWebAccess["Service"]): ScoutSource => ({
  descriptor: { name: source, description: "Pottery, tufting and classes on sale in New York City" },
  scan: Effect.fn("Scout.eventbrite")(function*(options) {
    const window = scanWindow(yield* DateTime.now, options.horizonHours)
    const fetchPage = (url: URL) => web.fetch(url.href).pipe(asScanError(source, "read Eventbrite"), Effect.flatMap(expectOk(source, "Eventbrite")))
    const pages = yield* Effect.forEach(["pottery", "tufting", "classes"], term => Effect.gen(function*() {
      const url = new URL(`https://www.eventbrite.com/d/ny--new-york/${term}/`)
      url.search = new URLSearchParams({ page: "1", start_date: newYorkDate(window.now), end_date: newYorkDate(window.until) }).toString()
      const page = yield* fetchPage(url)
      const embedded = typeof page.data === "string" ? embeddedJson(page.data, "window.__SERVER_DATA__ =") : Option.none()
      const parsed = Option.flatMap(embedded, Schema.decodeUnknownOption(searchData))
      if (Option.isNone(parsed)) return yield* new ScanError({ source, message: "Eventbrite did not return its public search results." })
      return parsed.value.search_data.events.results.flatMap(raw => {
        const item = Option.getOrUndefined(Schema.decodeUnknownOption(idRow)(raw))
        return item && /^\d+$/.test(item.id) ? [item.id] : []
      })
    }))
    const ids = [...new Set(pages.flat())].slice(0, 50)
    if (!ids.length) return []
    const url = new URL("https://www.eventbrite.com/api/v3/destination/events/")
    url.search = new URLSearchParams({
      event_ids: ids.join(","), expand: "event_sales_status,image,primary_venue,ticket_availability,primary_organizer", page_size: "50"
    }).toString()
    const response = yield* fetchPage(url)
    const parsed = yield* Schema.decodeUnknownEffect(destination)(response.data).pipe(
      Effect.mapError(() => new ScanError({ source, message: "Eventbrite's ticket availability response changed." })))
    return selectDrafts(parsed.events.flatMap(raw => {
      const draft = eventbriteDraft(raw, window)
      return draft ? [draft] : []
    }), options.limit)
  })
})
