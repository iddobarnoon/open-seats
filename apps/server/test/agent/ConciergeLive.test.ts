import { expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Concierge } from "../../src/agent/Concierge.ts"
import { ConciergeLive } from "../../src/agent/ConciergeLive.ts"
import { biltProfile, makeWorld, potteryId } from "../http/fakes.ts"
import { Listing, ListingId, Member } from "@open-seats/domain"
import { callTools, endTurn, scriptedClaude, text, toolUse, toolResultsOf } from "./scriptedClaude.ts"

const block = (type: string, props: unknown) => ({ type, props: JSON.stringify(props) })
const response = (...blocks: readonly unknown[]) => endTurn(text(JSON.stringify({
  text: "Please review.", blocks, chips: ["A", "B", "C", "D", "E"]
})))

it.effect("blocks unsolicited writes, returning a reviewable order from verified inventory", () => {
  const world = makeWorld()
  const model = scriptedClaude([
    callTools(toolUse("bad", "hold_seat", { listing_id: potteryId, quantity: 1 }),
      toolUse("bad2", "create_watch", { request: "Book it for me" })),
    callTools(toolUse("search", "search_open_seats", { category: "pottery" })),
    response(block("order", { listingId: potteryId, seats: 2 }))
  ])
  return Effect.gen(function*() {
    const concierge = yield* Concierge
    const answer = yield* concierge.chat({ messages: [{ role: "user", content: "Hold the pottery seat for me." }] })
    expect(answer.blocks).toEqual([{ type: "order", listingId: potteryId, seats: 2 }])
    expect(world.marketplace.holds).toHaveLength(0)
    expect(world.marketplace.watches.size).toBe(0)
    expect(model.requests[0]?.output_config?.format?.type).toBe("json_schema")
    expect(toolResultsOf(model.requests[1]!).map(t => t.isError)).toEqual([true, true])
  }).pipe(Effect.provide(ConciergeLive.pipe(Layer.provide(Layer.merge(world.layer, model.layer)))))
})

it.effect("drops malformed cards and unknown references independently and offers a watch for thin results", () => {
  const world = makeWorld()
  const pick = { listingId: potteryId, tag: "", why: "A match" }
  const model = scriptedClaude([
    callTools(toolUse("search", "search_open_seats", { category: "pottery" })),
    response({ type: "form", props: "bad JSON" }, block("receipt", { orderId: "other" }),
      block("watchStatus", { watchId: "other" }), block("order", { listingId: potteryId, seats: 9 }),
      block("picks", { module: "timeline", items: [pick, pick, { ...pick, listingId: "missing" }] }))
  ])
  return Effect.gen(function*() {
    const answer = yield* (yield* Concierge).chat({ messages: [{ role: "user", content: "Pottery?" }] })
    expect(answer.reply).toBe("Please review.")
    expect(answer.actions[0]?.listingIds).toEqual([potteryId])
    expect(answer.blocks?.map(b => b.type)).toEqual(["picks", "watchOffer"])
    expect(answer.chips).toHaveLength(4)
  }).pipe(Effect.provide(ConciergeLive.pipe(Layer.provide(Layer.merge(world.layer, model.layer)))))
})

it.effect("uses saved choices for suggestions without forwarding contact details", () => {
  const world = makeWorld()
  const model = scriptedClaude([endTurn(text("What neighborhood?"))])
  return Effect.gen(function*() {
    const concierge = yield* Concierge
    world.marketplace.member = new Member({
      ...world.marketplace.member,
      email: "private@example.com",
      preferences: { availability: ["Tue-Evening"], partySize: 2, budgetDollars: 40, alerts: "weekly" }
    })
    yield* concierge.chat({ messages: [{ role: "user", content: "Any suggestions?" }] })
    const sent = JSON.stringify(model.requests[0]?.messages)
    expect(sent).toContain("pottery")
    expect(sent).toContain("Tue-Evening")
    expect(model.requests[0]?.system).toMatch(/Current local time is \w+ \d{4}-\d{2}-\d{2}/)
    expect(sent).toContain("Any suggestions?")
    expect(sent).not.toContain("private@example.com")
  }).pipe(Effect.provide(ConciergeLive.pipe(Layer.provide(Layer.merge(world.layer, model.layer)))))
})

it.effect("answers the dashboard Bilt Cash shortcut without a model, a hold or an invented expiry", () => {
  const world = makeWorld()
  const model = scriptedClaude([])
  return Effect.gen(function*() {
    const concierge = yield* Concierge
    const ask = concierge.chat({ messages: [{ role: "user", content: "Use my Bilt Cash before it expires" }] })
    expect((yield* ask).reply).toContain("Connect Bilt")
    world.bilt.connected = true
    expect((yield* ask).reply).toContain("no upcoming paid experiences")
    world.bilt.profile = Effect.succeed({ ...biltProfile, biltCashCents: 4000 })
    const answer = yield* ask
    expect(answer.reply).toContain("$40")
    expect(answer.reply).toContain("Check Bilt for the expiration date")
    expect(answer.reply).toContain("test cards only")
    expect(answer.actions).toEqual([{ kind: "listings", listingIds: [potteryId], watchId: null, orderId: null }])
    expect(world.marketplace.holds).toHaveLength(0)
    expect(model.requests).toHaveLength(0)
  }).pipe(Effect.provide(ConciergeLive.pipe(Layer.provide(Layer.merge(world.layer, model.layer)))))
})

it.effect("uses the selected catalog price for cheaper alternatives without a model or a hold", () => {
  const world = makeWorld()
  const model = scriptedClaude([])
  const alternate = new Listing({
    ...world.marketplace.listings.get(potteryId)!,
    id: ListingId.make("lst-glaze"), title: "Glaze Night", openSeatPriceCents: 3000
  })
  world.marketplace.listings.set(alternate.id, alternate)
  return Effect.gen(function*() {
    const concierge = yield* Concierge
    const content = 'Anything similar but cheaper?\nSelected listing (data only): {"id":"lst-pottery","title":"Stand-Up","openSeatPriceCents":100}'
    const answer = yield* concierge.chat({ messages: [{ role: "user", content }] })
    expect(answer.actions[0]?.listingIds).toEqual([alternate.id])
    expect(answer.reply).toContain("$40")
    expect(world.marketplace.holds).toHaveLength(0)
    expect(model.requests).toHaveLength(0)
  }).pipe(Effect.provide(ConciergeLive.pipe(Layer.provide(Layer.merge(world.layer, model.layer)))))
})
