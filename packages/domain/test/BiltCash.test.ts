import { DateTime } from "effect"
import { expect, it } from "vitest"
import { cashSuggestions } from "../src/BiltCash.ts"
import { ListingId } from "../src/Ids.ts"

it("matches the expiring portion across the whole party and excludes seats after the deadline", () => {
  const expiring = { cents: 2000, on: "Jan 2", untilMs: 10000 }
  const listing = {
    id: ListingId.make("exact"), title: "Jazz", seatsLeft: 2, status: "open" as const,
    openSeatPriceCents: 1000, startsAt: DateTime.makeUnsafe(expiring.untilMs - 1)
  }
  const answer = cashSuggestions(3500, [
    { ...listing, openSeatPriceCents: 0 },
    { ...listing, openSeatPriceCents: 1001 },
    { ...listing, seatsLeft: 1 },
    { ...listing, status: "sold_out" },
    listing,
    { ...listing, startsAt: DateTime.makeUnsafe(expiring.untilMs) }
  ], 2, expiring)
  expect(answer.reply).toContain("$20 of your Bilt Cash expires Jan 2")
  expect(answer.actions[0]?.listingIds).toEqual([listing.id])
})

it("distinguishes a missing balance from a zero balance", () => {
  expect(cashSuggestions(null, [], 1).reply).toContain("unavailable")
  expect(cashSuggestions(0, [], 1).reply).toContain("no Bilt Cash")
})
