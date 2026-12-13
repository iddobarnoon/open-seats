import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useSearchParams } from "react-router"
import { useActivityFeed } from "../api/activity.tsx"
import { useApi } from "../api/context.tsx"
import { errorMessage } from "../api/errors.ts"
import { keys, useConfig, useListings, useMe, useTimeZone, useWatches } from "../api/queries.ts"
import type { Member, MemberUpdate, MeView, Watch } from "../api/types.ts"
import { RoundBtn } from "../components/Shell.tsx"
import { fitsSchedule, matchesInterests } from "../lib/discovery.ts"
import { useNow } from "../lib/clock.ts"
import { plural, points } from "../lib/format.ts"
import { formatWindow, formatDateTime, localHour, toMillis } from "../lib/time.ts"

const link = "font-medium underline underline-offset-4"
const muted = "mt-1 text-[14px] text-[#6b6b6b]"

function useSavePreferences() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    scope: { id: "concierge-preferences" },
    mutationFn: (update: MemberUpdate) => api.me.update(update),
    onSuccess: async (member) => {
      await client.cancelQueries({ queryKey: keys.me })
      client.setQueryData<MeView>(keys.me, (me) => me && { ...me, member })
    }
  })
}

type Preferences = NonNullable<Member["preferences"]>
const defaults: Preferences = { partySize: 1, budgetDollars: null, availability: [], alerts: "daily" }

function ChipSet({ items, suggested, onRemove, onAdd, placeholder }: { items: readonly string[]; suggested: string[]; onRemove: (x: string) => void; onAdd: (x: string) => void; placeholder: string }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const commit = () => { const v = draft.trim(); if (v) onAdd(v); setDraft(""); setAdding(false); };
  return (
    <div className="flex flex-wrap gap-2.5">
      {[...new Set(items)].map((x) => (
        <span key={x} className="flex min-h-11 max-w-full wrap-anywhere items-center gap-2 rounded-full bg-[#e6e8eb] pl-5 pr-2 text-[15px] font-medium">
          {x}<button onClick={() => onRemove(x)} aria-label={`Remove ${x}`} className="grid size-7 place-items-center rounded-full text-[#6b6b6b] hover:bg-white hover:text-[#000a14]">×</button>
        </span>
      ))}
      {suggested.filter((x) => !items.includes(x)).map((x) => (
        <button key={x} onClick={() => onAdd(x)} className="flex h-11 items-center gap-1.5 rounded-full border border-[#e1e4e6] bg-white px-5 text-[15px] font-medium hover:border-[#b3b7bb]">+ {x}</button>
      ))}
      {adding ? (
        <form onSubmit={(e) => { e.preventDefault(); commit(); }} className="flex h-11 max-w-full items-center rounded-full border border-[#b3b7bb] bg-white pl-5 pr-1.5">
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={512} aria-label={placeholder} onKeyDown={e => { if (e.key === "Escape") setAdding(false) }} placeholder={placeholder} className="w-[180px] min-w-0 bg-transparent text-[15px] outline-none" />
          <button className="h-8 rounded-full bg-[#000a14] px-3 text-[13px] font-medium text-white">Add</button>
        </form>
      ) : (
        <button onClick={() => setAdding(true)} className="flex h-11 items-center gap-1.5 rounded-full border border-[#e1e4e6] bg-white px-5 text-[15px] font-medium text-[#6b6b6b] hover:border-[#b3b7bb] hover:text-[#000a14]">+ Add your own</button>
      )}
    </div>
  );
}

function Settings({ member }: { member: Member }) {
  const save = useSavePreferences()
  const prefs = member.preferences ?? defaults
  const { interests: more } = member
  const less = prefs.less ?? []
  const prompt = prefs.instructions ?? ""
  const [draft, setDraft] = useState<string | null>(null)
  const [lastPass, setLastPass] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [savedInstructions, setSavedInstructions] = useState(false)
  const update = (patch: Partial<Preferences>, done?: () => void) => {
    save.mutate({ preferences: { ...prefs, ...patch } }, { onSuccess: () => done?.() })
  }
  const add = (list: readonly string[], item: string) =>
    list.some(x => x.toLowerCase() === item.toLowerCase()) ? list : [...list, item]
  const pass = (item: string) => update({ less: add(less, item) }, () => setLastPass(item))
  const undo = (item: string) => update({ less: less.filter(x => x !== item) }, () => setLastPass(null))
  const download = JSON.stringify({ homeNeighborhood: member.homeNeighborhood, interests: more, preferences: member.preferences }, null, 2)
  const summary = more.length ? `Lately you’ve been into ${more.slice(0, 3).join(", ").toLowerCase().replace(/, ([^,]*)$/, " and $1")}${more.includes("Weeknights") ? ", mostly on weeknights" : ""}.` : "Tell your concierge what you’re into and it’ll start looking.";

  return (
    <fieldset disabled={save.isPending} className="min-w-0">
      {save.error && <p role="alert" className="sticky top-2 z-10 rounded-[12px] bg-[#fff6e5] p-3 text-sm text-red-800">{errorMessage(save.error)}</p>}
      <p className="mt-10 wrap-anywhere text-[30px] sm:text-[38px] font-semibold leading-[1.15] tracking-[-0.02em]">{summary}</p>
      <p className="mt-3 text-[14px] text-[#6b6b6b]">Summarized from what you told us. <Link className={link} to="/onboarding" state="edit">Edit your preferences</Link></p>

      <section className="mt-12">
        <div className="flex items-end justify-between">
          <div><h2 className="text-[20px] font-medium">Instructions</h2><p className="mt-1 text-[14px] text-[#6b6b6b]">Tell your concierge what to look for, in your own words. It uses this when you ask for suggestions.</p></div>
        </div>
        {draft === null ? (
          <button onClick={() => { setSavedInstructions(false); setDraft(prompt) }} className="mt-4 w-full wrap-anywhere rounded-[20px] bg-[#f8f8f8] p-5 text-left text-[17px] leading-relaxed hover:bg-[#f0f0f0]">
            {prompt || "Add instructions for your concierge."}<span className="mt-3 block text-[13px] font-medium text-[#6b6b6b] underline underline-offset-4">Edit instructions</span>
          </button>
        ) : (
          <div className="mt-4 rounded-[20px] border border-[#c4c8cc] p-5">
            <textarea aria-label="Instructions" maxLength={2000} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} className="w-full resize-none bg-transparent text-[17px] leading-relaxed outline-none" />
            <div className="mt-2 flex flex-wrap gap-2">
              {["Only near home", "Nothing before 6 PM", "Prefer places I’ve been", "Always ask before holding 2 seats"].map((t) => <button key={t} disabled={draft.length + t.length + 2 > 2000} onClick={() => setDraft(`${draft.trim()} ${t}.`.trim())} className="h-8 rounded-full border border-[#e1e4e6] bg-white px-3 text-[13px] hover:border-[#b3b7bb]">+ {t}</button>)}
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setDraft(null)} className="h-11 flex-1 rounded-full bg-[#f0f0f0] text-[14px] font-medium">Cancel</button>
              <button disabled={draft === prompt} onClick={() => update({ instructions: draft.trim() }, () => { setDraft(null); setSavedInstructions(true) })} className="h-11 flex-1 rounded-full bg-[#000a14] text-[14px] font-medium text-white disabled:opacity-30">Save</button>
            </div>
          </div>
        )}
        {savedInstructions && draft === null && <p className="mt-2 text-[13px] text-good">Preferences saved.</p>}
      </section>

      <section className="mt-12">
        <h2 className="text-[20px] font-medium">What you want more of</h2>
        <p className="mt-1 mb-4 text-[14px] text-[#6b6b6b]">From onboarding and your profile. Tap a suggestion to add it.</p>
        <ChipSet items={more} suggested={["Tufting", "Supper clubs", "Bringing a friend"]} onRemove={(x) => save.mutate({ interests: more.filter(y => y !== x) })} onAdd={(x) => save.mutate({ interests: add(more, x) })} placeholder="e.g. Salsa" />
      </section>

      <section className="mt-10">
        <h2 className="text-[20px] font-medium">What you want less of</h2>
        <p className="mt-1 mb-4 text-[14px] text-[#6b6b6b]">Things you pass on show up here too.</p>
        <ChipSet items={less} suggested={["Morning classes", "Manhattan"]} onRemove={(x) => undo(x)} onAdd={(x) => update({ less: add(less, x) })} placeholder="e.g. Loud venues" />
      </section>

      <Watches member={member} onPass={pass} />
      {lastPass && less.includes(lastPass) && (
        <p className="mt-2 text-[13px] text-[#6b6b6b]">Got it, fewer like {lastPass.toLowerCase()}. <button onClick={() => undo(lastPass)} className="font-medium text-[#000a14] underline underline-offset-4">Undo</button></p>
      )}
      <section className="mt-12">
        <h2 className="text-[20px] font-medium">Alerts</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {alerts.map(([value, label, detail]) => (
            <button key={value} aria-pressed={prefs.alerts === value} onClick={() => update({ alerts: value })}
              className={`rounded-[16px] border-2 p-4 text-left ${prefs.alerts === value ? "border-[#99d5ff] bg-[#eef8ff]" : "border-transparent bg-[#f8f8f8] hover:bg-[#f0f0f0]"}`}>
              <span className="block text-[15px] font-medium">{label}</span>
              <span className="text-[13px] text-[#6b6b6b]">{detail}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-[#6b6b6b]">Your preference is saved here. Matches appear under Watching as they happen.</p>
      </section>
      <section className="mt-12 rounded-[20px] bg-[#f8f8f8] p-5">
        <h2 className="text-[16px] font-medium">What your concierge knows</h2>
        <p className={muted}>Your interests, availability, budget, party size, instructions and home neighborhood. Deleting preferences leaves your home neighborhood, watches and orders in place.</p>
        <div className="mt-4 flex flex-wrap gap-4 text-[14px] font-medium">
          <a download="open-seats-preferences.json" href={`data:application/json;charset=utf-8,${encodeURIComponent(download)}`} className="underline underline-offset-4">Download it</a>
          {deleting ? (
            <>
              <button className="text-[#a33] underline underline-offset-4" onClick={() => save.mutate({ preferences: null, interests: [] }, { onSuccess: () => { setDeleting(false); setDraft(null); setLastPass(null); setSavedInstructions(false) } })}>Confirm deleting preferences</button>
              <button onClick={() => setDeleting(false)}>Cancel</button>
            </>
          ) : <button className="text-[#a33] underline underline-offset-4" onClick={() => setDeleting(true)}>Delete it</button>}
        </div>
      </section>
    </fieldset>
  )
}

function WatchRow({ watch }: { watch: Watch }) {
  const zone = useTimeZone()
  const api = useApi()
  const client = useQueryClient()
  const active = watch.status === "active"
  const { items } = useActivityFeed()
  const match = items.find(item => item.watchId === watch.id && item.kind === "match")
  const change = useMutation({
    mutationFn: (action: "pause" | "resume" | "cancel" | "mode") => action === "mode"
      ? api.watches.setAutoHold(watch.id, !watch.rule.autoHold)
      : api.watches[action](watch.id),
    onSuccess: (updated) => {
      client.setQueryData<ReadonlyArray<Watch>>(keys.watches, (list) => list?.map((w) => w.id === updated.id ? updated : w))
      void client.invalidateQueries({ queryKey: keys.watches })
      void client.invalidateQueries({ queryKey: keys.orders })
      void client.invalidateQueries({ queryKey: keys.listings })
    }
  })
  const { rule } = watch
  return (
    <article id={`watch-${watch.id}`} className="scroll-mt-8 border-t border-white px-5 py-4 first:border-t-0 target:bg-[#eef8ff]">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-[180px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15.5px] font-medium">{rule.summary || watch.prompt}</h3>
            <button title="Tap to switch" disabled={change.isPending || !(active || watch.status === "paused")}
              onClick={() => change.mutate("mode")} aria-pressed={rule.autoHold}
              className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${rule.autoHold ? "bg-[#e6f4ff] text-[#000a14]" : "bg-white text-[#6b6b6b]"}`}>
              {rule.autoHold ? "Holds a seat" : "Tells you"}
            </button>
          </div>
          <p className={muted}>
            <span className="capitalize">{watch.status}</span> · {plural(rule.partySize, "seat")}
            {rule.maxPoints !== null && ` · Up to ${points(rule.maxPoints)} per seat`}
          </p>
          {rule.windows.length > 0 && (
            <details className="mt-1 text-[13px] text-[#6b6b6b]">
              <summary className="cursor-pointer">Watch times</summary>
              {rule.windows.map((w, i) => <p key={i}>{formatWindow(toMillis(w.startsAt), toMillis(w.endsAt), zone)}</p>)}
            </details>
          )}
          {match?.listingId && !watch.fulfilledOrderId && <Link to={`/listing/${match.listingId}`} className="mt-1.5 block text-[12.5px] underline">{match.message}</Link>}
          {watch.fulfilledOrderId && <Link to={`/orders/${watch.fulfilledOrderId}`} className={link}>Review order</Link>}
        </div>
        {(active || watch.status === "paused") && (
          <div className="flex items-center gap-3 text-[13px]">
            <button disabled={change.isPending} onClick={() => change.mutate("cancel")} aria-label={`Delete ${watch.prompt}`} className="text-[12.5px] text-[#8f9294] hover:text-[#000a14]">Delete</button>
            <button disabled={change.isPending} onClick={() => change.mutate(active ? "pause" : "resume")} aria-label={active ? "Pause watch" : "Resume watch"} aria-pressed={active} className="flex items-center">
              <span className={`relative h-6 w-10 rounded-full ${active ? "bg-[#000a14]" : "bg-[#d9d9d9]"}`}>
                <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${active ? "left-[18px]" : "left-0.5"}`} />
              </span>
            </button>
          </div>
        )}
      </div>
      {change.error && <p role="alert" className="mt-2 text-sm text-red-800">{errorMessage(change.error)}</p>}
    </article>
  )
}

function Watches({ member, onPass }: { member: Member; onPass: (item: string) => void }) {
  const zone = useTimeZone()
  const listings = useListings("any", zone)
  const config = useConfig()
  const now = useNow()
  const prefs = member.preferences ?? defaults
  const less = prefs.less ?? []
  const picks = listings.data?.filter(l => {
    const ms = toMillis(l.startsAt)
    return l.status === "open" && ms > now && fitsSchedule(l, prefs, zone) &&
      !matchesInterests(l, less) && !less.some(x => x.toLowerCase() === l.neighborhood.toLowerCase() ||
        (x === "Morning classes" && localHour(ms, zone) < 12))
  }).sort((a, b) => Number(matchesInterests(b, member.interests)) - Number(matchesInterests(a, member.interests))).slice(0, 3)
  const api = useApi()
  const client = useQueryClient()
  const watches = useWatches()
  const { hash } = useLocation()
  const [params] = useSearchParams()
  const [draft, setDraft] = useState(() => params.get("q") ?? "")
  const [open, setOpen] = useState(params.has("q"))
  const input = useRef<HTMLTextAreaElement>(null)
  const mine = watches.data?.filter(w => w.status !== "cancelled")
  const create = useMutation({
    mutationFn: (text: string) => api.watches.create(text),
    onSuccess: (watch) => {
      setDraft("")
      setOpen(false)
      client.setQueryData<ReadonlyArray<Watch>>(keys.watches, (list) => [watch, ...(list ?? []).filter((w) => w.id !== watch.id)])
      void client.invalidateQueries({ queryKey: keys.watches })
      void client.invalidateQueries({ queryKey: keys.orders })
      void client.invalidateQueries({ queryKey: keys.listings })
    }
  })
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])
  const loaded = watches.data !== undefined
  useEffect(() => {
    if (loaded && hash.startsWith("#watch-")) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash, loaded])
  return (
    <section className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-medium">Watching</h2>
          <p className={muted}>Watches you set can hold a seat{config.data && ` for ${Math.max(30, config.data.holdMinutes)} minutes`}. Concierge picks only ever tell you.</p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <span className="text-[13px] text-[#8f9294]">{mine?.filter(w => w.status === "active").length} active</span>
          <button disabled={create.isPending} aria-expanded={open} onClick={() => setOpen(!open)} className="text-[14px] font-medium underline underline-offset-4">{open ? "Cancel" : "+ New watch"}</button>
        </div>
      </div>
      {open && <form onSubmit={(event) => {
        event.preventDefault()
        if (draft.trim() && !create.isPending) create.mutate(draft.trim())
      }} className="mt-4 rounded-[20px] border border-[#c4c8cc] p-5 focus-within:border-[#000a14]">
        <textarea ref={input} aria-label="Watch instructions" value={draft} onChange={(event) => { setDraft(event.target.value); create.reset() }}
          disabled={create.isPending} rows={3} className="w-full resize-none bg-transparent text-[17px] leading-relaxed outline-none"
          placeholder="Let me know when a pottery class opens up this weekend under $50." />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {["Live music this weekend", "Pottery on Thursday evening"].map((idea) => (
            <button key={idea} type="button" disabled={create.isPending} onClick={() => { setDraft(`Let me know about ${idea.toLowerCase()}.`); create.reset() }}
              className="h-8 rounded-full border border-[#e1e4e6] px-3 text-[13px] hover:border-[#b3b7bb]">+ {idea}</button>
          ))}
          <button disabled={!draft.trim() || create.isPending} className="ml-auto h-11 rounded-full bg-[#000a14] px-5 text-[14px] font-medium text-white disabled:opacity-30">
            {create.isPending ? "Creating…" : "Create watch"}
          </button>
        </div>
        {create.error && <p role="alert" className="mt-2 text-sm text-red-800">{errorMessage(create.error)}</p>}
      </form>}
      <p className="mt-6 mb-2 text-[13px] font-medium text-[#6b6b6b]">You set</p>
      {watches.isPending && <p className={muted}>Loading watches…</p>}
      {watches.error && <p role="alert">{errorMessage(watches.error)} <button className={link} onClick={() => void watches.refetch()}>Retry</button></p>}
      <div className="flex flex-col rounded-[20px] bg-[#f8f8f8]">
        {mine?.map((watch) => <WatchRow key={watch.id} watch={watch} />)}
        {mine?.length === 0 && <p className="px-5 py-4 text-[14px] text-[#6b6b6b]">Nothing yet. Ask your concierge to watch something, or add a pick below.</p>}
      </div>
      <p className="mt-7 mb-2 text-[13px] font-medium text-[#6b6b6b]">Concierge picks <span className="font-normal text-[#8f9294]">· based on your preferences, never holds</span></p>
      <div className="flex flex-col rounded-[20px] border border-[#e1e4e6]">
        {listings.isPending && <p className="px-5 py-4 text-[14px]">Loading picks…</p>}
        {listings.error && <p role="alert" className="px-5 py-4">{errorMessage(listings.error)} <button className={link} onClick={() => void listings.refetch()}>Retry</button></p>}
        {picks?.map(l => (
          <div key={l.id} className="flex flex-wrap items-center gap-4 border-t border-[#f0f0f0] px-5 py-4 first:border-t-0">
            <div className="min-w-[160px] flex-1">
              <Link to={`/listing/${l.id}`} className="text-[15.5px] font-medium hover:underline">{l.title}</Link>
              <p className="mt-0.5 text-[13.5px] text-[#6b6b6b]">{l.neighborhood} · {formatDateTime(toMillis(l.startsAt), zone)} · <span className="text-[#8f9294]">{l.pointsPrice ? points(l.pointsPrice) : "Free"}</span></p>
            </div>
            <button onClick={() => onPass(l.title.slice(0,512))} className="text-[12.5px] text-[#8f9294] hover:text-[#000a14]">Not for me</button>
            <button disabled={create.isPending} onClick={() => {
              setDraft(`Let me know about ${l.category} events like “${l.title}” in ${l.neighborhood} this week for ${plural(prefs.partySize,"seat")}. Do not hold seats.`)
              setOpen(true)
              create.reset()
              input.current?.focus()
            }} className="h-9 rounded-full border border-[#e1e4e6] bg-white px-4 text-[13.5px] font-medium hover:border-[#b3b7bb] disabled:opacity-40">Watch this</button>
          </div>
        ))}
        {picks?.length === 0 && <p className="px-5 py-4 text-[14px] text-[#6b6b6b]">No new picks right now. Your concierge adds them as it learns.</p>}
      </div>
    </section>
  )
}

const alerts = [
  ["daily", "Only when it’s worth it", "About 1 a day at most"],
  ["weekly", "A weekly roundup", "Sundays"],
  ["every", "Everything that matches", "Every match"]
] as const

export function Concierge() {
  const me = useMe()
  return (
    <div className="mx-auto w-full max-w-[760px] pb-20 text-[#000a14]">
      <div className="flex items-center gap-3"><RoundBtn icon="left" label="Back" href="/" size={40} /><h1 className="text-[22px] font-semibold">Your concierge</h1></div>
      {me.isPending && <p className={muted}>Loading preferences…</p>}
      {me.error && <p role="alert">{errorMessage(me.error)} <button className={link} onClick={() => void me.refetch()}>Retry</button></p>}
      {me.data && <Settings member={me.data.member} />}
    </div>
  )
}
