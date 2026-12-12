/**
 * Wall-clock dates and times in the member's zone, and their conversion to UTC
 * instants. Pure functions over Effect's `DateTime`, shared by the intent
 * parser and the concierge. Claude only ever produces and reads local dates
 * and times; every conversion to or from an instant happens here.
 */
import { DateTime, Option } from "effect"
import type { TimeWindow } from "@open-seats/domain"

/** A calendar date with no zone attached (month is 1–12). */
export interface LocalDate {
  readonly year: number
  readonly month: number
  readonly day: number
}

/** Minutes after local midnight, 0–1440 (1440 is "24:00", the end of the day). */
export type MinuteOfDay = number

/** A window as Claude states it: a local date plus a start and end on a 24-hour clock. */
export interface LocalWindow {
  readonly date: string
  readonly start: string
  readonly end: string
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const

const pad2 = (n: number): string => String(n).padStart(2, "0")

// ---- parsing ---------------------------------------------------------------

const asUtcDate = (date: LocalDate): Option.Option<DateTime.Utc> =>
  DateTime.make({ year: date.year, month: date.month, day: date.day })

/** Parses `YYYY-MM-DD`, rejecting dates that do not exist (2026-02-30). */
export const parseLocalDate = (text: string): Option.Option<LocalDate> => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim())
  if (match === null) return Option.none()
  const date: LocalDate = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  return asUtcDate(date).pipe(
    Option.filter((utc) => {
      // An impossible date rolls over (Feb 30 -> Mar 2), so the parts no longer match.
      const parts = DateTime.toPartsUtc(utc)
      return parts.year === date.year && parts.month === date.month && parts.day === date.day
    }),
    Option.map(() => date)
  )
}

/** Parses `HH:mm` (seconds are tolerated and ignored). `24:00` is the end of the day. */
export const parseMinuteOfDay = (text: string): Option.Option<MinuteOfDay> => {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(text.trim())
  if (match === null) return Option.none()
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (minute > 59 || hour > 24 || (hour === 24 && minute !== 0)) return Option.none()
  return Option.some(hour * 60 + minute)
}

// ---- calendar arithmetic (no zone involved) --------------------------------

export const formatLocalDate = (date: LocalDate): string =>
  `${String(date.year).padStart(4, "0")}-${pad2(date.month)}-${pad2(date.day)}`

/** Adds whole days to a calendar date. */
export const addDays = (date: LocalDate, days: number): LocalDate => {
  const parts = DateTime.toPartsUtc(
    DateTime.add(DateTime.makeUnsafe({ year: date.year, month: date.month, day: date.day }), { days })
  )
  return { year: parts.year, month: parts.month, day: parts.day }
}

export const compareLocalDates = (a: LocalDate, b: LocalDate): number =>
  a.year !== b.year ? a.year - b.year : a.month !== b.month ? a.month - b.month : a.day - b.day

/** 0 for Sunday through 6 for Saturday. */
export const weekdayOf = (date: LocalDate): number =>
  DateTime.toPartsUtc(DateTime.makeUnsafe({ year: date.year, month: date.month, day: date.day })).weekDay

export const weekdayName = (date: LocalDate): string => WEEKDAYS[weekdayOf(date)] ?? ""

// ---- between instants and wall-clock time ----------------------------------

/** The member's wall clock at an instant. */
export interface LocalMoment {
  readonly date: LocalDate
  readonly minuteOfDay: MinuteOfDay
}

export const toLocal = (instant: DateTime.DateTime, zone: DateTime.TimeZone): LocalMoment => {
  const parts = DateTime.toParts(DateTime.setZone(instant, zone))
  return {
    date: { year: parts.year, month: parts.month, day: parts.day },
    minuteOfDay: parts.hour * 60 + parts.minute
  }
}

/**
 * The instant at which the member's wall clock shows `date` and `minuteOfDay`.
 * `1440` is midnight at the end of that date. In a daylight-saving gap the
 * time moves forward to the next one that exists; a repeated time resolves to
 * its first occurrence.
 */
export const localToUtc = (
  date: LocalDate,
  minuteOfDay: MinuteOfDay,
  zone: DateTime.TimeZone
): Option.Option<DateTime.Utc> => {
  const day = minuteOfDay >= 1440 ? addDays(date, 1) : date
  const minutes = minuteOfDay >= 1440 ? minuteOfDay - 1440 : minuteOfDay
  return DateTime.makeZoned(
    { year: day.year, month: day.month, day: day.day, hour: Math.floor(minutes / 60), minute: minutes % 60 },
    { timeZone: zone, adjustForTimeZone: true, disambiguation: "compatible" }
  ).pipe(Option.map(DateTime.toUtc))
}

/**
 * Converts a local window to UTC instants. An end at or before the start means
 * the window runs past midnight and ends on the next day. Returns `None` when a
 * field does not parse or the window is empty (possible only inside a
 * daylight-saving gap).
 */
export const windowToUtc = (window: LocalWindow, zone: DateTime.TimeZone): Option.Option<TimeWindow> =>
  Option.gen(function*() {
    const date = yield* parseLocalDate(window.date)
    const start = yield* parseMinuteOfDay(window.start)
    const end = yield* parseMinuteOfDay(window.end)
    if (start >= 1440) return yield* Option.none()
    const startsAt = yield* localToUtc(date, start, zone)
    const endsAt = yield* (end <= start ? localToUtc(addDays(date, 1), end, zone) : localToUtc(date, end, zone))
    if (!DateTime.isGreaterThan(endsAt, startsAt)) return yield* Option.none()
    return { startsAt, endsAt }
  })

/** The window `startMinute`–`endMinute` on each of `count` consecutive days starting at `from`. */
export const dailyWindows = (
  from: LocalDate,
  count: number,
  startMinute: MinuteOfDay,
  endMinute: MinuteOfDay,
  zone: DateTime.TimeZone
): ReadonlyArray<TimeWindow> => {
  const windows: Array<TimeWindow> = []
  for (let offset = 0; offset < count; offset++) {
    const date = addDays(from, offset)
    const startsAt = localToUtc(date, startMinute, zone)
    const endsAt = localToUtc(date, endMinute, zone)
    if (Option.isSome(startsAt) && Option.isSome(endsAt) && DateTime.isGreaterThan(endsAt.value, startsAt.value)) {
      windows.push({ startsAt: startsAt.value, endsAt: endsAt.value })
    }
  }
  return windows
}

// ---- formatting ------------------------------------------------------------
// Written by hand instead of with Intl so the text is identical on every
// platform (Intl output differs between ICU versions, e.g. the space before "PM").

const clockParts = (minuteOfDay: MinuteOfDay): { readonly text: string; readonly period: "AM" | "PM" } => {
  const minutes = ((minuteOfDay % 1440) + 1440) % 1440
  const hour24 = Math.floor(minutes / 60)
  const minute = minutes % 60
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return { text: minute === 0 ? String(hour12) : `${hour12}:${pad2(minute)}`, period: hour24 < 12 ? "AM" : "PM" }
}

/** "5 PM", "5:30 PM", "12 AM". */
export const formatClock = (minuteOfDay: MinuteOfDay): string => {
  const clock = clockParts(minuteOfDay)
  return `${clock.text} ${clock.period}`
}

/** "5–9 PM", "10 AM–1 PM", "9 PM–1 AM". */
export const formatClockRange = (start: MinuteOfDay, end: MinuteOfDay): string => {
  const from = clockParts(start)
  const to = clockParts(end)
  return from.period === to.period && start % 1440 < end % 1440
    ? `${from.text}–${to.text} ${to.period}`
    : `${from.text} ${from.period}–${to.text} ${to.period}`
}

/** "Thu Dec 17". */
export const formatDay = (date: LocalDate): string =>
  `${weekdayName(date).slice(0, 3)} ${MONTHS[date.month - 1] ?? ""} ${date.day}`

/** "Thu Dec 17, 6:30 PM" in the given zone. */
export const formatLocalDateTime = (instant: DateTime.DateTime, zone: DateTime.TimeZone): string => {
  const local = toLocal(instant, zone)
  return `${formatDay(local.date)}, ${formatClock(local.minuteOfDay)}`
}

/** "Thursday 2026-12-17 18:30", the form used when telling Claude what time it is. */
export const formatLocalForPrompt = (instant: DateTime.DateTime, zone: DateTime.TimeZone): string => {
  const local = toLocal(instant, zone)
  const hour = Math.floor(local.minuteOfDay / 60)
  return `${weekdayName(local.date)} ${formatLocalDate(local.date)} ${pad2(hour)}:${pad2(local.minuteOfDay % 60)}`
}

/**
 * The coming days with their weekday names, one per line, so Claude reads
 * dates off a calendar instead of computing them.
 */
export const calendarLines = (today: LocalDate, days: number): ReadonlyArray<string> => {
  const lines: Array<string> = []
  for (let offset = 0; offset < days; offset++) {
    const date = addDays(today, offset)
    const label = offset === 0 ? " (today)" : offset === 1 ? " (tomorrow)" : ""
    lines.push(`${formatLocalDate(date)} ${weekdayName(date)}${label}`)
  }
  return lines
}
