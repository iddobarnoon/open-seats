import { Schema as S } from "effect"
import { ListingId, OrderId, WatchId } from "./Ids.ts"

const strings = S.Array(S.String)
const step = S.Struct({ q: S.String, options: strings, suggested: S.String })
const draft = S.Struct({
  what: S.String, day: S.String, time: S.String, where: S.String,
  seats: S.Int, maxPrice: S.NullOr(S.Number), act: S.Literals(["tell", "save"]),
  fromMember: strings
})
export type WatchDraft = typeof draft.Type

// Only references cross the model boundary. Prices, times and status come from Marketplace.
export const ConciergeBlock = S.Union([
  S.Struct({ type: S.Literal("picks"), module: S.Literals(["timeline", "map", "points", "none"]),
    items: S.Array(S.Struct({ listingId: ListingId, why: S.String, tag: S.String })) }),
  S.Struct({ type: S.Literal("listing"), listingId: ListingId, why: S.String }),
  S.Struct({ type: S.Literal("question"), question: S.String, options: strings }),
  S.Struct({ type: S.Literal("form"), title: S.String, questions: S.Array(step), submit: S.String }),
  S.Struct({ type: S.Literal("setPlace"), kind: S.Literals(["home", "work"]), suggestions: strings }),
  S.Struct({ type: S.Literal("order"), listingId: ListingId, seats: S.Int }),
  S.Struct({ type: S.Literal("confirmation"), orderId: OrderId }),
  S.Struct({ type: S.Literal("receipt"), orderId: OrderId }),
  S.Struct({ type: S.Literal("watchOffer"), why: S.String, draft }),
  S.Struct({ type: S.Literal("watchDraft"), draft }),
  S.Struct({ type: S.Literal("watchStatus"), watchId: WatchId }),
  S.Struct({ type: S.Literal("starters"), options: strings })
])
export type ConciergeBlock = typeof ConciergeBlock.Type
export const GeneratedAnswer = S.Struct({ text: S.String, blocks: S.Array(ConciergeBlock), chips: strings })

export function watchDraft(what: string, seats = 1): WatchDraft {
  return { what, day: "This week", time: "", where: "", seats, maxPrice: null, act: "tell", fromMember: ["what"] }
}
