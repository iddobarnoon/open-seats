import { describe, expect, it } from "vitest"
import { DateTime } from "effect"
import { fitsSchedule, matchesInterests, milesFrom } from "../src/lib/discovery.ts"

const listing = {
  title: "Evening jazz", category: "music", description: "", tags: ["piano"],
  startsAt: DateTime.makeUnsafe("2026-12-15T00:30:00Z"), seatsLeft: 2, openSeatPriceCents: 4500
} as const
const prefs = { partySize: 2, budgetDollars: 45, alerts: "weekly", availability: ["Mon-Evening"] } as const
const zone = "America/New_York"

describe("onboarding recommendations", () => {
  it("matches the local day across UTC midnight and switches to late at 8 PM", () => {
    expect(fitsSchedule(listing, prefs, zone)).toBe(true)
    const late = { ...listing, startsAt: DateTime.makeUnsafe("2026-12-15T01:00:00Z") }
    expect(fitsSchedule(late, prefs, zone)).toBe(false)
    expect(fitsSchedule(late, { ...prefs, availability: ["Mon-Late"] }, zone)).toBe(true)
  })
  it("uses a per-seat budget and checks inventory for the entire party", () => {
    expect(fitsSchedule({ ...listing, seatsLeft: 1 }, prefs, zone)).toBe(false)
    expect(fitsSchedule({ ...listing, openSeatPriceCents: 4501 }, prefs, zone)).toBe(false)
    expect(fitsSchedule(listing, { ...prefs, budgetDollars: null, availability: [] }, zone)).toBe(true)
  })
  it("matches onboarding labels and custom interests against the catalog", () => {
    expect(matchesInterests(listing, ["Live music"])).toBe(true)
    expect(matchesInterests(listing, ["Piano"])).toBe(true)
    expect(matchesInterests(listing, ["Pottery"])).toBe(false)
  })
  it("does not assign an invented distance to an unknown location", () => {
    expect(milesFrom("Chelsea", "Chelsea")).toBe(0)
    expect(milesFrom("Unknown", "Chelsea")).toBe(Infinity)
    expect(milesFrom([40.746, -74.001], "Chelsea")).toBeLessThan(0.5)
  })
})
