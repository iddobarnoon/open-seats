import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "react-router"
import { useApi } from "../api/context.tsx"
import { keys, useListing, useTimeZone, useWatches } from "../api/queries.ts"
import type { ChatMessage, ConciergeAction, Watch } from "../api/types.ts"
import type { ListingId } from "@open-seats/domain"
import { categoryLabel } from "../lib/category.ts"
import { formatWindow, toMillis } from "../lib/time.ts"
import { ActivityFeed, Notice, PageHeading, Result } from "../shared.tsx"

const examples = [
  "Find a pottery seat on Thursday between 5 and 9 pm and hold it for me.",
  "Watch for live music this weekend under 3,000 points."
]

function WatchCard({ watch }: { watch: Watch }) {
  const zone = useTimeZone()
  const api = useApi()
  const client = useQueryClient()
  const change = useMutation({
    mutationFn: (action: "pause" | "resume" | "cancel") => api.watches[action](watch.id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.watches })
  })
  return (
    <article className="watch" id={"watch-" + watch.id}>
      <div className="row">
        <span className="badge">{watch.status}</span>
        {watch.fulfilledOrderId && <Link to={"/orders/" + watch.fulfilledOrderId}>View held seat →</Link>}
      </div>
      <h3>{watch.rule.summary}</h3>
      <div className="tags">
        <span>{watch.rule.autoHold ? "Auto-hold on" : "Notify only"}</span>
        {watch.rule.categories.map((c) => (
          <span key={c}>{categoryLabel(c)}</span>
        ))}
        {watch.rule.windows.map((w, i) => (
          <span key={i}>{formatWindow(toMillis(w.startsAt), toMillis(w.endsAt), zone)}</span>
        ))}
      </div>
      {(watch.status === "active" || watch.status === "paused") && (
        <div className="buttons">
          <button
            disabled={change.isPending}
            onClick={() => change.mutate(watch.status === "paused" ? "resume" : "pause")}
          >
            {watch.status === "paused" ? "Resume" : "Pause"}
          </button>
          <button disabled={change.isPending} onClick={() => change.mutate("cancel")}>
            Cancel watch
          </button>
        </div>
      )}
      <Notice error={change.error} />
    </article>
  )
}
function ListingLink({ id }: { id: ListingId }) {
  const listing = useListing(id)
  return (
    <Link className="action-link" to={"/listing/" + id}>
      {listing.data?.title ?? "View listing"} →
    </Link>
  )
}
function Chat() {
  const api = useApi()
  const client = useQueryClient()
  const [messages, setMessages] = useState<Array<ChatMessage & { actions?: ReadonlyArray<ConciergeAction> }>>([])
  const [draft, setDraft] = useState("")
  const send = useMutation({
    mutationFn: () =>
      api.agent.chat([
        ...messages.map(({ role, content }) => ({ role, content })),
        { role: "user", content: draft.trim() }
      ]),
    onSuccess: (reply) => {
      setMessages((prev) => [
        ...prev,
        { role: "user", content: draft.trim() },
        { role: "assistant", content: reply.reply, actions: reply.actions }
      ])
      setDraft("")
      void client.invalidateQueries({ queryKey: keys.watches })
      void client.invalidateQueries({ queryKey: keys.orders })
    }
  })
  return (
    <section className="panel">
      <span className="eyebrow">Concierge</span>
      <h2>Ask about a seat</h2>
      <div aria-live="polite">
        {messages.map((m, i) => (
          <div className="message" key={i}>
            <b>{m.role === "user" ? "You" : "Seat agent"}</b>
            <p>{m.content}</p>
            {m.actions?.map((a, j) => (
              <div className="buttons" key={j}>
                {a.listingIds.map((id) => (
                  <ListingLink key={id} id={id} />
                ))}
                {a.orderId && <Link to={"/pay/" + a.orderId}>Review held order →</Link>}
                {a.watchId && <a href={"#watch-" + a.watchId}>View watch →</a>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (draft.trim()) send.mutate()
        }}
      >
        <label>
          Your message
          <textarea
            placeholder="What’s open near me?"
            required
            value={draft}
            disabled={send.isPending}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button disabled={send.isPending || !draft.trim()}>{send.isPending ? "Thinking…" : "Send message"}</button>
      </form>
      <Notice error={send.error} />
    </section>
  )
}

export function Agent() {
  const api = useApi()
  const client = useQueryClient()
  const [prompt, setPrompt] = useState("")
  const watches = useWatches()
  const create = useMutation({
    mutationFn: () => api.watches.create(prompt.trim()),
    onSuccess: () => {
      setPrompt("")
      void client.invalidateQueries({ queryKey: keys.watches })
      void client.invalidateQueries({ queryKey: keys.orders })
    }
  })
  return (
    <>
      <PageHeading kicker="Watches and concierge" title="Your seat agent" />
      <div className="split">
        <div className="stack">
          <section className="panel">
            <h2>Tell the agent when you’re free</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (prompt.trim()) create.mutate()
              }}
            >
              <label>
                Watch for a seat
                <textarea
                  required
                  value={prompt}
                  disabled={create.isPending}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={examples[0]}
                />
              </label>
              <div className="examples">
                {examples.map((ex, i) => (
                  <button key={ex} type="button" onClick={() => setPrompt(ex)}>
                    {i === 0 ? "Thursday pottery" : "Weekend music"}
                  </button>
                ))}
              </div>
              <button className="primary" disabled={!prompt.trim() || create.isPending}>
                {create.isPending ? "Creating…" : "Create watch"}
              </button>
            </form>
            <Notice error={create.error} />
          </section>
          <section className="panel">
            <h2>Your watches</h2>
            <Result query={watches}>
              {(rows) =>
                rows.length ? rows.map((w) => <WatchCard key={w.id} watch={w} />) : <p>No watches yet.</p>
              }
            </Result>
          </section>
          <Chat />
        </div>
        <ActivityFeed />
      </div>
    </>
  )
}
