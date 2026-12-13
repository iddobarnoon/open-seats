import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router"
import { useApi } from "../api/context.tsx"
import { errorMessage } from "../api/errors.ts"
import { keys, useMe, useTimeZone } from "../api/queries.ts"
import type { Member } from "../api/types.ts"
import { Composer, Icon, RoundBtn, Wordmark } from "../components/Shell.tsx"
import { chatEntry, messages, suggestions, type Question, type Thread } from "../concierge/conversation.ts"
import { checkoutThread } from "../concierge/checkout.ts"
import { Answer } from "../concierge/Answer.tsx"
import { nowMs, useNow } from "../lib/clock.ts"
import { listingImage } from "../lib/experiencePhotos.ts"
import { relativeTime } from "../lib/time.ts"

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
  const [restored] = useState(() => checkoutThread(member.id, new URLSearchParams(location.search).get("order") ?? ""))
  const historyKey = ["chat", member.id]
  const { data: history = [] } = useQuery<ReadonlyArray<Thread>>({
    queryKey: historyKey, queryFn: skipToken, initialData: restored ? [restored] : [], gcTime: 30 * 60_000
  })
  const [active, setActive] = useState(() => entry.draft || entry.contextId ? null : history[0]?.id ?? null)
  const turns = history.find((thread) => thread.id === active)?.turns ?? []
  const context = useQuery({
    queryKey: contextId ? keys.listing(contextId) : ["listing", null],
    queryFn: contextId ? () => api.listings.get(contextId) : skipToken
  })
  const selected = context.data
  const image = selected && listingImage(selected)
  const send = useMutation({
    mutationFn: ({ question }: { id: string; question: Question }) => api.agent.chat(messages(turns, question)),
    onSuccess: (reply, { id, question }) => {
      client.setQueryData<ReadonlyArray<Thread>>(historyKey, (current) => [
        { id, turns: [...(current?.find(t => t.id === id)?.turns ?? []), { question, reply }], updatedAt: nowMs() }, ...(current ?? []).filter((t) => t.id !== id)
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
                  <button key={idea} onClick={() => submit(idea)} className="h-9 rounded-full border border-line bg-white px-3.5 text-[14px] font-medium hover:border-ink-3">{idea}</button>
                ))}
              </div>}
            </div>
          ) : (
            <div className="flex w-full max-w-[760px] flex-col gap-5 wrap-anywhere" aria-live="polite">
              {turns.map((turn, i) => (
                <div key={`${active}-${i}`} className="flex flex-col gap-5">
                  <Bubble question={turn.question} />
                  <Answer turn={turn} pending={send.isPending} contextId={contextId} select={setContextId}
                    onDraft={setDraft} send={value => submit(value)}
                    remember={update => client.setQueryData<readonly Thread[]>(historyKey, prev => prev?.map(t => t.id !== active ? t : {
                      ...t, turns: t.turns.map((v, n) => n === i ? { ...v, ...update } : v)
                    }))}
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
                <button key={q} onClick={() => submit(q)} className="h-9 rounded-full border border-line bg-white px-3.5 text-[14px] font-medium hover:border-ink-3">{q}</button>
              ))}
            </div>
          )}
          <fieldset disabled={send.isPending || (!!contextId && !selected)} className="w-full max-w-[760px] min-w-0">
            <Composer value={draft} onChange={setDraft} onSend={submit} width="100%"
              context={selected ? { title: selected.title, place: selected.merchantName, ...(image && { img: image }) } : null}
              onClearContext={() => setContextId(null)} />
          </fieldset>
        </div>
      </main>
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
