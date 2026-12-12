import { DateTime, Option } from "effect"

export const NEW_YORK = "America/New_York"

const zone = DateTime.zoneMakeNamedUnsafe(NEW_YORK)

export interface LocalDate {
  readonly year: number
  readonly month: number
  readonly day: number
}

export interface LocalTime {
  readonly hour: number
  readonly minute: number
}

export interface WallClock extends LocalDate, LocalTime {}

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

const daysInMonth = (year: number, month: number) =>
  month === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31

const isValidDate = ({ day, month, year }: LocalDate) =>
  Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day) &&
  year >= 2000 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)

const isValidTime = ({ hour, minute }: LocalTime) =>
  Number.isInteger(hour) && Number.isInteger(minute) && hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59

export const newYorkInstant = (clock: WallClock): Option.Option<DateTime.Utc> =>
  isValidDate(clock) && isValidTime(clock)
    ? Option.map(
      DateTime.makeZoned(
        { year: clock.year, month: clock.month, day: clock.day, hour: clock.hour, minute: clock.minute },
        { timeZone: zone, adjustForTimeZone: true }
      ),
      DateTime.toUtc
    )
    : Option.none()

export const parseLocalDate = (text: string): Option.Option<LocalDate> => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim())
  if (match === null) return Option.none()
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  return isValidDate(date) ? Option.some(date) : Option.none()
}

export const parseLocalTime = (text: string): Option.Option<LocalTime> => {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text.trim())
  if (match === null) return Option.none()
  const time = { hour: Number(match[1]), minute: Number(match[2]) }
  return isValidTime(time) ? Option.some(time) : Option.none()
}

export const newYorkInstantFrom = (date: string, time: string): Option.Option<DateTime.Utc> =>
  Option.flatMap(
    parseLocalDate(date),
    (d) => Option.flatMap(parseLocalTime(time), (t) => newYorkInstant({ ...d, ...t }))
  )

export const parseInstant = (text: string): Option.Option<DateTime.Utc> =>
  /(?:Z|[+-]\d{2}:?\d{2})$/.test(text.trim()) ? Option.map(DateTime.make(text.trim()), DateTime.toUtc) : Option.none()

export const newYorkClock = (instant: DateTime.Utc): WallClock & { readonly weekDay: number } => {
  const parts = DateTime.toParts(DateTime.setZone(instant, zone))
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    weekDay: parts.weekDay
  }
}

const pad = (value: number) => String(value).padStart(2, "0")

export const newYorkDate = (instant: DateTime.Utc): string => {
  const clock = newYorkClock(instant)
  return `${clock.year}-${pad(clock.month)}-${pad(clock.day)}`
}

const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export const formatNewYork = (instant: DateTime.Utc): string => {
  const clock = newYorkClock(instant)
  const hour12 = clock.hour % 12 === 0 ? 12 : clock.hour % 12
  return `${WEEK_DAYS[clock.weekDay] ?? "?"} ${MONTHS[clock.month - 1] ?? "?"} ${clock.day}, ${hour12}:${
    pad(clock.minute)
  } ${clock.hour < 12 ? "AM" : "PM"}`
}

export const monthNumber = (name: string): Option.Option<number> => {
  const index = MONTHS.findIndex((month) => name.trim().toLowerCase().startsWith(month.toLowerCase()))
  return index >= 0 ? Option.some(index + 1) : Option.none()
}

export const upcomingYear = (now: DateTime.Utc, month: number, day: number): number => {
  const today = newYorkClock(now)
  const passed = month < today.month || (month === today.month && day < today.day)
  return passed ? today.year + 1 : today.year
}
