import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { ConciergeBlock, WatchDraft, WatchId } from "@open-seats/domain"
import { useApi } from "../api/context.tsx"
import { keys, useMe } from "../api/queries.ts"
import { Notice } from "../shared.tsx"
import { Icon } from "../components/Shell.tsx"
import { plural } from "../lib/format.ts"

export const pill = "rounded-full border border-line bg-white px-3.5 py-2 text-sm font-medium hover:border-ink-3 disabled:opacity-40"
export const primary = "rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white disabled:opacity-40"
const field = "w-full min-w-0 rounded-xl border border-line px-3 py-2 text-[15px] text-ink"
const box = "w-full max-w-[560px] rounded-[20px] border border-line p-5 text-sm"
type Block<T extends ConciergeBlock["type"]> = Extract<ConciergeBlock, { type: T }>
type Send = { send(text: string): void }

export function Choices({ items, send }: Send & { items: readonly string[] }) {
  return <div className="flex flex-wrap gap-2">{items.slice(0, 4).map((v, i) =>
    <button className={pill} key={i} onClick={() => send(v)}>{v}</button>)}</div>
}

export function StepForm({ block, send }: Send & { block: Block<"form"> }) {
  const [index, step] = useState(0)
  const [values, set] = useState(() => block.questions.map(q => q.suggested))
  const current = block.questions[index]
  if (!current) return null
  const choose = (v: string) => set(values.map((a, i) => i === index ? v : a))
  return <form className={box} onSubmit={e => {
    e.preventDefault()
    if (!values[index]?.trim()) return
    if (index < values.length - 1) step(index + 1)
    else send(block.questions.map((q, i) => q.q + " " + values[i]).join("\n"))
  }}>
    <div className="flex justify-between text-xs text-ink-2">{block.title}<span>{index + 1} of {values.length}</span></div>
    <progress className="mt-2 h-1 w-full accent-ink" value={index + 1} max={values.length} />
    <p className="my-4 text-lg font-semibold">{current.q}</p>
    <div className="flex flex-wrap gap-2">{current.options.map((v, i) => <button type="button" key={i} aria-pressed={values[index] === v}
      className={pill + " aria-pressed:ring-2 aria-pressed:ring-sky"} onClick={() => choose(v)}>{v}{v === current.suggested && " · Suggested"}</button>)}</div>
    <input aria-label={current.q} className={field + " mt-3"} value={values[index] ?? ""} placeholder="Your answer" onChange={e => choose(e.target.value)} />
    <div className="mt-4 flex justify-between"><button type="button" disabled={!index} className={pill} onClick={() => step(index - 1)}>Back</button>
      <button disabled={!values[index]?.trim()} className={primary}>{index + 1 === values.length ? block.submit || "Show picks" : "Next"}</button></div>
  </form>
}

export function SetPlace({ block, send }: Send & { block: Block<"setPlace"> }) {
  const api = useApi()
  const client = useQueryClient()
  const member = useMe().data?.member
  const [place, set] = useState("")
  const save = useMutation({
    mutationFn: () => api.me.update(block.kind === "home" ? { homeNeighborhood: place.trim() } : {
      preferences: { ...(member?.preferences ?? { availability: [], partySize: 1, budgetDollars: null, alerts: "daily" }), workNeighborhood: place.trim() }
    }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: keys.me })
      send("Show me options near " + place.trim() + " for that request.")
    }
  })
  return <fieldset disabled={save.isPending} className={box}>
    <label>Which neighborhood is {block.kind}?<input className={field + " my-3"} maxLength={160} value={place} onChange={e => set(e.target.value)} /></label>
    <Choices items={block.suggestions} send={set} />
    <button className={primary + " mt-3"} disabled={!place.trim() || !member} onClick={() => save.mutate()}>Save as {block.kind}</button>
    <Notice error={save.error} />
  </fieldset>
}

export function WatchEditor({ block, created }: { block: Block<"watchDraft" | "watchOffer">; created(id: WatchId): void }) {
  const [d, set] = useState<WatchDraft>(block.draft)
  const [edit, toggle] = useState(block.type === "watchDraft")
  const [off, dismiss] = useState(false)
  const api = useApi()
  const client = useQueryClient()
  const criteria = [d.what, d.day, d.time, d.where, plural(d.seats, "seat"), d.maxPrice === null ? "" : "up to $" + d.maxPrice + " per seat"].filter(Boolean)
  const create = useMutation({
    mutationFn: () => api.watches.create("Watch for " + criteria.join(", ") + ". " + (d.act === "save" ? "Hold it for me." : "Just tell me."), d.act === "save"),
    onSuccess: w => {
      created(w.id)
      for (const queryKey of [keys.watches, keys.orders, keys.listings]) void client.invalidateQueries({ queryKey })
    }
  })
  if (off) return <p className="text-sm text-ink-2">OK, no watch. Ask me anytime.</p>
  return <fieldset disabled={create.isPending || create.isSuccess} className={box}>
    <div className="flex gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-info text-blue"><Icon name="bell" size={16} /></span>
      <div><h3 className="text-[15px] font-semibold">{edit ? "New watch" : "Want me to watch for more?"}</h3>
        <p className="mt-1 text-ink-2">{!edit && block.type === "watchOffer" && block.why} {d.act === "tell" ? "I’ll tell you when a seat opens." : "I’ll hold a match and let you know."} I’ll never pay for you.</p>
        {!edit && <p className="mt-2 font-medium">{criteria.join(" · ")}</p>}
      </div>
    </div>
    {edit && <div className="mt-4 grid grid-cols-2 gap-3">
      {(["what", "day", "time", "where"] as const).map(k => <label key={k} className="text-xs capitalize">{k}
        <span className="ml-2 text-ink-2">{d.fromMember.includes(k) ? "From you" : "Default"}</span>
        <input className={field} maxLength={350} placeholder="Any" value={d[k]} onChange={e => set({ ...d, [k]: e.target.value })} /></label>)}
      <label>Seats<input type="number" min={1} max={8} className={field} value={d.seats || ""} onChange={e => set({ ...d, seats: Number(e.target.value) })} /></label>
      <label>Max $ per seat<input type="number" min={0} className={field} placeholder="No limit" value={d.maxPrice ?? ""} onChange={e => set({ ...d, maxPrice: e.target.value === "" ? null : Number(e.target.value) })} /></label>
      <div className="col-span-2 flex flex-wrap gap-2">{(["tell", "save"] as const).map(act =>
        <button className={pill + " aria-pressed:ring-2 aria-pressed:ring-sky"} key={act} aria-pressed={act === d.act} onClick={() => set({ ...d, act })}>{act === "tell" ? "Let me know" : "Hold it for me"}</button>)}</div>
    </div>}
    <div className="mt-4 flex flex-wrap gap-2">
      <button disabled={!d.what.trim() || !Number.isInteger(d.seats) || d.seats < 1 || d.seats > 8 || (d.maxPrice ?? 0) < 0} className={primary} onClick={() => create.mutate()}>{create.isPending ? "Starting…" : edit ? "Start watching" : "Watch for this"}</button>
      {!edit && <button className={pill} onClick={() => toggle(true)}>Edit</button>}
      <button className="px-3 text-ink-2" onClick={() => dismiss(true)}>No thanks</button>
    </div><Notice error={create.error} />
  </fieldset>
}
