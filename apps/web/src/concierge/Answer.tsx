import { useState } from "react"
import { watchDraft, type ConciergeBlock, type ListingId, type WatchId } from "@open-seats/domain"
import type { Turn } from "./conversation.ts"
import { Feedback } from "./Replies.tsx"
import { Choices, SetPlace, StepForm, WatchEditor } from "./Forms.tsx"
import { OrderCard, OrderDraft, Picks } from "./SeatBlocks.tsx"
import { WatchPill } from "./WatchPill.tsx"

export function Answer({ turn, quantity, contextId, select, send, onDraft, remember, pending }: {
  turn: Turn; quantity: number; contextId: ListingId | null; select(id: ListingId | null): void
  send(text: string): void; onDraft(text: string): void; remember(update: Partial<Turn>): void; pending: boolean
}) {
  const { reply, question } = turn
  const [draft, setDraft] = useState<{ id: ListingId; seats: number } | null>(null)
  const [cancelled, cancel] = useState(false)
  const fallback: ConciergeBlock[] = []
  const ids = [...new Set(reply.actions.flatMap(a => a.listingIds))].slice(0, 4)
  if (ids.length) {
    fallback.push({ type: "picks", module: /cash|points|budget/i.test(question.text) ? "points" : "timeline",
      items: ids.map(listingId => ({ listingId, tag: "", why: "" })) })
    if (ids.length <= 2) fallback.push({ type: "watchOffer", why: "", draft: watchDraft(question.text, quantity) })
  }
  const blocks = reply.blocks ?? fallback
  const proposal = blocks.find(b => b.type === "order")
  const current = draft ?? (proposal && !turn.orderId && !cancelled ? { id: proposal.listingId, seats: proposal.seats } : null)
  const review = (id: ListingId, seats: number) => { setDraft({ id, seats }); cancel(false) }
  const props = { contextId, select, quantity, review }
  const watch = (id: WatchId) => remember({ watchId: id })
  const receipt = blocks.find(b => b.type === "receipt" || b.type === "confirmation")
  function render(b: ConciergeBlock) {
    switch (b.type) {
      case "picks": return <Picks {...props} block={b} />
      case "listing": return <Picks {...props} single block={{ type: "picks", module: "none", items: [{ ...b, tag: "" }] }} />
      case "question": return <><p className="font-medium">{b.question}</p><Choices items={b.options} send={send} /></>
      case "form": return <StepForm block={b} send={send} />
      case "setPlace": return <SetPlace block={b} send={send} />
      case "starters": return <Choices items={b.options} send={send} />
      case "watchDraft":
      case "watchOffer": return turn.watchId ? <WatchPill id={turn.watchId} /> : <WatchEditor block={b} created={watch} />
      case "watchStatus": return <WatchPill id={b.watchId} />
      case "order":
      case "receipt":
      case "confirmation": return null
    }
  }
  return <div className="os-reveal flex flex-col gap-4">
    <p className="text-[15px] leading-[22px] whitespace-pre-wrap">{reply.reply.split("**").map((s,i) => i % 2 ? <strong key={i}>{s}</strong> : s)}</p>
    <fieldset disabled={pending} className="flex min-w-0 flex-col gap-4">
      {blocks.map((b,i) => <div className="contents" key={i}>{render(b)}</div>)}
      {receipt && <OrderCard id={receipt.orderId} receipt={blocks.some(b => b.type === "receipt")} />}
      {current && <OrderDraft key={current.id} id={current.id} quantity={current.seats}
        held={orderId => { setDraft(null); remember({ orderId, previous: [...(turn.previous ?? []), ...(turn.orderId ? [turn.orderId] : [])] }) }} cancel={() => { setDraft(null); cancel(true) }} />}
      {turn.previous?.map(id => <OrderCard key={id} id={id} />)}
      {turn.orderId && <OrderCard key={turn.orderId} id={turn.orderId} />}
      {!!reply.chips?.length && <Choices items={reply.chips} send={send} />}
      <Feedback onDraft={onDraft} />
    </fieldset>
  </div>
}
