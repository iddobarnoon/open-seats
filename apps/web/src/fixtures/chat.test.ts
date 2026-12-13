import { DateTime } from "effect"
import { afterEach, expect, it, vi } from "vitest"
import { messages } from "../concierge/conversation.ts"
import { makeFixturesApi } from "./api.ts"
import { matches } from "./intent.ts"
import { getState, resetState } from "./state.ts"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("answers all four selected-card prompts without confusing the listing with a search", async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-12-13T21:00:00Z"))
  vi.stubGlobal("window", {
    sessionStorage: { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() },
    location: { origin: "http://localhost:5173" }, setTimeout
  })
  resetState()
  const api = makeFixturesApi()
  const before = getState().orders.length
  const cycling = api.agent.chat(messages([], { text: "Book a SoulCycle class", context: null }))
  await vi.advanceTimersByTimeAsync(1400)
  expect((await cycling).actions).toEqual([])
  expect(getState().orders).toHaveLength(before)
  const selected = getState().listings.find(l => l.title === "Bookbinding: Coptic Stitch Journal")!
  const ask = async (text: string) => {
    const pending = api.agent.chat(messages([], { text, context: { id: selected.id, title: selected.title } }))
    await vi.advanceTimersByTimeAsync(1400)
    return pending
  }
  const description = await ask("What’s it like?")
  expect(description.reply).toContain("96-page notebook")
  expect(description.actions).toEqual([])
  const alternatives = await ask("Anything similar but cheaper?")
  const ids = alternatives.actions[0]?.listingIds ?? []
  expect(ids.length).toBeGreaterThan(0)
  expect(ids).not.toContain(selected.id)
  for (const id of ids) {
    expect(getState().listings.find(l => l.id === id)?.openSeatPriceCents).toBeLessThan(selected.openSeatPriceCents)
  }
  const watch = await ask("Watch for this next week")
  const rule = getState().watches.find(w => w.id === watch.actions[0]?.watchId)!.rule
  expect(rule.autoHold).toBe(false)
  expect(rule.keywords).toEqual([selected.title])
  expect(DateTime.formatIso(rule.windows[0]!.startsAt)).toBe("2026-12-14T05:00:00.000Z")
  expect(DateTime.formatIso(rule.windows[0]!.endsAt)).toBe("2026-12-21T04:59:59.999Z")
  expect(matches(rule, selected, Date.now())).toBe(true)
  expect(matches(rule, { ...selected, title: "Other craft" }, Date.now())).toBe(false)
  const similar = await ask("Watch for another seat like this and just tell me when one opens.")
  const similarRule = getState().watches.find(w => w.id === similar.actions[0]?.watchId)!.rule
  expect(matches(similarRule, selected, Date.now())).toBe(false)
  const held = await ask("Hold 2 seats")
  expect(getState().orders.find(o => o.id === held.actions[0]?.orderId)).toMatchObject({
    quantity: 2, listingId: selected.id, amountCents: 8900, status: "held"
  })
  expect((await ask("Hold 2 seats")).actions).toEqual([])
})
