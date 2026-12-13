import { ConciergeBlock, watchDraft, type ConciergeAction, type ConciergeReply, type ListingId } from "@open-seats/domain"
import { Effect, Option, Schema } from "effect"
import type { Marketplace } from "../core/Marketplace.ts"

// Keep the grammar small enough for Claude alongside the search tools.
// The model encodes each variant's props separately. Decode each independently below.
const variants = ["picks", "listing", "question", "form", "setPlace", "order", "confirmation", "receipt", "watchOffer", "watchDraft", "watchStatus", "starters"] satisfies ConciergeBlock["type"][]
export const replySchema = {
  type: "object", additionalProperties: false, required: ["text", "blocks", "chips"],
  properties: {
    text: { type: "string" }, chips: { type: "array", items: { type: "string" } },
    blocks: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["type", "props"],
      properties: { type: { type: "string", enum: variants }, props: { type: "string" } }
    } }
  }
}
export const propGuide = `props is a JSON-encoded object string without type. Exact fields by type:
picks {module:"timeline"|"map"|"points"|"none",items:[{listingId,tag,why}]}
listing {listingId,why}; order {listingId,seats:number}; receipt or confirmation {orderId}
question {question,options:string[]}; form {title,questions:[{q,options:string[],suggested}],submit}
setPlace {kind:"work"|"home",suggestions:string[]}; starters {options:string[]}
watchStatus {watchId}; watchDraft {draft}; watchOffer {why,draft}
draft={what,day,time,where,seats:number,maxPrice:number|null,act:"tell"|"save",fromMember:string[]}. Unmarked values are strings.`
const wire = Schema.decodeUnknownOption(Schema.Struct({
  type: Schema.String, props: Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json))
}))
const envelope = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
  text: Schema.String, blocks: Schema.Array(Schema.Unknown), chips: Schema.Array(Schema.String)
})))
const decode = Schema.decodeUnknownOption(ConciergeBlock)
const options = (values: readonly string[]) => [...new Set(values.map(v => v.trim()).filter(Boolean))].slice(0, 4)

export const generatedReply = Effect.fn("Concierge.generatedReply")(function*(
  market: Marketplace["Service"], text: string, actions: readonly ConciergeAction[], ask: string,
  selected: ListingId | undefined, searched: boolean
): Effect.fn.Return<ConciergeReply> {
  const result = Option.getOrUndefined(envelope(text))
  if (!result?.text.trim()) return { reply: "I couldn’t read that reply. Please try again.", actions: [] }
  const allowed = new Set(actions.filter(a => a.kind === "listings").flatMap(a => a.listingIds))
  if (selected) allowed.add(selected)
  const blocks: ConciergeBlock[] = []
  const ids = new Set<ListingId>()
  const checked = (id: ListingId) => allowed.has(id) && !ids.has(id)
  for (const raw of result.blocks) {
    if (blocks.length >= 3) break
    const parsed = Option.getOrUndefined(wire(raw))
    const b = parsed && Option.getOrUndefined(decode({ ...parsed.props, type: parsed.type }))
    if (!b || blocks.some(x => x.type === b.type)) continue
    switch (b.type) {
      case "picks": {
        const items = b.items.filter(item => {
          if (!checked(item.listingId) || ids.size >= 4) return false
          ids.add(item.listingId)
          return true
        })
        if (items.length) blocks.push({ ...b, items })
        break
      }
      case "order":
      case "listing":
        if (allowed.has(b.listingId) && (b.type !== "order" || (b.seats >= 1 && b.seats <= 8))) {
          ids.add(b.listingId)
          blocks.push(b)
        }
        break
      case "receipt":
      case "confirmation":
        if ((yield* market.listOrders).some(v => v.order.id === b.orderId && v.order.status === "confirmed" && v.order.booking?.outcome === "confirmed")) blocks.push(b)
        break
      case "watchStatus":
        if ((yield* market.listWatches).some(w => w.id === b.watchId)) blocks.push(b)
        break
      case "watchDraft":
      case "watchOffer":
        if (blocks.some(existing => existing.type === "watchOffer" || existing.type === "watchDraft")) break
        if (b.draft.what.trim() && b.draft.seats >= 1 && b.draft.seats <= 8 && (b.draft.maxPrice ?? 0) >= 0) blocks.push(b)
        break
      case "form":
        if (b.questions.length && b.questions.every(q => q.q.trim())) blocks.push({ ...b, questions: b.questions.slice(0, 6) })
        break
      case "starters":
      case "question":
        if (options(b.options).length && !(searched && b.type === "starters")) blocks.push({ ...b, options: options(b.options) })
        break
      case "setPlace": blocks.push({ ...b, suggestions: options(b.suggestions) })
    }
  }
  const picks = blocks.find(b => b.type === "picks")
  if (searched && blocks.length < 3 && ((picks && picks.items.length <= 2) || (!blocks.length && !allowed.size))) {
    if (!blocks.some(b => b.type === "watchOffer" || b.type === "watchDraft")) {
      blocks.push({ type: "watchOffer", why: "I can let you know when another seat opens.", draft: watchDraft(ask) })
    }
  }
  return {
    reply: result.text.trim(), blocks, chips: options(result.chips),
    actions: ids.size ? [{ kind: "listings", listingIds: [...ids], orderId: null, watchId: null }] : []
  }
})
