import { ConciergeReply, ListingId, OrderId, WatchId } from "@open-seats/domain"
import { Option, Schema } from "effect"
import type { Thread } from "./conversation.ts"

// Only return to chat for an order launched from that member's conversation in this tab.
// The server still verifies payment. A redirect or stored record is never proof of payment.
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
  id: Schema.String, updatedAt: Schema.Number,
  turns: Schema.Array(Schema.Struct({
    question: Schema.Struct({ text: Schema.String, context: Schema.NullOr(Schema.Struct({ id: ListingId, title: Schema.String })) }),
    reply: ConciergeReply, previous: Schema.optionalKey(Schema.Array(OrderId)), orderId: Schema.optionalKey(OrderId), watchId: Schema.optionalKey(WatchId)
  }))
})))
const key = (member: string, order: string) => "concierge:return:" + member + ":" + order

export function rememberCheckout(member: string, id: OrderId, thread: Thread) {
  try {
    sessionStorage.setItem(key(member, id), JSON.stringify(thread))
  } catch { /* Storage unavailable. The default order return still verifies payment. */ }
}

export function checkoutThread(member: string, id: string): Thread | undefined {
  try {
    const thread = Option.getOrUndefined(decode(sessionStorage.getItem(key(member, id))))
    return thread?.turns.some(t => t.orderId === id || t.previous?.some(prev => prev === id)) ? thread : undefined
  } catch { return undefined }
}
