import { DateTime, Option } from "effect"
import type { TimeWindow } from "@open-seats/domain"

export interface LocalDate {
  readonly year: number
  readonly month: number
  readonly day: number
}

export type MinuteOfDay = number

export interface LocalWindow {
  readonly date: string
  readonly start: string
  readonly end: string
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const

const pad2 = (n: number): string => String(n).padStart(2, "0")

const asUtcDate = (date: LocalDate): Option.Option<DateTime.Utc> =>
  DateTime.make({ year: date.year, month: date.month, day: date.day })

export const parseLocalDate = (text: string): Option.Option<LocalDate> => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim())
  if (match === null) return Option.none()
  const date: LocalDate = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  return asUtcDate(date).pipe(
    Option.filter((utc) => {
      const parts = DateTime.toPartsUtc(utc)
      return parts.year === date.year && parts.month === date.month && parts.day === date.day
    }),
    Option.map(() => date)
  )
}

export const parseMinuteOfDay = (text: string): Option.Option<MinuteOfDay> => {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(text.trim())
  if (match === null) return Option.none()
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (minute > 59 || hour > 24 || (hour === 24 && minute !== 0)) return Option.none()
  return Option.some(hour * 60 + minute)
}

export const formatLocalDate = (date: LocalDate): string =>
  `${String(date.year).padStart(4, "0")}-${pad2(date.month)}-${pad2(date.day)}`

export const addDays = (date: LocalDate, days: number): LocalDate => {
  const parts = DateTime.toPartsUtc(
    DateTime.add(DateTime.makeUnsafe({ year: date.year, month: date.month, day: date.day }), { days })
  )
  return { year: parts.year, month: parts.month, day: parts.day }
}

export const compareLocalDates = (a: LocalDate, b: LocalDate): number =>
  a.year !== b.year ? a.year - b.year : a.month !== b.month ? a.month - b.month : a.day - b.day

export const weekdayOf = (date: LocalDate): number =>
  DateTime.toPartsUtc(DateTime.makeUnsafe({ year: date.year, month: date.month, day: date.day })).weekDay

export const weekdayName = (date: LocalDate): string => WEEKDAYS[weekdayOf(date)] ?? ""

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

const clockParts = (minuteOfDay: MinuteOfDay): { readonly text: string; readonly period: "AM" | "PM" } => {
  const minutes = ((minuteOfDay % 1440) + 1440) % 1440
  const hour24 = Math.floor(minutes / 60)
  const minute = minutes % 60
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return { text: minute === 0 ? String(hour12) : `${hour12}:${pad2(minute)}`, period: hour24 < 12 ? "AM" : "PM" }
}

export const formatClock = (minuteOfDay: MinuteOfDay): string => {
  const clock = clockParts(minuteOfDay)
  return `${clock.text} ${clock.period}`
}

export const formatClockRange = (start: MinuteOfDay, end: MinuteOfDay): string => {
  const from = clockParts(start)
  const to = clockParts(end)
  return from.period === to.period && start % 1440 < end % 1440
    ? `${from.text}–${to.text} ${to.period}`
    : `${from.text} ${from.period}–${to.text} ${to.period}`
}

export const formatDay = (date: LocalDate): string =>
  `${weekdayName(date).slice(0, 3)} ${MONTHS[date.month - 1] ?? ""} ${date.day}`

export const formatLocalDateTime = (instant: DateTime.DateTime, zone: DateTime.TimeZone): string => {
  const local = toLocal(instant, zone)
  return `${formatDay(local.date)}, ${formatClock(local.minuteOfDay)}`
}

export const formatLocalForPrompt = (instant: DateTime.DateTime, zone: DateTime.TimeZone): string => {
  const local = toLocal(instant, zone)
  const hour = Math.floor(local.minuteOfDay / 60)
  return `${weekdayName(local.date)} ${formatLocalDate(local.date)} ${pad2(hour)}:${pad2(local.minuteOfDay % 60)}`
}

export const calendarLines = (today: LocalDate, days: number): ReadonlyArray<string> => {
  const lines: Array<string> = []
  for (let offset = 0; offset < days; offset++) {
    const date = addDays(today, offset)
    const label = offset === 0 ? " (today)" : offset === 1 ? " (tomorrow)" : ""
    lines.push(`${formatLocalDate(date)} ${weekdayName(date)}${label}`)
  }
  return lines
}
