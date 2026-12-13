import { expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Concierge } from "../../src/agent/Concierge.ts"
import { ConciergeLive } from "../../src/agent/ConciergeLive.ts"
import { makeWorld, potteryId } from "../http/fakes.ts"
import { Member } from "@open-seats/domain"
import { callTools, endTurn, scriptedClaude, text, toolUse, toolResultsOf } from "./scriptedClaude.ts"

it.effect("returns invalid tool input to Claude, then issues a hold receipt exactly once", () => {
  const world = makeWorld()
  const model = scriptedClaude([
    callTools(toolUse("bad", "hold_seat", { quantity: 1 })),
    callTools(toolUse("hold", "hold_seat", { listing_id: potteryId, quantity: 1 }))
  ])
  return Effect.gen(function*() {
    const concierge = yield* Concierge
    const answer = yield* concierge.chat({ messages: [{ role: "user", content: "Hold the pottery seat for me." }] })
    expect(answer.reply).toContain("held until")
    expect(answer.actions.map(a => a.kind)).toEqual(["order_held"])
    expect(world.marketplace.holds).toHaveLength(1)
    expect(toolResultsOf(model.requests[1]!)[0]?.isError).toBe(true)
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
