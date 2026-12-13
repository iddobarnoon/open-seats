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

export const formatTime = (ms: number, timeZone: string): string =>
  formatter(timeZone, "time", { hour: "numeric", minute: "2-digit" }).format(ms)

export const formatDate = (ms: number, timeZone: string): string =>
  formatter(timeZone, "date", { weekday: "short", month: "short", day: "numeric" }).format(ms)

export const formatLongDate = (ms: number, timeZone: string): string =>
  formatter(timeZone, "longdate", { weekday: "long", month: "long", day: "numeric" }).format(ms)

export const formatWeekday = (ms: number, timeZone: string): string =>
  formatter(timeZone, "weekday", { weekday: "short" }).format(ms)

export const formatDateTime = (ms: number, timeZone: string): string =>
  formatter(timeZone, "datetime", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(ms)

const zoned = (ms: number, timeZone: string): DateTime.Zoned =>
  Option.getOrElse(
    DateTime.setZoneNamed(DateTime.makeUnsafe(ms), timeZone),
    () => DateTime.setZoneNamedUnsafe(DateTime.makeUnsafe(ms), DEFAULT_TIME_ZONE)
  )

export const localHour = (ms: number, timeZone: string): number => DateTime.getPart(zoned(ms, timeZone), "hour")

export const dayDiff = (ms: number, fromMs: number, timeZone: string): number => {
  const a = DateTime.toEpochMillis(DateTime.startOf(zoned(ms, timeZone), "day"))
  const b = DateTime.toEpochMillis(DateTime.startOf(zoned(fromMs, timeZone), "day"))
  return Math.round((a - b) / 86_400_000)
}

export const dayLabel = (ms: number, now: number, timeZone: string): string => {
  const diff = dayDiff(ms, now, timeZone)
  if (diff === 0) return localHour(ms, timeZone) >= 17 ? "Tonight" : "Today"
  if (diff === 1) return "Tomorrow"
  if (diff === -1) return "Yesterday"
  if (diff > 1 && diff < 7) return formatWeekday(ms, timeZone)
  return formatDate(ms, timeZone)
}

export const formatWhen = (ms: number, now: number, timeZone: string): string =>
  `${dayLabel(ms, now, timeZone)} ${formatTime(ms, timeZone)}`

const unit = (value: number, label: string): string => `${value} ${label}`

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

/** Compact length for listing rows: "45 min", "2h", "1.25h", "2.5h". */
export const shortDuration = (ms: number): string => {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round((minutes / 60) * 100) / 100
  return `${hours}h`
}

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

export const countdown = (msLeft: number): string => {
  const total = Math.max(0, Math.ceil(msLeft / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${seconds.toString().padStart(2, "0")}`
}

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

const DAY_ROLLOVER_HOURS = 4

export const whenWindow = (when: When, now: number, timeZone: string): Window => {
  const current = zoned(now, timeZone)
  const beforeRollover = DateTime.getPart(current, "hour") < DAY_ROLLOVER_HOURS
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

export const toLocalInput = (ms: number, timeZone: string): string => {
  const parts = DateTime.toParts(zoned(ms, timeZone))
  const pad = (value: number): string => value.toString().padStart(2, "0")
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`
}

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

export const atLocalTime = (now: number, timeZone: string, days: number, hours: number, minutes = 0): DateTime.Utc => {
  const day = DateTime.add(DateTime.startOf(zoned(now, timeZone), "day"), { days })
  return DateTime.toUtc(DateTime.setParts(day, { hour: hours, minute: minutes }))
}

export const localWeekDay = (ms: number, timeZone: string): number => DateTime.getPart(zoned(ms, timeZone), "weekDay")
