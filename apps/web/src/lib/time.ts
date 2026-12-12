/**
 * Dates and times as the member reads them: always in the zone the server
 * reports in `system.config.timeZone`, formatted with `Intl.DateTimeFormat`.
 */
import { DateTime, Option } from "effect"

export const DEFAULT_TIME_ZONE = "America/New_York"

const formatters = new Map<string, Intl.DateTimeFormat>()

const formatter = (timeZone: string, key: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  const cacheKey = `${timeZone}|${key}`
  const cached = formatters.get(cacheKey)
  if (cached !== undefined) return cached
  const created = new Intl.DateTimeFormat("en-US", { timeZone, ...options })
  formatters.set(cacheKey, created)
  return created
}

export const toMillis = (value: DateTime.Utc): number => DateTime.toEpochMillis(value)

export const fromMillis = (ms: number): DateTime.Utc => DateTime.makeUnsafe(ms)

/** "7:00 PM" */
export const formatTime = (ms: number, timeZone: string): string =>
  formatter(timeZone, "time", { hour: "numeric", minute: "2-digit" }).format(ms)

/** "Thu, Dec 17" */
export const formatDate = (ms: number, timeZone: string): string =>
  formatter(timeZone, "date", { weekday: "short", month: "short", day: "numeric" }).format(ms)

/** "Thursday, December 17" */
export const formatLongDate = (ms: number, timeZone: string): string =>
  formatter(timeZone, "longdate", { weekday: "long", month: "long", day: "numeric" }).format(ms)

/** "Thu" */
export const formatWeekday = (ms: number, timeZone: string): string =>
  formatter(timeZone, "weekday", { weekday: "short" }).format(ms)

/** "Dec 17, 7:00 PM" */
export const formatDateTime = (ms: number, timeZone: string): string =>
  formatter(timeZone, "datetime", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(ms)

const zoned = (ms: number, timeZone: string): DateTime.Zoned =>
  Option.getOrElse(
    DateTime.setZoneNamed(DateTime.makeUnsafe(ms), timeZone),
    () => DateTime.setZoneNamedUnsafe(DateTime.makeUnsafe(ms), DEFAULT_TIME_ZONE)
  )

/** The hour of day (0-23) in the zone. */
export const localHour = (ms: number, timeZone: string): number => DateTime.getPart(zoned(ms, timeZone), "hour")

/** Whole calendar days between two instants in the zone (0 = same day, 1 = tomorrow). */
export const dayDiff = (ms: number, fromMs: number, timeZone: string): number => {
  const a = DateTime.toEpochMillis(DateTime.startOf(zoned(ms, timeZone), "day"))
  const b = DateTime.toEpochMillis(DateTime.startOf(zoned(fromMs, timeZone), "day"))
  return Math.round((a - b) / 86_400_000)
}

/** "Tonight", "Today", "Tomorrow", "Thu", or "Thu, Dec 17" for anything a week or more away. */
export const dayLabel = (ms: number, now: number, timeZone: string): string => {
  const diff = dayDiff(ms, now, timeZone)
  if (diff === 0) return localHour(ms, timeZone) >= 17 ? "Tonight" : "Today"
  if (diff === 1) return "Tomorrow"
  if (diff === -1) return "Yesterday"
  if (diff > 1 && diff < 7) return formatWeekday(ms, timeZone)
  return formatDate(ms, timeZone)
}

/** "Tonight 7:00 PM" */
export const formatWhen = (ms: number, now: number, timeZone: string): string =>
  `${dayLabel(ms, now, timeZone)} ${formatTime(ms, timeZone)}`

const unit = (value: number, label: string): string => `${value} ${label}`

/** "starts in 3 h", "starts in 45 min", "starting now", "started 20 min ago" */
export const startsIn = (ms: number, now: number): string => {
  const minutes = Math.round((ms - now) / 60_000)
  if (minutes < -90) return "already started"
  if (minutes < -4) return `started ${unit(-minutes, "min")} ago`
  if (minutes <= 4) return "starting now"
  if (minutes < 90) return `starts in ${unit(minutes, "min")}`
  const hours = Math.round(minutes / 60)
  if (hours < 36) return `starts in ${unit(hours, "h")}`
  const days = Math.round(hours / 24)
  return `starts in ${unit(days, "days")}`
}

/** "2 h 48 min", "3 days" */
export const durationWords = (ms: number): string => {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 60) return unit(minutes, "min")
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    return rest === 0 ? unit(hours, "h") : `${unit(hours, "h")} ${unit(rest, "min")}`
  }
  const days = Math.round(hours / 24)
  return unit(days, days === 1 ? "day" : "days")
}

/** "just now", "4 min ago", "3 h ago", then a date. */
export const relativeTime = (ms: number, now: number, timeZone: string): string => {
  const seconds = Math.round((now - ms) / 1000)
  if (seconds < 45) return "just now"
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`
  return formatDate(ms, timeZone)
}

/** "9:41" for a countdown; never negative. */
export const countdown = (msLeft: number): string => {
  const total = Math.max(0, Math.ceil(msLeft / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${seconds.toString().padStart(2, "0")}`
}

/** "Thu, Dec 17 · 5:00 – 9:00 PM" */
export const formatWindow = (startMs: number, endMs: number, timeZone: string): string => {
  const sameDay = dayDiff(endMs, startMs, timeZone) === 0
  const start = formatTime(startMs, timeZone)
  const end = formatTime(endMs, timeZone)
  const startShort = sameDay && start.slice(-2) === end.slice(-2) ? start.slice(0, -3) : start
  return sameDay
    ? `${formatDate(startMs, timeZone)} · ${startShort} – ${end}`
    : `${formatDate(startMs, timeZone)} ${start} – ${formatDate(endMs, timeZone)} ${end}`
}

export type When = "tonight" | "tomorrow" | "weekend" | "any"

export interface Window {
  readonly startsAfter: DateTime.Utc
  readonly startsBefore: DateTime.Utc | null
}

/** A "day" on Open Seats runs to 4 AM, so a midnight show still counts as tonight. */
const DAY_ROLLOVER_HOURS = 4

/** The instants bounding each feed filter, computed in the member's zone (DST-safe). */
export const whenWindow = (when: When, now: number, timeZone: string): Window => {
  const current = zoned(now, timeZone)
  const beforeRollover = DateTime.getPart(current, "hour") < DAY_ROLLOVER_HOURS
  // The "night" that is in progress or coming up started on this calendar day.
  const today = DateTime.startOf(beforeRollover ? DateTime.subtract(current, { days: 1 }) : current, "day")
  const rollover = (days: number): DateTime.Utc =>
    DateTime.toUtc(DateTime.add(DateTime.add(today, { days }), { hours: DAY_ROLLOVER_HOURS }))
  const nowUtc = DateTime.toUtc(current)

  switch (when) {
    case "tonight":
      return { startsAfter: nowUtc, startsBefore: rollover(1) }
    case "tomorrow":
      return { startsAfter: rollover(1), startsBefore: rollover(2) }
    case "weekend": {
      // 0 = Sunday ... 6 = Saturday
      const weekDay = DateTime.getPart(today, "weekDay")
      const daysToSaturday = weekDay === 0 ? -1 : 6 - weekDay
      const start = rollover(daysToSaturday)
      const end = rollover(daysToSaturday + 2)
      return { startsAfter: DateTime.max(start, nowUtc), startsBefore: end }
    }
    case "any":
      return { startsAfter: nowUtc, startsBefore: null }
  }
}

/** The local wall-clock value for an `<input type="datetime-local">`, in the zone. */
export const toLocalInput = (ms: number, timeZone: string): string => {
  const parts = DateTime.toParts(zoned(ms, timeZone))
  const pad = (value: number): string => value.toString().padStart(2, "0")
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`
}

/** Read an `<input type="datetime-local">` value as wall-clock time in the zone. */
export const fromLocalInput = (value: string, timeZone: string): DateTime.Utc | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (match === null) return null
  const [, year, month, day, hours, minutes] = match
  const made = DateTime.makeZoned(
    {
      year: Number(year),
      month: Number(month),
      day: Number(day),
      hour: Number(hours),
      minute: Number(minutes)
    },
    { timeZone, adjustForTimeZone: true }
  )
  return Option.isSome(made) ? DateTime.toUtc(made.value) : null
}

/** An instant for "this many days from today at this wall-clock time" in the zone. */
export const atLocalTime = (now: number, timeZone: string, days: number, hours: number, minutes = 0): DateTime.Utc => {
  const day = DateTime.add(DateTime.startOf(zoned(now, timeZone), "day"), { days })
  return DateTime.toUtc(DateTime.setParts(day, { hour: hours, minute: minutes }))
}

/** 0 = Sunday ... 6 = Saturday, in the zone. */
export const localWeekDay = (ms: number, timeZone: string): number => DateTime.getPart(zoned(ms, timeZone), "weekDay")
