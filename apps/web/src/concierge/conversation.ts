import { DATE_NIGHT_PROMPT } from "@open-seats/domain/Discovery"
import { listingContextMarker } from "@open-seats/domain/Alternatives"
import { ListingId, type WatchId, type OrderId } from "@open-seats/domain"
import { Option, Schema } from "effect"
import type { ChatMessage, ConciergeReply, Listing } from "../api/types.ts"

export const suggestions = [
  DATE_NIGHT_PROMPT,
  "Book a SoulCycle class",
  "Any last-minute seats tonight near me?",
  "Watch for a pottery class Thursday night"
]

const submitted = Schema.decodeUnknownOption(Schema.Struct({
  send: Schema.Literal(true),
  draft: Schema.optional(Schema.String)
}))

export function chatEntry(search: string, state: unknown) {
  const query = new URLSearchParams(search)
  const submission = Option.getOrNull(submitted(state))
  const context = query.get("ctx")
  const contextId = context && /^[\w-]+$/.test(context) ? ListingId.make(context) : null
  const draft = submission?.draft ?? query.get("q") ?? ""
  return {
    draft,
    contextId,
    send: submission !== null && draft.trim().length > 0 && (!context || contextId !== null)
  }
}

export type Question = { text: string; context: Pick<Listing, "id" | "title"> | null }
export type Turn = { previous?: readonly OrderId[]; watchId?: WatchId; orderId?: OrderId; question: Question; reply: ConciergeReply }
export type Thread = { id: string; turns: ReadonlyArray<Turn>; updatedAt: number }

function message({ text, context }: Question): ChatMessage {
  return { role: "user", content: context ? `${text}${listingContextMarker}${JSON.stringify(context)}` : text }
}

export function messages(turns: ReadonlyArray<Turn>, question: Question): ChatMessage[] {
  // The server keeps 24 messages, starting with a user. Preserve complete exchanges.
  const history = turns.slice(-11).flatMap<ChatMessage>((turn) => [
    message(turn.question),
    { role: "assistant", content: turn.reply.reply }
  ])
  return [...history, message(question)]
}
