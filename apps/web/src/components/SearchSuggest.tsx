import type { ReactNode } from "react"
import type { Listing } from "../api/types.ts"
import { ACTIVITIES, NO_FILTERS, matchesFilters } from "./Filters.tsx"
import { CATS } from "./ExperienceFeed.tsx"
import { matchesSearch } from "../lib/discovery.ts"
import { formatWhen, toMillis } from "../lib/time.ts"

/* What the search box offers: recent searches and popular activities when it is empty, and matching
   categories, activities, studios and experiences while you type. Nothing is searched until you pick
   a row or press Enter. Each row's icon and tint come from its category. */

type Base = { id: string; label: string; sub: string; tone: string | null; icon: string; recent: string }
export type Suggestion =
  | (Base & { kind: "category"; cat: string })
  | (Base & { kind: "activity"; cat: string; activity: string; count: number })
  | (Base & { kind: "studio" | "experience" | "search"; query: string })
export type SuggestionGroup = { heading: string | null; items: Suggestion[] }

/* Recent searches live in this browser. Each is a short key: "c:make", "a:pottery" or "q:kiln theory". */
const RECENT_KEY = "openseats.recent-searches"
export const readRecent = (): string[] => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]")
    return Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === "string").slice(0, 3) : []
  } catch {
    return []
  }
}
export const remember = (recent: string): string[] => {
  const next = [recent, ...readRecent().filter(entry => entry.toLowerCase() !== recent.toLowerCase())].slice(0, 3)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* storage is off: recents just don't persist */ }
  return next
}

const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
const starts = (label: string, text: string): boolean => {
  const words = wordsOf(label)
  const asked = wordsOf(text)
  return asked.length > 0 && asked.every(a => words.some(w => w.startsWith(a)))
}
const seats = (n: number): string => `${n} ${n === 1 ? "experience" : "experiences"}`

/* Activities with their own picture; the rest use their category's. */
const ACTIVITY_ICON: Record<string, string> = {
  yoga: "unwind", pottery: "pottery", art: "brush", craft: "scissors", tufting: "scissors", cooking: "pot", tasting: "glass",
  social: "people", sauna: "flame", comedy: "mic", theater: "masks", talks: "speech", running: "shoe", cycling: "bike"
}

export function suggest(text: string, listings: readonly Listing[], now: number, zone: string, recents: readonly string[]): SuggestionGroup[] {
  const upcoming = listings.filter(l => toMillis(l.startsAt) > now)
  const typed = text.trim()
  const catOf = (l: Listing): string | null => CATS.find(c => c.match(l, now, zone))?.key ?? null

  const categories = CATS.flatMap((c): Suggestion[] => {
    const count = upcoming.filter(l => c.match(l, now, zone)).length
    return count > 0 ? [{ kind: "category", id: `c-${c.key}`, label: c.label, sub: `Category · ${seats(count)}`, tone: c.key, icon: c.key, recent: `c:${c.key}`, cat: c.key }] : []
  })
  const activities = ACTIVITIES.flatMap((a): Suggestion[] => {
    const count = upcoming.filter(l => matchesFilters(l, { ...NO_FILTERS, activities: [a.key] }, now, zone)).length
    const cat = CATS.find(c => c.key === a.group)
    return count > 0 && cat ? [{ kind: "activity", id: `a-${a.key}`, label: a.label, sub: `${cat.label} · ${seats(count)}`, tone: cat.key, icon: ACTIVITY_ICON[a.key] ?? cat.key, recent: `a:${a.key}`, cat: cat.key, activity: a.key, count }] : []
  })
  const searchFor = (query: string, label: string): Suggestion => {
    const hits = upcoming.filter(l => matchesSearch(l, query))
    const tones = new Set(hits.map(catOf))
    const tone = tones.size === 1 ? hits[0] && catOf(hits[0]) || null : null
    return { kind: "search", id: `q-${query}`, label, sub: hits.length === 0 ? "No matches right now" : seats(hits.length), tone, icon: "search", recent: `q:${query}`, query }
  }

  if (!typed) {
    const recent = recents.flatMap((entry): Suggestion[] => {
      const value = entry.slice(2)
      const found = entry.startsWith("c:") ? categories.find(c => c.recent === entry) : entry.startsWith("a:") ? activities.find(a => a.recent === entry) : value ? searchFor(value, value) : undefined
      return found ? [{ ...found, id: `r-${found.id}` }] : []
    })
    const popular = [...activities].filter(a => !recents.includes(a.recent)).sort((a, b) => (b.kind === "activity" ? b.count : 0) - (a.kind === "activity" ? a.count : 0)).slice(0, recent.length ? 5 : 6)
    return [{ heading: "Recent searches", items: recent }, { heading: "Popular near you", items: popular }].filter(group => group.items.length > 0)
  }

  const studios = new Map<string, Listing[]>()
  for (const l of upcoming) if (starts(l.merchantName, typed)) studios.set(l.merchantName, [...(studios.get(l.merchantName) ?? []), l])
  const titles = new Map<string, Listing>()
  for (const l of upcoming) if (starts(l.title, typed) && !titles.has(l.title)) titles.set(l.title, l)

  return [{
    heading: null,
    items: [
      ...categories.filter(c => starts(c.label, typed)),
      ...activities.filter(a => starts(a.label, typed)).slice(0, 3),
      ...[...studios].slice(0, 3).map(([name, at]): Suggestion => ({ kind: "studio", id: `s-${name}`, label: name, sub: `Studio · ${seats(at.length)}`, tone: at[0] ? catOf(at[0]) : null, icon: "studio", recent: `q:${name}`, query: name })),
      ...[...titles.values()].slice(0, 4).map((l): Suggestion => ({ kind: "experience", id: `e-${l.id}`, label: l.title, sub: `${l.merchantName} · ${formatWhen(toMillis(l.startsAt), now, zone)}`, tone: catOf(l), icon: catOf(l) ?? "ticket", recent: `q:${l.title}`, query: l.title })),
      searchFor(typed, `Search for “${typed}”`)
    ]
  }]
}

/* A soft tint per category: background, then icon color. */
const TONES: Record<string, [string, string]> = {
  eat: ["#fbf3e9", "#a8672a"],
  move: ["#f1f5e3", "#66751f"],
  make: ["#eaf2fc", "#2f62a8"],
  unwind: ["#f7edf6", "#8a4f83"],
  shows: ["#fcecef", "#a8405a"]
}
const NEUTRAL: [string, string] = ["#f3f4f5", "#55606b"]

const ICONS: Record<string, ReactNode> = {
  eat: <path d="M6.5 3v5.5a2 2 0 0 0 2 2V17M6.5 3v4M10.5 3v5.5a2 2 0 0 1-2 2M14 17V3c-1.6.9-2.4 3.3-2.4 6.2 0 1.9.8 2.8 2.4 2.8" />,
  move: <path d="M3 10h14M5.5 6.5v7M3.2 8.2v3.6M14.5 6.5v7M16.8 8.2v3.6" />,
  make: <><path d="M10 3a7 7 0 1 0 0 14c1 0 1.6-.7 1.6-1.5 0-.9-.8-1.3-.8-2.2 0-.8.7-1.3 1.5-1.3H14a3 3 0 0 0 3-3c0-3.3-3.1-6-7-6Z" /><circle cx="6.8" cy="9.5" r=".9" fill="currentColor" /><circle cx="9" cy="6.3" r=".9" fill="currentColor" /><circle cx="12.6" cy="6.8" r=".9" fill="currentColor" /></>,
  unwind: <path d="M10 16.5c-3.8-1.4-6-4.2-6-7.8 2.3 0 4.4.9 6 2.8 1.6-1.9 3.7-2.8 6-2.8 0 3.6-2.2 6.4-6 7.8ZM10 11.2c-.9-2.4-.9-5 0-7.7.9 2.7.9 5.3 0 7.7Z" />,
  shows: <><path d="M8 14.5V4.5l8-1.8v10" /><circle cx="5.8" cy="14.5" r="2.2" /><circle cx="13.8" cy="12.7" r="2.2" /></>,
  brush: <path d="m14.5 3 2.5 2.5-6.5 6.5L8 9.5 14.5 3ZM8 9.5c-2.2 0-3.5 1.3-3.5 3.2 0 1.1-.6 1.9-1.5 2.3 3 .9 6.5.2 7.5-3" />,
  pottery: <path d="M7.5 3h5M8.3 3c0 2.2-2.8 3.3-2.8 7 0 2.8 1.3 5 2.5 7h4c1.2-2 2.5-4.2 2.5-7 0-3.7-2.8-4.8-2.8-7M5.7 9h8.6" />,
  scissors: <><circle cx="5.5" cy="6" r="2.2" /><circle cx="5.5" cy="14" r="2.2" /><path d="M7.3 7.3 17 15M7.3 12.7 17 5" /></>,
  pot: <path d="M4 9h12v4.5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9ZM2.5 9h15M8 6c0-1 .8-1.2.8-2.2M11.5 6c0-1 .8-1.2.8-2.2" />,
  glass: <path d="M6 3h8c0 4-1.5 6.5-4 6.5S6 7 6 3ZM10 9.5V16M7 16.5h6" />,
  people: <><circle cx="7.5" cy="7" r="2.5" /><path d="M2.5 16c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5M13 4.8a2.5 2.5 0 0 1 0 4.6M14.5 11.8c1.8.5 3 2 3 4.2" /></>,
  flame: <path d="M10 17c3 0 5-2 5-4.8 0-2-1.2-3.2-2.2-4.7-.5 1.5-1.3 2-1.3 2C11.5 7 10.5 4.5 8.5 3c.3 2.5-3.5 4.5-3.5 8.2C5 15 7 17 10 17Z" />,
  mic: <path d="M10 3a2 2 0 0 0-2 2v4a2 2 0 0 0 4 0V5a2 2 0 0 0-2-2ZM6 9a4 4 0 0 0 8 0M10 13v3.5M7.5 16.5h5" />,
  masks: <path d="M3.5 4.5h8v5a4 4 0 0 1-8 0v-5ZM6 7.2h.8M9 7.2h.8M6.3 10.2c.8.7 1.7.7 2.5 0M13.5 8h3v4a3.5 3.5 0 0 1-5 3.2" />,
  speech: <path d="M4 4.5h12v8.5H9l-3.5 3v-3H4V4.5ZM7 8h6M7 10.5h4" />,
  shoe: <path d="M2.5 13.5V9l3-2 2 2.5 6 1.5c2 .5 4 1.3 4 2.5v1.5h-15v-1.5ZM2.5 13.5h15" />,
  bike: <><circle cx="5" cy="13" r="3" /><circle cx="15" cy="13" r="3" /><path d="m5 13 3-6h4l3 6M8 7l2.5 6M11 5h2" /></>,
  studio: <path d="M3.5 8.5 4.5 4h11l1 4.5M3.5 8.5a2.2 2.2 0 0 0 4.3 0 2.2 2.2 0 0 0 4.4 0 2.2 2.2 0 0 0 4.3 0M4.5 10.5V16h11v-5.5M8.5 16v-3h3v3" />,
  ticket: <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h11A1.5 1.5 0 0 1 17 7.5V9a1.5 1.5 0 0 0 0 3v.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 12.5V12a1.5 1.5 0 0 0 0-3V7.5Z" />,
  search: <path d="M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12Zm4.5-1.5L17 17" />
}

export function SearchSuggest({ groups, active, onPick }: { groups: readonly SuggestionGroup[]; active: number; onPick: (item: Suggestion) => void }) {
  let index = -1
  return (
    <div role="listbox" aria-label="Search suggestions" className="absolute left-0 top-[calc(100%+10px)] z-30 max-h-[min(560px,calc(100dvh-220px))] w-[min(440px,calc(100vw-48px))] overflow-y-auto rounded-[28px] bg-white px-3 pb-3 pt-2 text-left shadow-[0_10px_36px_rgba(0,10,20,0.16)]">
      {groups.map(group => (
        <div key={group.heading ?? "matches"}>
          {group.heading && <p className="px-3 pb-1.5 pt-4 text-[13px] text-[#000a14]">{group.heading}</p>}
          {group.items.map(item => {
            index += 1
            const [bg, fg] = (item.tone ? TONES[item.tone] : undefined) ?? NEUTRAL
            return (
              <button
                key={item.id} type="button" role="option" aria-selected={index === active}
                onMouseDown={e => e.preventDefault()} onClick={() => onPick(item)}
                className={`flex w-full items-center gap-4 rounded-[16px] px-3 py-2 text-left transition-colors hover:bg-[#f7f7f7] ${index === active ? "bg-[#f7f7f7]" : ""}`}
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-[14px]" style={{ background: bg, color: fg }}>
                  <svg viewBox="0 0 20 20" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[item.icon] ?? ICONS.search}</svg>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium">{item.label}</span>
                  <span className="block truncate text-[14px] text-[#6b6b6b]">{item.sub}</span>
                </span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
