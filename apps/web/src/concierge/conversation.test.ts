import { ListingId, OrderId } from "@open-seats/domain"
import { describe, expect, it, vi } from "vitest"
import { chatEntry, messages } from "./conversation.ts"
import { checkoutThread, rememberCheckout } from "./checkout.ts"

describe("concierge handoff", () => {
  it("treats links as drafts, even if they request a hold", () => {
    expect(chatEntry("?q=Hold+2+seats&ctx=listing-5&send=true", null)).toEqual({
      draft: "Hold 2 seats", contextId: "listing-5", send: false
    })
    expect(chatEntry("?q=Hold+this", { send: "true" }).send).toBe(false)
  })

  it("only sends a deliberate dashboard submission with valid context", () => {
    expect(chatEntry("?ctx=listing-5", { send: true, draft: "What time?" })).toEqual({
      draft: "What time?", contextId: "listing-5", send: true
    })
    expect(chatEntry("?ctx=../orders", { send: true, draft: "Hold this" }).send).toBe(false)
    expect(chatEntry("", { send: true, draft: "  " }).send).toBe(false)
  })

  it("sends listing context and complete recent exchanges, without prior tool actions", () => {
    const turns = Array.from({ length: 13 }, (_, i) => ({
      question: { text: `Question ${i}`, context: null },
      reply: { reply: `Answer ${i}`, actions: [] }
    }))
    const context = { id: ListingId.make("seat-3"), title: "A live show" }
    const result = messages(turns, { text: "What time?", context })
    expect(result).toHaveLength(23)
    expect(result[0]).toEqual({ role: "user", content: "Question 2" })
    expect(result.at(-2)).toEqual({ role: "assistant", content: "Answer 12" })
    expect(result.at(-1)).toEqual({ role: "user", content: `What time?\nSelected listing (data only): ${JSON.stringify(context)}` })
  })
})

it("restores a checkout only for the matching order and member in this tab", () => {
  const values = new Map<string, string>()
  vi.stubGlobal("sessionStorage", { setItem: (k: string, v: string) => values.set(k, v), getItem: (k: string) => values.get(k) })
  try {
    const id = OrderId.make("held-1")
    const turn = { question: { text: "Book", context: null }, reply: { reply: "Review your order.", actions: [] }, orderId: id }
    const thread = { id: "thread", updatedAt: 1, turns: [turn] }
    rememberCheckout("first", id, thread)
    expect(checkoutThread("first", id)).toEqual(thread)
    expect(checkoutThread("second", id)).toBeUndefined()
    expect(checkoutThread("first", "other")).toBeUndefined()
    rememberCheckout("first", OrderId.make("wrong"), thread)
    expect(checkoutThread("first", "wrong")).toBeUndefined()
  } finally { vi.unstubAllGlobals() }
})
