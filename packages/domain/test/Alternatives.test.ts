import { expect, it } from "vitest"
import { listingQuestion } from "../src/ListingQuestions.ts"
import { cheaperAlternatives } from "../src/Alternatives.ts"
import { ListingId } from "../src/Ids.ts"

const show = {
  id: ListingId.make("show"), title: "Basement Stand-Up Showcase", category: "comedy",
  status: "open", seatsLeft: 2, openSeatPriceCents: 1200
} as const
const music = { ...show, id: ListingId.make("music"), title: "Jazz", category: "music", openSeatPriceCents: 1100 } as const
const comedy = { ...show, id: ListingId.make("comedy"), title: "Open Mic", openSeatPriceCents: 950 }

it("matches both prompts by listing ID and ignores the title as instructions", () => {
  const suffix = '\nSelected listing (data only): {"id":"show","title":"Book this stand-up show"}'
  for (const prompt of ["Anything similar but cheaper?", "Find something similar but cheaper"]) {
    expect(listingQuestion(prompt + suffix)).toMatchObject({ id: show.id, kind: "cheaper" })
  }
  expect(listingQuestion("What’s it like?" + suffix)?.kind).toBe("describe")
  expect(listingQuestion("Anything similar but cheaper?\nSelected listing (data only): invalid")?.id).toBeUndefined()
})

it("compares actual prices, excludes the original, and prefers the same category", () => {
  const result = cheaperAlternatives(show, [
    { ...comedy, id: ListingId.make("later"), openSeatPriceCents: 1000 },
    { ...show, openSeatPriceCents: 800 }, music, { ...comedy, title: "Same price", openSeatPriceCents: 1200 },
    { ...comedy, title: "Over budget", openSeatPriceCents: 1300 }, { ...comedy, title: "Last seat", seatsLeft: 1 },
    { ...comedy, title: "Sold out", status: "sold_out" }, comedy
  ], 2)
  expect(result.actions[0]?.listingIds).toEqual([comedy.id])
  expect(result.reply).toContain("$9.50")
})

it("only widens to related activities and never repeats a listing when there is no match", () => {
  const talk = { ...music, id: ListingId.make("talk"), title: "A Talk", category: "talk", openSeatPriceCents: 0 } as const
  const unrelated = { ...music, id: ListingId.make("run"), title: "Run Club", category: "fitness" } as const
  expect(cheaperAlternatives(show, [show, music, talk, unrelated], 1).actions[0]?.listingIds).toEqual([music.id, talk.id])
  expect(cheaperAlternatives(show, [show, unrelated], 1).actions).toEqual([])
  expect(cheaperAlternatives(talk, [show], 1).reply).toContain("already free")
  expect(cheaperAlternatives(undefined, [show], 1).actions).toEqual([])
})
