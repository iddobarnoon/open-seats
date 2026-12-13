import type { Listing } from "../api/types.ts"
import { ACTIVITIES, NO_FILTERS, matchesFilters } from "./Filters.tsx"
import { CATS } from "./ExperienceFeed.tsx"
import { matchesSearch } from "../lib/discovery.ts"
import { formatWhen, toMillis } from "../lib/time.ts"

/* What the search box offers while you type: categories, activities, studios and experiences that
   match, built from the listings on the page. Nothing is searched until you pick a row or press Enter. */

export type Suggestion =
  | { kind: "category"; id: string; label: string; sub: string; glyph: string; cat: string }
  | { kind: "activity"; id: string; label: string; sub: string; cat: string; activity: string; count: number }
  | { kind: "studio" | "experience" | "search"; id: string; label: string; sub: string; query: string }

const starts = (label: string, text: string): boolean => {
  const words = label.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  const asked = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  return asked.length > 0 && asked.every(a => words.some(w => w.startsWith(a)))
}
const seats = (n: number): string => `${n} ${n === 1 ? "experience" : "experiences"}`

export function suggest(text: string, listings: readonly Listing[], now: number, zone: string): Suggestion[] {
  const upcoming = listings.filter(l => toMillis(l.startsAt) > now)
  const typed = text.trim()
  const activities = ACTIVITIES.flatMap((a): Suggestion[] => {
    const count = upcoming.filter(l => matchesFilters(l, { ...NO_FILTERS, activities: [a.key] }, now, zone)).length
    const cat = CATS.find(c => c.key === a.group)
    return count > 0 && cat ? [{ kind: "activity", id: `a-${a.key}`, label: a.label, sub: `${cat.label} · ${seats(count)}`, cat: cat.key, activity: a.key, count }] : []
  })
  if (!typed) return [...activities].sort((a, b) => (b.kind === "activity" ? b.count : 0) - (a.kind === "activity" ? a.count : 0)).slice(0, 6)

  const cats = CATS.flatMap((c): Suggestion[] => {
    const count = upcoming.filter(l => c.match(l, now, zone)).length
    return starts(c.label, typed) && count > 0 ? [{ kind: "category", id: `c-${c.key}`, label: c.label, sub: `Category · ${seats(count)}`, glyph: c.glyph, cat: c.key }] : []
  })
  const studios = new Map<string, number>()
  for (const l of upcoming) if (starts(l.merchantName, typed)) studios.set(l.merchantName, (studios.get(l.merchantName) ?? 0) + 1)
  const titles = new Map<string, Listing>()
  for (const l of upcoming) if (starts(l.title, typed) && !titles.has(l.title)) titles.set(l.title, l)
  const total = upcoming.filter(l => matchesSearch(l, typed)).length

  return [
    ...cats,
    ...activities.filter(a => starts(a.label, typed)).slice(0, 3),
    ...[...studios].slice(0, 3).map(([name, count]): Suggestion => ({ kind: "studio", id: `s-${name}`, label: name, sub: `Studio · ${seats(count)}`, query: name })),
    ...[...titles.values()].slice(0, 4).map((l): Suggestion => ({ kind: "experience", id: `e-${l.id}`, label: l.title, sub: `${l.merchantName} · ${formatWhen(toMillis(l.startsAt), now, zone)}`, query: l.title })),
    { kind: "search", id: "search", label: `Search for “${typed}”`, sub: total === 0 ? "No matches right now" : seats(total), query: typed }
  ]
}

const ICONS: Record<Suggestion["kind"], string> = {
  category: "",
  activity: "M10 2.5 12 8l5.5.3-4.3 3.5 1.5 5.4L10 14.2l-4.7 3 1.5-5.4L2.5 8.3 8 8l2-5.5Z",
  studio: "M3.5 8.5 10 3.5l6.5 5M5 8v8.5h10V8M8.5 16.5v-4h3v4",
  experience: "M3 7.5a1.5 1.5 0 0 1 1.5-1.5h11A1.5 1.5 0 0 1 17 7.5V9a1.5 1.5 0 0 0 0 3v1.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 13.5V12a1.5 1.5 0 0 0 0-3V7.5Z",
  search: "M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12Zm4.5-1.5L17 17"
}

export function SearchSuggest({ items, active, heading, onPick }: {
  items: readonly Suggestion[]; active: number; heading: string | null; onPick: (item: Suggestion) => void
}) {
  return (
    <div role="listbox" aria-label="Search suggestions" className="absolute left-0 top-[calc(100%+10px)] z-30 w-[min(440px,calc(100vw-48px))] rounded-[24px] bg-white p-2 text-left shadow-[0_8px_30px_rgba(0,10,20,0.16),0_0_0_1px_#eceff1]">
      {heading && <p className="px-3 pb-1 pt-2 text-[12px] font-medium text-[#6b6b6b]">{heading}</p>}
      {items.map((item, index) => (
        <button
          key={item.id} type="button" role="option" aria-selected={index === active}
          onMouseDown={e => e.preventDefault()} onClick={() => onPick(item)}
          className={`flex w-full items-center gap-3 rounded-[16px] px-3 py-2 text-left hover:bg-[#f5f5f5] ${index === active ? "bg-[#f5f5f5]" : ""}`}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[#f0f0f0] text-[18px]">
            {item.kind === "category" ? item.glyph : <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[item.kind]} /></svg>}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-medium">{item.label}</span>
            <span className="block truncate text-[13px] text-[#6b6b6b]">{item.sub}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
