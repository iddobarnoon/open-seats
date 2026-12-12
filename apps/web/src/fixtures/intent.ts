/**
 * A small stand-in for the server's Claude intent parser: turns a sentence
 * into a `WatchRule` with keyword rules, so the agent screen can be shown
 * without a server. It only needs to handle the kind of sentence in the demo.
 */
import type { DateTime } from "effect"
import type { Category, Listing, TimeWindow, WatchRule } from "../api/types.ts"
import { categoryLabel } from "../lib/category.ts"
import { number } from "../lib/format.ts"
import { atLocalTime, formatDate, formatTime, localWeekDay, toMillis } from "../lib/time.ts"

const weekDays: ReadonlyArray<readonly [RegExp, number]> = [
  [/\bsun(day)?s?\b/, 0],
  [/\bmon(day)?s?\b/, 1],
  [/\btue(s|sday)?s?\b/, 2],
  [/\bwed(nesday)?s?\b/, 3],
  [/\bthu(r|rs|rsday)?s?\b/, 4],
  [/\bfri(day)?s?\b/, 5],
  [/\bsat(urday)?s?\b/, 6]
]

const categoryWords: ReadonlyArray<readonly [RegExp, ReadonlyArray<Category>]> = [
  [/potter|ceramic|wheel|clay/, ["pottery"]],
  [/tuft|rug/, ["tufting"]],
  [/paint|draw|gallery|\bart\b|print/, ["art"]],
  [/craft|bookbind|knit|sew/, ["craft"]],
  [/cook|bak|noodle|food|dinner/, ["cooking"]],
  [/pilates|yoga|workout|fitness|gym|\brun/, ["fitness"]],
  [/danc|salsa/, ["dance"]],
  [/music|jazz|concert|listening/, ["music"]],
  [/comedy|stand-?up|improv/, ["comedy"]],
  [/theat(er|re)|\bplay\b/, ["theater"]],
  [/wellness|sauna|sound bath|meditat|breathwork|spa/, ["wellness"]],
  [/social|meet people|board game|mixer/, ["social"]],
  [/talk|lecture|panel/, ["talk"]]
]

const to24 = (hour: number, meridiem: string | undefined, assumeEvening: boolean): number => {
  if (meridiem === "pm") return hour === 12 ? 12 : hour + 12
  if (meridiem === "am") return hour === 12 ? 0 : hour
  // "between 5 and 9" with no am/pm: people mean the evening.
  return assumeEvening && hour < 12 && hour <= 10 ? hour + 12 : hour
}

interface Hours {
  readonly from: number
  readonly to: number
}

const hoursOf = (text: string): Hours => {
  const range =
    /(?:between|from)\s+(\d{1,2})(?::\d{2})?\s*(am|pm)?\s*(?:and|to|-|–|until|till)\s*(\d{1,2})(?::\d{2})?\s*(am|pm)?/.exec(text) ??
    /\b(\d{1,2})(?::\d{2})?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::\d{2})?\s*(am|pm)\b/.exec(text)
  if (range !== null) {
    const endMeridiem = range[4]
    const startMeridiem = range[2] ?? endMeridiem
    const from = to24(Number(range[1]), startMeridiem, true)
    const to = to24(Number(range[3]), endMeridiem, true)
    if (to > from) return { from, to }
  }
  const after = /after\s+(\d{1,2})(?::\d{2})?\s*(am|pm)?/.exec(text)
  if (after !== null) return { from: to24(Number(after[1]), after[2], true), to: 23 }
  if (/morning/.test(text)) return { from: 7, to: 12 }
  if (/afternoon/.test(text)) return { from: 12, to: 17 }
  if (/tonight|evening|night|after work/.test(text)) return { from: 17, to: 23 }
  return { from: 8, to: 23 }
}

const hourLabel = (hour: number): string => {
  const meridiem = hour >= 12 ? "PM" : "AM"
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return `${twelve} ${meridiem}`
}

/** "5–9 PM", or "10 AM–2 PM" when the range crosses noon. */
const hoursLabel = (from: number, to: number): string => {
  const sameHalf = from < 12 === to < 12
  const start = sameHalf ? hourLabel(from).replace(/ (AM|PM)$/, "") : hourLabel(from)
  return `${start}–${hourLabel(to)}`
}

const list = (items: ReadonlyArray<string>): string => {
  if (items.length <= 1) return items.join("")
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`
}

export type IntentResult =
  | { readonly ok: true; readonly rule: WatchRule }
  | { readonly ok: false; readonly message: string }

export const parseIntent = (
  input: string,
  options: {
    readonly now: number
    readonly timeZone: string
    readonly homeNeighborhood: string
    readonly knownNeighborhoods: ReadonlyArray<string>
  }
): IntentResult => {
  const text = input.toLowerCase()
  const { now, timeZone } = options
  const today = localWeekDay(now, timeZone)

  const dayOffsets = new Set<number>()
  if (/\btonight\b|\btoday\b|this evening/.test(text)) dayOffsets.add(0)
  if (/\btomorrow\b/.test(text)) dayOffsets.add(1)
  if (/weekend/.test(text)) {
    dayOffsets.add((6 - today + 7) % 7)
    dayOffsets.add((7 - today) % 7)
  }
  for (const [pattern, weekDay] of weekDays) {
    if (pattern.test(text)) dayOffsets.add((weekDay - today + 7) % 7)
  }
  if (/this week|any ?(day|time)|whenever/.test(text)) {
    for (let day = 0; day < 7; day++) dayOffsets.add(day)
  }
  if (dayOffsets.size === 0) {
    return {
      ok: false,
      message: "I couldn't tell when you're free. Add a day or a time, like \"Thursday between 5 and 9\"."
    }
  }

  const hours = hoursOf(text)
  const windows: Array<TimeWindow> = []
  for (const offset of [...dayOffsets].sort((a, b) => a - b)) {
    let startsAt: DateTime.Utc = atLocalTime(now, timeZone, offset, hours.from)
    let endsAt: DateTime.Utc = atLocalTime(now, timeZone, offset, hours.to)
    if (toMillis(endsAt) <= now) {
      // That window has already passed today: the member means next week.
      startsAt = atLocalTime(now, timeZone, offset + 7, hours.from)
      endsAt = atLocalTime(now, timeZone, offset + 7, hours.to)
    }
    windows.push({ startsAt, endsAt })
  }

  const categories = new Set<Category>()
  for (const [pattern, matched] of categoryWords) {
    if (pattern.test(text)) for (const category of matched) categories.add(category)
  }
  if (categories.size === 0 && /artsy|creative|make something|hands-on/.test(text)) {
    for (const category of ["pottery", "tufting", "art", "craft"] as const) categories.add(category)
  }

  const pointsMatch = /(?:under|below|less than|max(?:imum)?|up to)\s+([\d,.]+)\s*(k)?\s*(?:points|pts)/.exec(text)
  const maxPoints =
    pointsMatch === null ? null : Math.round(Number((pointsMatch[1] ?? "0").replaceAll(",", "")) * (pointsMatch[2] === "k" ? 1000 : 1))

  const partySize = /for two|for 2|two of us|with a friend|me and|date night|\b2 (seats|tickets|people)/.test(text) ? 2 : 1
  const autoHold = /book it|hold it|grab it|book (one|a seat|me)|reserve|sign me up|get me in/.test(text)

  const neighborhoods = options.knownNeighborhoods.filter((name) => text.includes(name.toLowerCase()))
  if (neighborhoods.length === 0 && /near me|nearby|close to home|my neighbou?rhood/.test(text)) {
    neighborhoods.push(options.homeNeighborhood)
  }

  const what = categories.size === 0 ? "Anything" : list([...categories].map((category) => categoryLabel(category)))
  const first = windows[0]
  const days =
    windows.length === 1 && first !== undefined
      ? formatDate(toMillis(first.startsAt), timeZone)
      : windows.length === 7
        ? "any day this week"
        : windows.map((window) => formatDate(toMillis(window.startsAt), timeZone).split(",")[0]).join(" and ")
  const summary = [
    `${what.charAt(0)}${what.slice(1).toLowerCase()}`,
    `${days}, ${hoursLabel(hours.from, hours.to)}`,
    ...(neighborhoods.length > 0 ? [neighborhoods.join(" or ")] : []),
    ...(maxPoints === null ? [] : [`under ${number(maxPoints)} pts`]),
    ...(partySize > 1 ? [`${partySize} seats`] : [])
  ].join(", ")

  return {
    ok: true,
    rule: { summary, windows, categories: [...categories], keywords: [], neighborhoods, maxPoints, partySize, autoHold }
  }
}

/** The matching rule described in `Watch.ts`. */
export const matches = (rule: WatchRule, listing: Listing, now: number): boolean => {
  const start = toMillis(listing.startsAt)
  if (listing.status !== "open" || start <= now) return false
  if (listing.seatsLeft !== null && listing.seatsLeft < rule.partySize) return false
  const inWindow =
    rule.windows.length === 0 ||
    rule.windows.some((window) => start >= toMillis(window.startsAt) && start <= toMillis(window.endsAt))
  if (!inWindow) return false
  const text = `${listing.title} ${listing.description} ${listing.tags.join(" ")}`.toLowerCase()
  const wanted =
    (rule.categories.length === 0 && rule.keywords.length === 0) ||
    rule.categories.includes(listing.category) ||
    rule.keywords.some((keyword) => text.includes(keyword.toLowerCase()))
  if (!wanted) return false
  if (rule.neighborhoods.length > 0 && !rule.neighborhoods.includes(listing.neighborhood)) return false
  if (rule.maxPoints !== null && listing.pointsPrice * rule.partySize > rule.maxPoints) return false
  return true
}

export const categoriesIn = (input: string): ReadonlyArray<Category> => {
  const text = input.toLowerCase()
  const found = new Set<Category>()
  for (const [pattern, matched] of categoryWords) {
    if (pattern.test(text)) for (const category of matched) found.add(category)
  }
  if (found.size === 0 && /artsy|creative/.test(text)) {
    for (const category of ["pottery", "tufting", "art", "craft"] as const) found.add(category)
  }
  return [...found]
}

export const describeWhen = (startsAt: DateTime.Utc, timeZone: string): string =>
  `${formatDate(toMillis(startsAt), timeZone)}, ${formatTime(toMillis(startsAt), timeZone)}`
