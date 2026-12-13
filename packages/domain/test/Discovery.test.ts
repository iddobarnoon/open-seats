import { DateTime } from "effect"
import { expect, it } from "vitest"
import { dateNightIdeas } from "../src/Discovery.ts"
import { ListingId } from "../src/Ids.ts"

const zone = DateTime.zoneMakeNamedUnsafe("America/New_York")
const now = DateTime.makeUnsafe("2026-12-13T21:00:00Z") // Sunday at 4 pm in New York
const member = { homeNeighborhood: "Murray Hill", interests: ["live music"], preferences: null }
const jazz = {
  id: ListingId.make("jazz"), title: "Jazz", category: "music", tags: [], description: "",
  neighborhood: "East Village", status: "open", seatsLeft: 2, openSeatPriceCents: 1550,
  startsAt: DateTime.makeUnsafe("2026-12-14T02:00:00Z")
} as const

it("includes local Sunday nights and excludes daytime, past and next-week sessions", () => {
  const invalid = [
    "2026-12-13T01:00:00Z", "2026-12-13T21:59:00Z", "2026-12-14T22:00:00Z"
  ].map(start => ({ ...jazz, startsAt: DateTime.makeUnsafe(start) }))
  expect(dateNightIdeas(invalid, member, now, zone).actions).toEqual([])
  const result = dateNightIdeas([jazz], member, now, zone)
  expect(result.actions[0]?.listingIds).toEqual([jazz.id])
  expect(result.reply).toContain("$31 for two")
})

it("requires two confirmed seats, respects availability and checks budget per person", () => {
  const preferences = { partySize: 1, availability: ["Sun-Late"], alerts: "daily", budgetDollars: 15 } as const
  const result = dateNightIdeas([
    jazz, { ...jazz, openSeatPriceCents: 0, seatsLeft: null }, { ...jazz, openSeatPriceCents: 0, seatsLeft: 1 },
    { ...jazz, openSeatPriceCents: 0, status: "sold_out" },
    { ...jazz, openSeatPriceCents: 0, startsAt: DateTime.makeUnsafe("2026-12-13T23:00:00Z") }
  ], { ...member, preferences }, now, zone)
  expect(result.actions).toEqual([])
  expect(dateNightIdeas([{ ...jazz, openSeatPriceCents: 1500 }], { ...member, preferences }, now, zone)
    .actions[0]?.listingIds).toEqual([jazz.id])
})

it("prioritizes interests and gives distinct activities without holding seats", () => {
  const pottery = { ...jazz, category: "pottery", id: ListingId.make("clay"), title: "Pottery" } as const
  const result = dateNightIdeas([pottery, jazz, { ...jazz, id: ListingId.make("music"), title: "Trio" }], member, now, zone)
  expect(result.actions).toEqual([{ kind: "listings", listingIds: [jazz.id, pottery.id], watchId: null, orderId: null }])
})
