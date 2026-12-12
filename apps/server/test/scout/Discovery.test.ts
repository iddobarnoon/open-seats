import { describe, expect, it } from "vitest"
import { DateTime } from "effect"
import { eventbriteDraft } from "../../src/scout/sources/Eventbrite.ts"
import { lumaDrafts } from "../../src/scout/sources/Luma.ts"
import { scanWindow } from "../../src/scout/SourceKit.ts"

const window = scanWindow(DateTime.makeUnsafe("2026-12-12T09:00:00Z"), 72)
const eventbrite = {
  id: "123", name: "Hand-built pottery", summary: "A beginner workshop", url: "https://www.eventbrite.com/e/sample-123",
  status: "live", event_sales_status: { sales_status: "on_sale" }, timezone: "America/New_York",
  start_date: "2026-12-12", start_time: "18:00", is_online_event: false,
  primary_venue: { address: { postal_code: "11211" } }, primary_organizer: { name: "Example Studio" },
  ticket_availability: { has_available_tickets: true, is_sold_out: false, is_free: false, minimum_ticket_price: { currency: "USD", value: 2000 } }
}
const luma = {
  event: { api_id: "sample", name: "Studio night", start_at: "2026-12-12T23:00:00Z", url: "sample", location_type: "offline",
    geo_address_info: { city: "Brooklyn", country_code: "US", full_address: "Brooklyn, NY 11211" } },
  ticket_info: { is_free: true, spots_remaining: 3 }, registration_availability: "open"
}

describe("NYC sources", () => {
  it("keeps Eventbrite's actual price and unknown stock and resolves local dates", () => {
    const draft = eventbriteDraft(eventbrite, window)
    expect(draft).toMatchObject({ category: "pottery", listPriceCents: 2000, seatsLeft: null, bookingKind: "paid_ticket" })
    expect(draft && DateTime.formatIso(draft.startsAt)).toBe("2026-12-12T23:00:00.000Z")
    for (const patch of [{ is_online_event: true }, { start_date: "2026-12-17" }, { status: "cancelled" },
      { ticket_availability: { ...eventbrite.ticket_availability, is_sold_out: true } }]) {
      expect(eventbriteDraft({ ...eventbrite, ...patch }, window)).toBeUndefined()
    }
  })
  it("keeps verified open Luma sessions while dropping malformed, waitlisted and zero-stock entries", () => {
    const drafts = lumaDrafts([null, luma, { ...luma, registration_availability: "waitlist" },
      { ...luma, ticket_info: { is_free: true, spots_remaining: 0 } }], window)
    expect(drafts).toHaveLength(1)
    expect(drafts[0]).toMatchObject({ seatsLeft: 3, bookingKind: "free_rsvp", listPriceCents: 0 })
  })
})
