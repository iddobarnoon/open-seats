import { assert, describe, it } from "@effect/vitest"
import { DateTime, Option } from "effect"
import {
  addDays,
  calendarLines,
  dailyWindows,
  formatClock,
  formatClockRange,
  formatDay,
  formatLocalDateTime,
  formatLocalForPrompt,
  localToUtc,
  parseLocalDate,
  parseMinuteOfDay,
  toLocal,
  weekdayName,
  windowToUtc
} from "../../src/agent/LocalTime.ts"

const newYork = DateTime.zoneMakeNamedUnsafe("America/New_York")
const losAngeles = DateTime.zoneMakeNamedUnsafe("America/Los_Angeles")
const london = DateTime.zoneMakeNamedUnsafe("Europe/London")

const iso = (instant: Option.Option<DateTime.Utc>): string | null =>
  Option.getOrNull(Option.map(instant, DateTime.formatIso))

const windowIso = (
  window: { readonly date: string; readonly start: string; readonly end: string },
  zone: DateTime.TimeZone
): readonly [string, string] | null =>
  Option.getOrNull(
    Option.map(
      windowToUtc(window, zone),
      (w) => [DateTime.formatIso(w.startsAt), DateTime.formatIso(w.endsAt)] as const
    )
  )

describe("LocalTime parsing", () => {
  it("reads calendar dates and rejects ones that do not exist", () => {
    assert.deepStrictEqual(Option.getOrNull(parseLocalDate("2026-12-17")), { year: 2026, month: 12, day: 17 })
    assert.deepStrictEqual(Option.getOrNull(parseLocalDate("2028-02-29")), { year: 2028, month: 2, day: 29 })
    assert.isTrue(Option.isNone(parseLocalDate("2026-02-29")))
    assert.isTrue(Option.isNone(parseLocalDate("2026-02-31")))
    assert.isTrue(Option.isNone(parseLocalDate("2026-13-01")))
    assert.isTrue(Option.isNone(parseLocalDate("12/17/2026")))
    assert.isTrue(Option.isNone(parseLocalDate("2026-12-17T17:00:00Z")))
  })

  it("reads 24-hour clock times", () => {
    assert.strictEqual(Option.getOrNull(parseMinuteOfDay("17:00")), 1020)
    assert.strictEqual(Option.getOrNull(parseMinuteOfDay("5:30")), 330)
    assert.strictEqual(Option.getOrNull(parseMinuteOfDay("00:00")), 0)
    assert.strictEqual(Option.getOrNull(parseMinuteOfDay("24:00")), 1440)
    assert.strictEqual(Option.getOrNull(parseMinuteOfDay("21:00:00")), 1260)
    assert.isTrue(Option.isNone(parseMinuteOfDay("24:30")))
    assert.isTrue(Option.isNone(parseMinuteOfDay("25:00")))
    assert.isTrue(Option.isNone(parseMinuteOfDay("17:60")))
    assert.isTrue(Option.isNone(parseMinuteOfDay("5pm")))
  })
})

describe("LocalTime calendar", () => {
  it("adds days across month and year ends", () => {
    assert.deepStrictEqual(addDays({ year: 2026, month: 12, day: 31 }, 1), { year: 2027, month: 1, day: 1 })
    assert.deepStrictEqual(addDays({ year: 2028, month: 2, day: 28 }, 1), { year: 2028, month: 2, day: 29 })
    assert.deepStrictEqual(addDays({ year: 2026, month: 3, day: 1 }, -1), { year: 2026, month: 2, day: 28 })
  })

  it("names weekdays", () => {
    assert.strictEqual(weekdayName({ year: 2026, month: 12, day: 12 }), "Saturday")
    assert.strictEqual(weekdayName({ year: 2026, month: 12, day: 17 }), "Thursday")
  })

  it("lists the coming days for the prompt", () => {
    assert.deepStrictEqual(calendarLines({ year: 2026, month: 12, day: 30 }, 4), [
      "2026-12-30 Wednesday (today)",
      "2026-12-31 Thursday (tomorrow)",
      "2027-01-01 Friday",
      "2027-01-02 Saturday"
    ])
  })
})

describe("LocalTime conversion to UTC", () => {
  it("uses the zone's offset on that date (winter and summer)", () => {
    // EST is UTC-5, EDT is UTC-4.
    assert.strictEqual(iso(localToUtc({ year: 2026, month: 12, day: 17 }, 17 * 60, newYork)), "2026-12-17T22:00:00.000Z")
    assert.strictEqual(iso(localToUtc({ year: 2026, month: 7, day: 16 }, 17 * 60, newYork)), "2026-07-16T21:00:00.000Z")
    // PST is UTC-8; BST is UTC+1.
    assert.strictEqual(iso(localToUtc({ year: 2026, month: 12, day: 17 }, 17 * 60, losAngeles)), "2026-12-18T01:00:00.000Z")
    assert.strictEqual(iso(localToUtc({ year: 2026, month: 7, day: 16 }, 17 * 60, london)), "2026-07-16T16:00:00.000Z")
  })

  it("treats 24:00 as midnight at the end of the day", () => {
    assert.strictEqual(iso(localToUtc({ year: 2026, month: 12, day: 31 }, 1440, newYork)), "2027-01-01T05:00:00.000Z")
  })

  it("converts the flagship window: Thursday 5-9 PM in New York", () => {
    assert.deepStrictEqual(windowIso({ date: "2026-12-17", start: "17:00", end: "21:00" }, newYork), [
      "2026-12-17T22:00:00.000Z",
      "2026-12-18T02:00:00.000Z"
    ])
  })

  it("runs a window past midnight when the end is at or before the start", () => {
    assert.deepStrictEqual(windowIso({ date: "2026-12-12", start: "21:00", end: "01:00" }, newYork), [
      "2026-12-13T02:00:00.000Z",
      "2026-12-13T06:00:00.000Z"
    ])
    assert.deepStrictEqual(windowIso({ date: "2026-12-12", start: "20:00", end: "00:00" }, newYork), [
      "2026-12-13T01:00:00.000Z",
      "2026-12-13T05:00:00.000Z"
    ])
    assert.deepStrictEqual(windowIso({ date: "2026-12-12", start: "20:00", end: "24:00" }, newYork), [
      "2026-12-13T01:00:00.000Z",
      "2026-12-13T05:00:00.000Z"
    ])
    // The same time for start and end is a full day.
    assert.deepStrictEqual(windowIso({ date: "2026-12-12", start: "08:00", end: "08:00" }, newYork), [
      "2026-12-12T13:00:00.000Z",
      "2026-12-13T13:00:00.000Z"
    ])
  })

  it("is correct on the days the clocks change", () => {
    // Clocks spring forward in New York on 2026-03-08 at 02:00.
    assert.deepStrictEqual(windowIso({ date: "2026-03-07", start: "17:00", end: "21:00" }, newYork), [
      "2026-03-07T22:00:00.000Z",
      "2026-03-08T02:00:00.000Z"
    ])
    assert.deepStrictEqual(windowIso({ date: "2026-03-08", start: "17:00", end: "21:00" }, newYork), [
      "2026-03-08T21:00:00.000Z",
      "2026-03-09T01:00:00.000Z"
    ])
    // A window across the change is one hour shorter in real time: 22:00 EST to 03:00 EDT.
    assert.deepStrictEqual(windowIso({ date: "2026-03-07", start: "22:00", end: "03:00" }, newYork), [
      "2026-03-08T03:00:00.000Z",
      "2026-03-08T07:00:00.000Z"
    ])
    // Clocks fall back on 2026-11-01 at 02:00.
    assert.deepStrictEqual(windowIso({ date: "2026-10-31", start: "17:00", end: "21:00" }, newYork), [
      "2026-10-31T21:00:00.000Z",
      "2026-11-01T01:00:00.000Z"
    ])
    assert.deepStrictEqual(windowIso({ date: "2026-11-01", start: "17:00", end: "21:00" }, newYork), [
      "2026-11-01T22:00:00.000Z",
      "2026-11-02T02:00:00.000Z"
    ])
    // ...and a window across it is one hour longer: 22:00 EDT to 03:00 EST.
    assert.deepStrictEqual(windowIso({ date: "2026-10-31", start: "22:00", end: "03:00" }, newYork), [
      "2026-11-01T02:00:00.000Z",
      "2026-11-01T08:00:00.000Z"
    ])
  })

  it("moves a time inside the spring gap forward and drops a window that collapses", () => {
    // 02:30 does not exist on 2026-03-08 in New York; it becomes 03:30 EDT.
    assert.strictEqual(iso(localToUtc({ year: 2026, month: 3, day: 8 }, 150, newYork)), "2026-03-08T07:30:00.000Z")
    assert.isNull(windowIso({ date: "2026-03-08", start: "02:00", end: "03:00" }, newYork))
  })

  it("rejects windows with unreadable fields", () => {
    assert.isNull(windowIso({ date: "2026-02-30", start: "17:00", end: "21:00" }, newYork))
    assert.isNull(windowIso({ date: "2026-12-17", start: "5pm", end: "21:00" }, newYork))
    assert.isNull(windowIso({ date: "2026-12-17", start: "24:00", end: "02:00" }, newYork))
    assert.isNull(windowIso({ date: "Thursday", start: "17:00", end: "21:00" }, newYork))
  })

  it("builds the same hours on consecutive days across a clock change", () => {
    const windows = dailyWindows({ year: 2026, month: 3, day: 7 }, 3, 8 * 60, 23 * 60, newYork)
    assert.deepStrictEqual(
      windows.map((w) => [DateTime.formatIso(w.startsAt), DateTime.formatIso(w.endsAt)]),
      [
        ["2026-03-07T13:00:00.000Z", "2026-03-08T04:00:00.000Z"],
        ["2026-03-08T12:00:00.000Z", "2026-03-09T03:00:00.000Z"],
        ["2026-03-09T12:00:00.000Z", "2026-03-10T03:00:00.000Z"]
      ]
    )
  })

  it("reads an instant back as the member's wall clock", () => {
    const instant = DateTime.makeUnsafe("2026-12-12T08:30:00Z")
    assert.deepStrictEqual(toLocal(instant, newYork), { date: { year: 2026, month: 12, day: 12 }, minuteOfDay: 210 })
    assert.deepStrictEqual(toLocal(instant, losAngeles), { date: { year: 2026, month: 12, day: 12 }, minuteOfDay: 30 })
    assert.deepStrictEqual(toLocal(DateTime.makeUnsafe("2026-12-12T03:30:00Z"), newYork), {
      date: { year: 2026, month: 12, day: 11 },
      minuteOfDay: 22 * 60 + 30
    })
  })
})

describe("LocalTime formatting", () => {
  it("writes clock times the way people do", () => {
    assert.strictEqual(formatClock(17 * 60), "5 PM")
    assert.strictEqual(formatClock(17 * 60 + 30), "5:30 PM")
    assert.strictEqual(formatClock(0), "12 AM")
    assert.strictEqual(formatClock(12 * 60), "12 PM")
    assert.strictEqual(formatClock(1440), "12 AM")
    assert.strictEqual(formatClockRange(17 * 60, 21 * 60), "5–9 PM")
    assert.strictEqual(formatClockRange(10 * 60, 13 * 60), "10 AM–1 PM")
    assert.strictEqual(formatClockRange(8 * 60, 23 * 60), "8 AM–11 PM")
    assert.strictEqual(formatClockRange(21 * 60, 60), "9 PM–1 AM")
    assert.strictEqual(formatClockRange(18 * 60 + 30, 20 * 60 + 30), "6:30–8:30 PM")
    assert.strictEqual(formatClockRange(22 * 60, 21 * 60), "10 PM–9 PM")
  })

  it("writes days and date-times in the member's zone", () => {
    assert.strictEqual(formatDay({ year: 2026, month: 12, day: 17 }), "Thu Dec 17")
    const instant = DateTime.makeUnsafe("2026-12-17T23:30:00Z")
    assert.strictEqual(formatLocalDateTime(instant, newYork), "Thu Dec 17, 6:30 PM")
    assert.strictEqual(formatLocalDateTime(instant, london), "Thu Dec 17, 11:30 PM")
    assert.strictEqual(formatLocalForPrompt(instant, newYork), "Thursday 2026-12-17 18:30")
    assert.strictEqual(formatLocalForPrompt(DateTime.makeUnsafe("2026-12-12T08:30:00Z"), newYork), "Saturday 2026-12-12 03:30")
  })
})
