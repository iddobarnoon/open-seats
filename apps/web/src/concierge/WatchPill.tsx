import type { WatchId } from "@open-seats/domain"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "react-router"
import { useActivityFeed } from "../api/activity.tsx"
import { useApi } from "../api/context.tsx"
import { keys, useConfig, useWatches } from "../api/queries.ts"
import type { Watch } from "../api/types.ts"
import { Notice } from "../shared.tsx"

export function WatchPill({ id }: { id: WatchId }) {
  const api = useApi()
  const client = useQueryClient()
  const config = useConfig().data
  const [editing, setEditing] = useState(false)
  const [answered, setAnswered] = useState(false)
  const [choices, setChoices] = useState(false)
  const watches = useWatches()
  const watch = watches.data?.find((row) => row.id === id)
  const match = useActivityFeed().items.find((row) => row.watchId === id && row.kind === "match")
  const change = useMutation({
    mutationFn: (update: boolean | "pause" | "resume" | "cancel") =>
      typeof update === "boolean" ? api.watches.setAutoHold(id, update) : api.watches[update](id),
    onSuccess: (next, update) => {
      if (typeof update === "boolean") { setAnswered(true); setChoices(false) }
      client.setQueryData<readonly Watch[]>(keys.watches, (list) => list?.map((w) => w.id === id ? next : w))
      void client.invalidateQueries({ queryKey: keys.watches })
      void client.invalidateQueries({ queryKey: keys.orders })
      void client.invalidateQueries({ queryKey: keys.listings })
    }
  })
  if (!watch) return watches.error ? <Notice error={watches.error} /> : <Link to="/concierge?tab=watches">View watches</Link>
  if (watch.status === "cancelled") return <p className="text-[15px] text-[#6b6b6b]">Watch deleted. Ask me anytime to start a new one.</p>
  const active = watch.status === "active"
  const editable = active || watch.status === "paused"
  const hold = watch.rule.autoHold
  const minutes = config && Math.max(30, config.holdMinutes)
  return (
    <fieldset disabled={change.isPending} className="flex min-w-0 max-w-[600px] flex-col gap-3">
      <div className="flex flex-col">
        <div className="flex max-w-full items-center gap-2.5 self-start rounded-full border border-[#e1e3e4] bg-white py-1.5 pr-1.5 pl-3.5">
          <span className="text-[#6b6b6b]"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" /><circle cx="8" cy="8" r="2" /></svg></span>
          <span className="truncate text-[14px] font-medium">{watch.rule.summary}</span>
          <span className={`flex shrink-0 items-center gap-1.5 text-[12.5px] capitalize ${active ? "text-good" : "text-[#8f9294]"}`}>
            <span className={`size-1.5 rounded-full ${active ? "bg-good" : "bg-[#b3b7bb]"}`} />{active ? "Watching" : watch.status}
          </span>
          <button onClick={() => setEditing(!editing)} aria-expanded={editing} className={`ml-1 h-8 w-[60px] shrink-0 rounded-full border text-[13px] font-medium transition-colors ${editing ? "border-transparent bg-[#e6e8eb]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>{editing ? "Done" : editable ? "Edit" : "View"}</button>
        </div>
        <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${editing ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={!editing}>
          <div className="min-h-0 overflow-hidden">
            <div className="mt-2 rounded-[16px] border border-[#e1e3e4] bg-white px-4 pt-3 pb-4">
              <p className="text-[16px] leading-[1.9]">{watch.prompt}</p>
              {editable && <p>If one opens, <button className="font-medium text-[#0c447c] underline decoration-[#99d5ff] decoration-2 underline-offset-[6px]" onClick={() => setChoices(!choices)}>{hold ? "hold it" : "just tell me"}</button>.</p>}
              <div className="mt-3 flex items-center gap-4 border-t border-[#f0f0f0] pt-3 text-[13px]">
                {editable && <>
                  <button onClick={() => change.mutate(active ? "pause" : "resume")} className="font-medium underline underline-offset-4">{active ? "Pause" : "Resume"}</button>
                  <button onClick={() => { if (window.confirm("Delete this watch? Past matches stay in Activity.")) change.mutate("cancel") }} className="text-[#6b6b6b] underline underline-offset-4">Delete</button>
                </>}
                <Link to={`/concierge#watch-${id}`} className="ml-auto text-[#6b6b6b] underline underline-offset-4">All watches</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
      {editable && (choices || (active && !answered && !hold)) && <>
        <p className="mt-1 text-[15px] leading-[22px]">Want me to hold a seat when one opens? You’d still approve before paying.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => change.mutate(true)} className="h-8 rounded-full bg-[#f0f0f0] px-4 text-[13px]">Hold it{minutes ? ` for ${minutes} min` : ""}</button>
          <button onClick={() => change.mutate(false)} className="h-8 rounded-full bg-[#f0f0f0] px-4 text-[13px]">Just tell me</button>
        </div>
      </>}
      {active && (answered || hold) && <p className="text-[14px] text-[#6b6b6b]">{hold ? "I’ll hold a match and ask before you pay." : "Got it. I’ll just tell you, nothing held."}</p>}
      {watch.fulfilledOrderId ? <Link className="text-sm underline" to={`/orders/${watch.fulfilledOrderId}`}>Review order</Link>
        : active && match?.listingId && <Link className="rounded-[16px] border border-[#e1e3e4] p-4 text-[15px]" to={`/listing/${match.listingId}`}>{match.message} <span className="underline">View seat</span></Link>}
      <Notice error={change.error} />
    </fieldset>
  )
}
