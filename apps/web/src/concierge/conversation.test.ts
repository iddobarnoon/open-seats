import { ListingId } from "@open-seats/domain"
import { describe, expect, it } from "vitest"
import { chatEntry, messages } from "./conversation.ts"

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
