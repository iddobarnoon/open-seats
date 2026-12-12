import { expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Concierge } from "../../src/agent/Concierge.ts"
import { ConciergeLive } from "../../src/agent/ConciergeLive.ts"
import { makeWorld, potteryId } from "../http/fakes.ts"
import { callTools, scriptedClaude, toolUse, toolResultsOf } from "./scriptedClaude.ts"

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
