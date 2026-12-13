import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import type { Category, Listing } from "../api/types.ts"
import { dayDiff, formatDate, localHour, toMillis } from "../lib/time.ts"

type Activity = { key: string; label: string; group: string; cats: readonly Category[]; re?: RegExp }

export const ACTIVITIES: readonly Activity[] = [
  { key: "yoga", label: "Yoga", group: "move", cats: ["fitness", "wellness"], re: /yoga|vinyasa|flow/i },
  { key: "pilates", label: "Pilates", group: "move", cats: ["fitness"], re: /pilates|reformer/i },
  { key: "running", label: "Running", group: "move", cats: ["fitness"], re: /run/i },
  { key: "cycling", label: "Cycling", group: "move", cats: ["fitness"], re: /cycl|spin|ride/i },
  { key: "strength", label: "HIIT & strength", group: "move", cats: ["fitness"], re: /hiit|bootcamp|strength|boxing|lift/i },
  { key: "dance", label: "Dance", group: "move", cats: ["dance"] },
  { key: "pottery", label: "Pottery", group: "make", cats: ["pottery"] },
  { key: "tufting", label: "Tufting", group: "make", cats: ["tufting"] },
  { key: "art", label: "Art & drawing", group: "make", cats: ["art"] },
  { key: "craft", label: "Crafts", group: "make", cats: ["craft"] },
  { key: "cooking", label: "Cooking class", group: "eat", cats: ["cooking"] },
  { key: "tasting", label: "Tastings", group: "eat", cats: ["social", "cooking"], re: /wine|tasting|sake|cocktail/i },
  { key: "social", label: "Social nights", group: "eat", cats: ["social"] },
  { key: "sound", label: "Sound & breathwork", group: "unwind", cats: ["wellness"], re: /sound|breath|meditat/i },
  { key: "sauna", label: "Sauna & plunge", group: "unwind", cats: ["wellness"], re: /sauna|plunge|bathhouse|steam/i },
  { key: "massage", label: "Massage & facials", group: "unwind", cats: ["wellness"], re: /massage|facial|spa/i },
  { key: "music", label: "Live music", group: "shows", cats: ["music"] },
  { key: "comedy", label: "Comedy", group: "shows", cats: ["comedy"] },
  { key: "theater", label: "Theater", group: "shows", cats: ["theater"] },
  { key: "talks", label: "Talks", group: "shows", cats: ["talk"] }
]

export const TIMES: readonly { key: string; label: string; from: number; to: number }[] = [
  { key: "morning", label: "Morning", from: 5, to: 12 },
  { key: "afternoon", label: "Afternoon", from: 12, to: 17 },
  { key: "evening", label: "Evening", from: 17, to: 21 },
  { key: "late", label: "Late night", from: 21, to: 29 }
]

export type FilterState = { readonly activities: readonly string[]; readonly times: readonly string[]; readonly day: number | null }
export const NO_FILTERS: FilterState = { activities: [], times: [], day: null }

export const matchesFilters = (l: Listing, f: FilterState, now: number, zone: string): boolean => {
  const start = toMillis(l.startsAt)
  const text = `${l.title} ${l.description} ${l.tags.join(" ")}`
  if (f.activities.length && !ACTIVITIES.some(a => f.activities.includes(a.key) && a.cats.includes(l.category) && (!a.re || a.re.test(text)))) return false
  if (f.day !== null && dayDiff(start, now, zone) !== f.day) return false
  if (f.times.length) {
    const hour = localHour(start, zone)
    const h = hour < 5 ? hour + 24 : hour
    if (!TIMES.some(t => f.times.includes(t.key) && h >= t.from && h < t.to)) return false
  }
  return true
}

export const activitiesFor = (group: string | null): readonly string[] =>
  ACTIVITIES.filter(a => !group || group === "tonight" || a.group === group).map(a => a.key)

function Popover({ open, onClose, children, width, align = "left" }: { open: boolean; onClose: () => void; children: ReactNode; width: number; align?: "left" | "right" }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (e.target instanceof Node && !ref.current?.parentElement?.contains(e.target)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    document.addEventListener("mousedown", down)
    document.addEventListener("keydown", key)
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key) }
  }, [open, onClose])
  if (!open) return null
  return <div ref={ref} style={{ width }} className={`absolute top-[calc(100%+12px)] z-30 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[24px] border border-[#e6e8ea] bg-white shadow-[0_16px_40px_rgba(0,10,20,0.14)] animate-[os-ask-in_.2s_ease-out] ${align === "right" ? "right-0" : "left-0"}`}>{children}</div>
}

function Check({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2 text-[15px]">
      <input type="checkbox" className="sr-only" checked={on} onChange={onToggle} />
      <span className={`grid size-[22px] shrink-0 place-items-center rounded-[6px] border-[1.5px] transition-colors ${on ? "border-[#2f6aa3] bg-[#2f6aa3]" : "border-[#c9ccd0] bg-white"}`}>
        {on && <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 10.5 3 3 7-7" /></svg>}
      </span>
      {label}
    </label>
  )
}

const dayName = (d: number, now: number, zone: string) => d === 0 ? "Today" : d === 1 ? "Tomorrow" : formatDate(now + d * 86400000, zone)

export const whenLabel = (f: FilterState, now: number, zone: string): string | null => {
  const day = f.day === null ? null : dayName(f.day, now, zone)
  const first = TIMES.find(t => t.key === f.times[0])
  const time = first ? `${first.label}${f.times.length > 1 ? ` +${f.times.length - 1}` : ""}` : null
  return [day, time].filter(Boolean).join(" · ") || null
}

export function WhenField({ value, onChange, now, zone }: { value: FilterState; onChange: (f: FilterState) => void; now: number; zone: string }) {
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState<number | null>(value.day)
  const [times, setTimes] = useState<readonly string[]>(value.times)
  const label = whenLabel(value, now, zone)
  const close = () => setOpen(false)
  const toggle = (k: string) => setTimes(t => t.includes(k) ? t.filter(x => x !== k) : [...t, k])
  return (
    <div className="relative min-w-0 flex-1 basis-0">
      <button type="button" aria-expanded={open} onClick={() => { setDay(value.day); setTimes(value.times); setOpen(!open) }} className={`flex w-full flex-col rounded-full py-2 pl-6 pr-5 text-left outline-none transition-colors hover:bg-[#f5f5f5] focus:outline-none ${open ? "bg-[#f5f5f5]" : ""}`}>
        <span className="text-[12px] font-medium">When</span>
        <span className={`truncate text-[14px] ${label ? "font-medium text-[#2f6aa3]" : "text-[#8f9294]"}`}>{label ?? "Any time"}</span>
      </button>
      <Popover open={open} onClose={close} width={380} align="right">
        <div className="px-5 pb-2 pt-4">
          <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#989898]">Day</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[null, 0, 1, 2, 3, 4, 5, 6].map(d => {
              const on = day === d
              return <button key={d ?? "any"} type="button" onClick={() => setDay(d)} className={`h-9 rounded-full border px-3.5 text-[14px] transition-colors ${on ? "border-[#2f6aa3] bg-[#f0f7fe] font-medium text-[#2f6aa3]" : "border-[#dddfe1] hover:border-[#b5b8bb]"}`}>{d === null ? "Any day" : dayName(d, now, zone)}</button>
            })}
          </div>
          <p className="mt-5 text-[12px] font-medium uppercase tracking-[0.08em] text-[#989898]">Time of day</p>
          <div className="mt-1 grid grid-cols-2 gap-x-4">{TIMES.map(t => <Check key={t.key} label={t.label} on={times.includes(t.key)} onToggle={() => toggle(t.key)} />)}</div>
        </div>
        <div className="flex justify-end gap-3 border-t border-[#eef0f2] px-5 py-4">
          <button type="button" onClick={() => { setDay(null); setTimes([]) }} className="h-10 rounded-full bg-[#f0f0f0] px-6 text-[14px] font-medium text-[#6b6b6b] hover:bg-[#e6e6e6]">Clear</button>
          <button type="button" onClick={() => { onChange({ ...value, day, times }); close() }} className="h-10 rounded-full bg-[#2f6aa3] px-7 text-[14px] font-medium text-white hover:bg-[#285c8e]">Done</button>
        </div>
      </Popover>
    </div>
  )
}

export function ActivityChips({ group, value, onChange }: { group: string | null; value: FilterState; onChange: (f: FilterState) => void }) {
  if (!group || group === "tonight") return null
  const shown = ACTIVITIES.filter(a => a.group === group)
  const toggle = (k: string) => onChange({ ...value, activities: value.activities.includes(k) ? value.activities.filter(x => x !== k) : [...value.activities, k] })
  return (
    <div className="mt-5 flex flex-wrap gap-2 animate-[os-fade-up_.25s_ease-out]">
      {shown.map(a => {
        const on = value.activities.includes(a.key)
        return (
          <button key={a.key} aria-pressed={on} aria-label={on ? `Remove ${a.label}` : a.label} title={on ? `Remove ${a.label}` : undefined} onClick={() => toggle(a.key)} className={`group flex h-9 items-center gap-1.5 rounded-full border px-4 text-[14px] transition-colors ${on ? "border-[#2f6aa3] bg-[#f0f7fe] font-medium text-[#2f6aa3] hover:bg-[#e3effc]" : "border-[#dddfe1] bg-white hover:border-[#b5b8bb]"}`}>
            {a.label}
            {on && (
              <span className="relative -mr-1 grid size-4 place-items-center" aria-hidden>
                <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="transition-opacity group-hover:opacity-0"><path d="m5 10.5 3 3 7-7" /></svg>
                <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="absolute opacity-0 transition-opacity group-hover:opacity-100"><path d="M5 5l10 10M15 5 5 15" /></svg>
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export type SortKey = "match" | "closest" | "soonest" | "price" | "rating"

export const SORTS: readonly { key: SortKey; label: string; short: string; hint: string }[] = [
  { key: "closest", label: "Closest to you", short: "Closest", hint: "Nearest first" },
  { key: "soonest", label: "Starting soonest", short: "Soonest", hint: "Earliest start first" },
  { key: "price", label: "Lowest price", short: "Lowest price", hint: "Free first, then cheapest per seat" },
  { key: "rating", label: "Highest rated", short: "Highest rated", hint: "Unrated places last" },
  { key: "match", label: "Best match", short: "Best match", hint: "Bilt partners and your interests first" }
]

/** Sort menu for the experiences list. Options that can't work right now are shown but disabled, with the reason. */
export function SortMenu({ value, onChange, disabled }: { value: SortKey; onChange: (key: SortKey) => void; disabled: Partial<Record<SortKey, string>> }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const current = SORTS.find(o => o.key === value) ?? SORTS[0]
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open}
        className="flex items-center gap-2 text-[14px] font-medium text-[#000a14] transition-opacity hover:opacity-70">
        <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3.5v13M3 13.5l3 3 3-3M14 16.5v-13M11 6.5l3-3 3 3" /></svg>
        <span>Sort: {current?.short}</span>
        <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden><path d="M5 8l5 5 5-5" /></svg>
      </button>
      <Popover open={open} onClose={close} width={280} align="right">
        <div role="listbox" aria-label="Sort experiences" className="p-2">
          {SORTS.map(o => {
            const why = disabled[o.key]
            const on = o.key === value
            return (
              <button key={o.key} role="option" aria-selected={on} disabled={why !== undefined}
                onClick={() => { onChange(o.key); setOpen(false) }}
                className={`flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${on ? "bg-[#f0f7fe]" : "hover:bg-[#f5f5f5]"}`}>
                <span className="flex flex-1 flex-col">
                  <span className={`text-[14.5px] ${on ? "font-medium text-[#2f6aa3]" : ""}`}>{o.label}</span>
                  <span className="text-[12.5px] text-[#6b6b6b]">{why ?? o.hint}</span>
                </span>
                {on && <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="#2f6aa3" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 10.5 3 3 7-7" /></svg>}
              </button>
            )
          })}
        </div>
      </Popover>
    </div>
  )
}
