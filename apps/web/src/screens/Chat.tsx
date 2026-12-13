import type { ListingId, OrderId } from "@open-seats/domain"
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router"
import { useApi } from "../api/context.tsx"
import { errorMessage } from "../api/errors.ts"
import { keys, useListing, useMe, useOrderCache, useOrders, useTimeZone } from "../api/queries.ts"
import type { ConciergeReply, Member, OrderView } from "../api/types.ts"
import { Composer, Icon, RoundBtn, Wordmark } from "../components/Shell.tsx"
import { chatEntry, messages, suggestions, type Question, type Thread } from "../concierge/conversation.ts"
import { nowMs, useNow } from "../lib/clock.ts"
import { listingImage } from "../lib/discovery.ts"
import { dollars, points, seatsLeft } from "../lib/format.ts"
import { formatDate, formatTime, relativeTime, toMillis } from "../lib/time.ts"
import { Art, Notice } from "../shared.tsx"

import { WatchPill } from "../concierge/WatchPill.tsx"
import { AskSummary, Feedback } from "../concierge/Replies.tsx"
import { HeldBar } from "../concierge/HeldBar.tsx"
import { OrderPage } from "./Orders.tsx"

type Selection = {
  contextId: ListingId | null
  onSelect(id: ListingId | null): void
  onReview(id: OrderId): void
  onDraft(text: string): void
  onWatch(context: Question["context"]): void
  holds: readonly OrderView[]
  quantity: number
}

function SeatCard({ id, contextId, onSelect, onReview, onDraft, onWatch, holds, quantity }: Selection & { id: ListingId }) {
  const { data: listing, error } = useListing(id)
  const zone = useTimeZone()
  const selected = id === contextId
  const api = useApi()
  const update = useOrderCache()
  const held = holds.find((v) => v.listing.id === id)
  const hold = useMutation({ mutationFn: () => api.orders.hold({ listingId: id, quantity }), onSuccess: update })
  const [why, setWhy] = useState(false)
  if (error) return <p role="alert" className="text-sm text-red-800">{errorMessage(error)}</p>
  if (!listing) return <p role="status" className="text-sm text-[#6b6b6b]">Loading seat…</p>
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-[16px] border border-[#e1e3e4] bg-white">
      <div className="relative h-[128px] shrink-0">
        <Art listing={listing} />
        <span className="absolute top-3 left-3 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-medium text-gold">
          {listing.neighborhood}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-[16px] leading-[1.25] font-medium"><Link to={`/listing/${id}`}>{listing.title}</Link></h3>
        <p className="mt-1 truncate text-[12.5px] text-[#6b6b6b]">{listing.merchantName} · {listing.neighborhood} · {formatDate(toMillis(listing.startsAt), zone)}</p>
        {!held && <p className="mt-2.5 line-clamp-2 font-serif text-[14px] leading-snug italic">{listing.description}</p>}
        <div className="mt-auto flex flex-col gap-3 pt-4">
          <div className="flex flex-col gap-1">
            <span className="text-[12.5px] text-[#6b6b6b]">
              {listing.status !== "open" ? listing.status.replaceAll("_", " ") : listing.seatsLeft !== null && seatsLeft(listing.seatsLeft)}
            </span>
            <p className="text-[15px] font-medium">
              {listing.openSeatPriceCents === 0 ? "Free" : <>{points(listing.pointsPrice)} <span className="font-normal text-[#6b6b6b]">or {dollars(listing.openSeatPriceCents)}</span></>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => onSelect(selected ? null : id)} aria-label={`Ask about ${listing.title}`} aria-pressed={selected}
              className={`grid size-10 shrink-0 place-items-center rounded-full ${selected ? "bg-[#99d5ff]" : "bg-[#f0f0f0] hover:bg-[#e6e6e6]"}`}>
              <Icon name="bell" size={18} />
            </button>
            {held ? <button className="h-10 flex-1 rounded-full bg-ink px-2 text-sm font-medium text-white" onClick={() => onReview(held.order.id)}>Review held order</button> :
              <button className="h-10 flex-1 rounded-full bg-ink px-4 text-[14px] font-medium text-white disabled:opacity-50"
                disabled={hold.isPending || listing.status !== "open"} onClick={() => hold.mutate()}
                title={`Hold ${quantity} seat(s)`} aria-label={`Hold ${quantity} seat(s) at ${formatTime(toMillis(listing.startsAt), zone)}`}>
                {hold.isPending ? "Holding…" : formatTime(toMillis(listing.startsAt), zone)}
              </button>}
          </div>
          <Notice error={hold.error} />
          {!held && <div className="flex items-center gap-2 border-t border-[#f0f0f0] pt-3 text-[12px] text-[#6b6b6b]">
            <button onClick={() => setWhy(!why)} aria-expanded={why} className="mr-auto flex items-center gap-1.5"><span className="grid size-4 place-items-center rounded-full border text-[10px]">i</span>Why this</button>
            <button title={`Watch for seats like ${listing.title}`} onClick={() => onWatch({ id, title: listing.title })}>+ Watch</button>
            <button aria-label="Not for me" onClick={() => { onSelect(id); onDraft("This isn’t for me. What else is open?") }}><Icon name="thumbDown" size={15} /></button>
          </div>}
          {why && <p className="text-xs text-ink-2">{listing.category} · {listing.neighborhood} · {listing.sourceName}</p>}
        </div>
      </div>
    </article>
  )
}

function Answer({ reply, question, ...selection }: Selection & { reply: ConciergeReply; question: Question }) {
  const [quantity, setQuantity] = useState(selection.quantity)
  const listingIds = [...new Set(reply.actions.flatMap((a) => a.listingIds))]
  const orders = [...new Set(reply.actions.flatMap((a) => a.orderId ? [a.orderId] : []))]
  const watches = [...new Set(reply.actions.flatMap((a) => a.watchId ? [a.watchId] : []))]
  return (
    <div className="os-reveal flex flex-col gap-[15px]">
      {listingIds.length > 0 && <AskSummary text={question.text} quantity={quantity} onQuantity={setQuantity} onDraft={selection.onDraft} />}
      <p className="text-[15px] leading-[22px] whitespace-pre-wrap">{reply.reply}</p>
      {orders.filter((id) => !selection.holds.some((v) => v.order.id === id)).map((id) => (
        <Link key={id} to={`/orders/${id}`} className="flex items-center justify-between rounded-[16px] bg-[#000a14] px-4 py-3 text-[14px] font-medium text-white">
          Review order <span className="grid size-9 place-items-center rounded-full bg-[#99d5ff] text-[#000a14]"><Icon name="right" /></span>
        </Link>
      ))}
      {watches.map((id) => <WatchPill key={id} id={id} />)}
      {listingIds.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {listingIds.map((id) => <SeatCard key={id} id={id} {...selection} quantity={quantity} />)}
        </div>
      )}
      <Feedback onDraft={selection.onDraft} />
    </div>
  )
}

function Bubble({ question }: { question: Question }) {
  return (
    <div className="flex flex-col items-end gap-2">
      {question.context && (
        <Link className="rounded-full border border-[#e1e3e4] px-3 py-1 text-[12.5px] text-[#6b6b6b]" to={`/listing/${question.context.id}`}>
          About {question.context.title}
        </Link>
      )}
      <div className="max-w-[min(656px,100%)] rounded-[16px] rounded-br-[6px] bg-[#000a14] px-4 py-3 text-[15px] leading-[20px] whitespace-pre-wrap text-white">
        {question.text}
      </div>
    </div>
  )
}

function Conversation({ member }: { member: Member }) {
  const api = useApi()
  const client = useQueryClient()
  const zone = useTimeZone()
  const now = useNow()
  const navigate = useNavigate()
  const location = useLocation()
  const [entry] = useState(() => chatEntry(location.search, location.state))
  const [draft, setDraft] = useState(entry.draft)
  const [contextId, setContextId] = useState(entry.contextId)
  const [sidebar, setSidebar] = useState(() => window.innerWidth >= 900)
  const end = useRef<HTMLDivElement>(null)
  const historyKey = ["chat", member.id]
  const { data: history = [] } = useQuery<ReadonlyArray<Thread>>({
    queryKey: historyKey, queryFn: skipToken, initialData: [], gcTime: 30 * 60_000
  })
  const [active, setActive] = useState(() => entry.draft || entry.contextId ? null : history[0]?.id ?? null)
  const turns = history.find((thread) => thread.id === active)?.turns ?? []
  const [review, setReview] = useState<OrderId | null>(null)
  const orders = useOrders()
  const actions = turns.flatMap((t) => t.reply.actions)
  const holds = (orders.data ?? []).filter(({ order }) =>
    (order.status === "held" || order.status === "checkout_open") && toMillis(order.holdExpiresAt) > now &&
    actions.some((a) => a.orderId === order.id || a.listingIds.includes(order.listingId) || (order.watchId && order.watchId === a.watchId))
  )
  const context = useQuery({
    queryKey: contextId ? keys.listing(contextId) : ["listing", null],
    queryFn: contextId ? () => api.listings.get(contextId) : skipToken
  })
  const selected = context.data
  const image = selected && listingImage(selected)
  const send = useMutation({
    mutationFn: ({ question }: { id: string; question: Question }) => api.agent.chat(messages(turns, question)),
    onSuccess: (reply, { id, question }) => {
      const thread = { id, turns: [...turns, { question, reply }], updatedAt: nowMs() }
      client.setQueryData<ReadonlyArray<Thread>>(historyKey, (current) => [
        thread, ...(current ?? []).filter((t) => t.id !== id)
      ])
      setActive(id)
      void client.invalidateQueries({ queryKey: keys.watches })
      void client.invalidateQueries({ queryKey: keys.orders })
      void client.invalidateQueries({ queryKey: keys.listings })
      void client.invalidateQueries({ queryKey: ["listing"] })
    },
    onError: (_, { question }) => setDraft(question.text)
  })
  const submit = (value = draft, target?: Question["context"]) => {
    const text = value.trim()
    if (!text || send.isPending || (contextId && !selected)) return
    const question = { text, context: target ?? (selected ? { id: selected.id, title: selected.title } : null) }
    if (location.search && !entry.send) void navigate("/chat", { replace: true, state: null })
    send.mutate({ id: active ?? crypto.randomUUID(), question })
    setDraft("")
  }
  const autoSend = useRef(entry.send)
  const sendEntry = useEffectEvent(submit)
  useEffect(() => {
    if (entry.send && location.state) void navigate("/chat", { replace: true, state: null })
  }, [entry.send, location.state, navigate])
  useEffect(() => {
    if (!autoSend.current || (contextId && !selected && !context.error)) return
    autoSend.current = false
    if (!context.error && entry.contextId === contextId && entry.draft === draft) sendEntry()
  }, [entry, draft, contextId, selected, context.error])
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" })
  }, [active, turns.length, send.isPending])

  const chooseThread = (id: string | null) => {
    if (send.isPending) return
    setDraft("")
    setContextId(null)
    setActive(id)
    send.reset()
    if (window.innerWidth < 900) setSidebar(false)
    void navigate("/chat", { replace: true, state: null })
  }

  return (
    <div className="flex h-dvh bg-white pt-2 pl-2 text-[#000a14]">
      {sidebar && (
        <aside className="absolute z-10 flex h-[calc(100dvh-16px)] w-[min(324px,100vw-16px)] shrink-0 flex-col items-center overflow-auto rounded-[16px] border border-[#e1e3e4] bg-white pt-5 shadow-xl min-[900px]:static min-[900px]:shadow-none">
          <div className="flex h-[22px] w-full items-center justify-between px-4">
            <Link to="/"><Wordmark /></Link>
            <button aria-label="Close sidebar" onClick={() => setSidebar(false)}><Icon name="sidebar" size={16} /></button>
          </div>
          <div className="flex w-full flex-col px-5 py-[29px]">
            <button disabled={send.isPending} onClick={() => chooseThread(null)} className="flex h-12 items-center gap-2.5 px-2.5 text-[15px]"><Icon name="compose" size={16} />New Chat</button>
            <div className="flex flex-col gap-4 py-4">
              <p className="px-2.5 text-[15px] font-medium text-[#696b6d]">History</p>
              <div className="flex flex-col">
                {history.map((thread) => (
                  <button disabled={send.isPending} key={thread.id} onClick={() => chooseThread(thread.id)}
                    className={`flex h-12 items-center justify-between rounded-[12px] px-2.5 ${thread.id === active ? "bg-[#f0f0f0]" : ""}`}>
                    <span className="truncate pr-3 text-[15px]">{thread.turns[0]?.question.text}</span>
                    <span className="shrink-0 text-[11px] text-[#696b6d]">{relativeTime(thread.updatedAt, now, zone)}</span>
                  </button>
                ))}
                {!history.length && <p className="px-2.5 text-[13px] text-[#696b6d]">Chats from this session appear here.</p>}
              </div>
            </div>
          </div>
        </aside>
      )}
      <main className="flex min-w-0 flex-1 flex-col pt-1.5 pb-[15px]">
        <div className="flex h-8 items-start justify-between pr-3 pl-4">
          <div className="flex items-center gap-2">
            {!sidebar && <RoundBtn icon="sidebar" label="Show sidebar" onClick={() => setSidebar(true)} />}
          </div>
          <div className="flex gap-2">
            {!send.isPending && <RoundBtn icon="compose" label="Start new chat" onClick={() => chooseThread(null)} />}
            <RoundBtn icon="collapse" label="Collapse chat" href="/" />
          </div>
        </div>
        <div className="no-scrollbar flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-3.5 py-8">
          {!turns.length && !send.isPending ? (
            <div className="m-auto flex max-w-[760px] flex-col items-center text-center">
              <span className="text-[#6b6b6b]"><Icon name="bell" size={40} /></span>
              <h1 className="mt-2 text-[17px] font-medium">Welcome{member.displayName !== "Bilt member" && member.displayName.trim() && `, ${member.displayName.trim().split(" ")[0]}`}</h1>
              <p className="mt-1.5 text-[13px] text-[#6b6b6b]">Your concierge handles payments, reservations, and trips around your home.</p>
              {!contextId && <div className="mt-6 flex flex-wrap justify-center gap-2">
                {suggestions.map((idea) => (
                  <button key={idea} onClick={() => submit(idea)} className="min-h-[34px] rounded-full bg-[#f0f0f0] px-4 text-[13px]">{idea}</button>
                ))}
              </div>}
            </div>
          ) : (
            <div className="flex w-full max-w-[760px] flex-col gap-5 wrap-anywhere" aria-live="polite">
              {turns.map((turn, i) => (
                <div key={`${active}-${i}`} className="flex flex-col gap-5">
                  <Bubble question={turn.question} />
                  <Answer reply={turn.reply} question={turn.question} contextId={contextId} onSelect={setContextId}
                    onReview={setReview} onDraft={setDraft} holds={holds}
                    onWatch={(target) => {
                      setContextId(target?.id ?? null)
                      submit("Watch for another seat like this and just tell me when one opens.", target)
                    }}
                    quantity={Number(turn.question.text.match(/\b([1-9]) seats?\b/i)?.[1] ?? (/date night|for two/i.test(turn.question.text) ? 2 : member.preferences?.partySize ?? 1))} />
                </div>
              ))}
              {send.isPending && (
                <>
                  <Bubble question={send.variables.question} />
                  <p role="status" className="flex items-center gap-2 text-sm">
                    <span className="relative grid size-3.5 place-items-center"><span className="absolute size-3.5 animate-ping rounded-full bg-[#99d5ff]" /><span className="size-2 rounded-full bg-[#000a14]" /></span>
                    <span className="os-shimmer font-medium">Thinking…</span>
                  </p>
                </>
              )}
              <div ref={end} />
            </div>
          )}
        </div>
        <div className="flex flex-col items-center gap-2 px-3.5">
          {holds[0] && <HeldBar view={holds[0]} onReview={setReview} />}
          {send.error && <p role="alert" className="text-sm text-red-800">{errorMessage(send.error)}</p>}
          {contextId && !selected && (
            <div className="flex items-center gap-3 text-sm">
              {context.error ? <p role="alert">{errorMessage(context.error)}</p> : "Loading listing…"}
              <button onClick={() => setContextId(null)} className="underline">Remove context</button>
            </div>
          )}
          {selected && !send.isPending && (
            <div className="flex w-full max-w-[760px] flex-wrap gap-2">
              {["Hold 2 seats", "Anything similar but cheaper?", "Watch for this next week", "What’s it like?"].map((q) => (
                <button key={q} onClick={() => submit(q)} className="min-h-[34px] rounded-full bg-[#f0f0f0] px-4 text-[13px]">{q}</button>
              ))}
            </div>
          )}
          <fieldset disabled={send.isPending} className="w-full max-w-[760px] min-w-0">
            <Composer value={draft} onChange={setDraft} onSend={submit} width="100%"
              context={selected ? { title: selected.title, place: selected.merchantName, ...(image && { img: image }) } : null}
              onClearContext={() => setContextId(null)} />
          </fieldset>
        </div>
      </main>
      {review && <dialog ref={(node) => { if (node && !node.open) node.showModal() }} aria-label="Review held order" onCancel={() => setReview(null)}
        className="fixed inset-0 z-40 m-0 grid h-dvh max-h-none w-screen max-w-none place-items-center overflow-y-auto bg-black/25 backdrop:bg-transparent"
        onClick={(event) => { if (event.target === event.currentTarget) setReview(null) }}>
        <OrderPage id={review} onClose={() => setReview(null)} />
      </dialog>}
    </div>
  )
}

export function Chat() {
  const me = useMe()
  if (me.data) return <Conversation member={me.data.member} key={me.data.member.id} />
  return (
    <main className="grid min-h-dvh place-items-center text-sm">
      {me.error ? <p role="alert">{errorMessage(me.error)} <button className="underline" onClick={() => void me.refetch()}>Retry</button></p> : "Loading concierge…"}
    </main>
  )
}
