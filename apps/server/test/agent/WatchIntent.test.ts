import { assert, describe, it } from "@effect/vitest"
import { DateTime, Effect, Schema } from "effect"
import { Category, WatchRule } from "@open-seats/domain"
import {
  decodeModelIntent,
  defaultWindows,
  describeWindows,
  intentUserMessage,
  type ModelIntent,
  modelIntentJsonSchema,
  toWatchRule
} from "../../src/agent/WatchIntent.ts"

const newYork = DateTime.zoneMakeNamedUnsafe("America/New_York")
/** Saturday 2026-12-12 03:30 in New York. */
const saturdayEarly = DateTime.makeUnsafe("2026-12-12T08:30:00Z")
/** Thursday 2026-12-17 18:30 in New York. */
const thursdayEvening = DateTime.makeUnsafe("2026-12-17T23:30:00Z")

const intent = (overrides: Partial<ModelIntent>): ModelIntent => ({
  isRequest: true,
  what: "Pottery or tufting",
  windows: [],
  categories: [],
  keywords: [],
  neighborhoods: [],
  nearHome: false,
  maxPoints: null,
  maxDollars: null,
  partySize: 1,
  autoHold: false,
  ...overrides
})

const context = (now: DateTime.Utc, homeNeighborhood: string | null = null) => ({ now, zone: newYork, homeNeighborhood })

const isoWindows = (rule: WatchRule): ReadonlyArray<readonly [string, string]> =>
  rule.windows.map((w) => [DateTime.formatIso(w.startsAt), DateTime.formatIso(w.endsAt)] as const)

describe("WatchIntent.toWatchRule", () => {
  it.effect("builds the flagship rule", () =>
    Effect.gen(function*() {
      const rule = yield* toWatchRule(
        intent({
          windows: [{ date: "2026-12-17", start: "17:00", end: "21:00" }],
          categories: ["pottery", "tufting", "art"],
          autoHold: true
        }),
        context(saturdayEarly)
      )
      assert.deepStrictEqual(rule, {
        summary: "Pottery or tufting · Thu Dec 17, 5–9 PM",
        windows: [{
          startsAt: DateTime.makeUnsafe("2026-12-17T22:00:00Z"),
          endsAt: DateTime.makeUnsafe("2026-12-18T02:00:00Z")
        }],
        categories: ["pottery", "tufting", "art"],
        keywords: [],
        neighborhoods: [],
        maxPoints: null,
        partySize: 1,
        autoHold: true
      })
      // The rule is what the domain schema stores.
      const encoded = yield* Schema.encodeEffect(WatchRule)(rule)
      assert.deepStrictEqual(encoded.windows, [{
        startsAt: "2026-12-17T22:00:00.000Z",
        endsAt: "2026-12-18T02:00:00.000Z"
      }])
    }))

  it.effect("keeps a window that has started but not ended (same-day edge)", () =>
    Effect.gen(function*() {
      const rule = yield* toWatchRule(
        intent({ windows: [{ date: "2026-12-17", start: "17:00", end: "21:00" }] }),
        context(thursdayEvening)
      )
      assert.deepStrictEqual(isoWindows(rule), [["2026-12-17T22:00:00.000Z", "2026-12-18T02:00:00.000Z"]])
    }))

  it.effect("drops windows that are over and keeps the rest, in order", () =>
    Effect.gen(function*() {
      const rule = yield* toWatchRule(
        intent({
          windows: [
            { date: "2026-12-19", start: "17:00", end: "23:00" },
            { date: "2026-12-17", start: "08:00", end: "12:00" },
            { date: "2026-12-18", start: "17:00", end: "23:00" },
            { date: "2026-12-18", start: "17:00", end: "23:00" }
          ]
        }),
        context(thursdayEvening)
      )
      assert.deepStrictEqual(isoWindows(rule), [
        ["2026-12-18T22:00:00.000Z", "2026-12-19T04:00:00.000Z"],
        ["2026-12-19T22:00:00.000Z", "2026-12-20T04:00:00.000Z"]
      ])
      assert.strictEqual(rule.summary, "Pottery or tufting · Fri Dec 18 or Sat Dec 19, 5–11 PM")
    }))

  it.effect("fails with IntentError when every stated window is over", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(toWatchRule(
        intent({ windows: [{ date: "2026-12-17", start: "08:00", end: "12:00" }] }),
        context(thursdayEvening)
      ))
      assert.strictEqual(error._tag, "IntentError")
      assert.include(error.message, "already passed")
      assert.include(error.message, "Thu Dec 17, 8 AM–12 PM")
      // A window ending exactly now is over too.
      const atEnd = yield* Effect.flip(toWatchRule(
        intent({ windows: [{ date: "2026-12-17", start: "17:00", end: "18:30" }] }),
        context(thursdayEvening)
      ))
      assert.strictEqual(atEnd._tag, "IntentError")
    }))

  it.effect("watches the next 7 days, 8 AM to 11 PM, when no time is given", () =>
    Effect.gen(function*() {
      const rule = yield* toWatchRule(intent({ what: "pottery class", categories: ["pottery"] }), context(saturdayEarly))
      assert.strictEqual(rule.windows.length, 7)
      assert.deepStrictEqual(isoWindows(rule)[0], ["2026-12-12T13:00:00.000Z", "2026-12-13T04:00:00.000Z"])
      assert.deepStrictEqual(isoWindows(rule)[6], ["2026-12-18T13:00:00.000Z", "2026-12-19T04:00:00.000Z"])
      assert.strictEqual(rule.summary, "Pottery class · any time in the next 7 days")
    }))

  it("starts the default week tomorrow when today is already over", () => {
    // 23:30 on Thursday in New York.
    const late = DateTime.makeUnsafe("2026-12-18T04:30:00Z")
    const windows = defaultWindows(late, newYork)
    assert.strictEqual(windows.length, 7)
    assert.strictEqual(DateTime.formatIso(windows[0]?.startsAt ?? late), "2026-12-18T13:00:00.000Z")
    assert.strictEqual(DateTime.formatIso(windows[6]?.endsAt ?? late), "2026-12-25T04:00:00.000Z")
  })

  it.effect("fails with IntentError when the text is not a request", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(toWatchRule(intent({ isRequest: false, what: "" }), context(saturdayEarly)))
      assert.strictEqual(error._tag, "IntentError")
      assert.include(error.message, "when you are free")
    }))

  it.effect("fails with LlmError when the model returns an unreadable window", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(toWatchRule(
        intent({ windows: [{ date: "2026-02-30", start: "17:00", end: "21:00" }] }),
        context(saturdayEarly)
      ))
      assert.strictEqual(error._tag, "LlmError")
    }))

  it.effect("adds the home neighbourhood only for 'near me' and only when it is known", () =>
    Effect.gen(function*() {
      const window = { date: "2026-12-13", start: "08:00", end: "12:00" }
      const near = yield* toWatchRule(
        intent({ windows: [window], nearHome: true, neighborhoods: ["SoHo", "soho ", ""] }),
        context(saturdayEarly, "Williamsburg")
      )
      assert.deepStrictEqual(near.neighborhoods, ["SoHo", "Williamsburg"])
      const unknownHome = yield* toWatchRule(intent({ windows: [window], nearHome: true }), context(saturdayEarly, null))
      assert.deepStrictEqual(unknownHome.neighborhoods, [])
      const notAsked = yield* toWatchRule(intent({ windows: [window] }), context(saturdayEarly, "Williamsburg"))
      assert.deepStrictEqual(notAsked.neighborhoods, [])
    }))

  it.effect("converts a dollar budget at 100 points per dollar and prefers a points budget", () =>
    Effect.gen(function*() {
      const window = { date: "2026-12-13", start: "08:00", end: "12:00" }
      const dollars = yield* toWatchRule(intent({ windows: [window], maxDollars: 40 }), context(saturdayEarly))
      assert.strictEqual(dollars.maxPoints, 4000)
      const cents = yield* toWatchRule(intent({ windows: [window], maxDollars: 12.5 }), context(saturdayEarly))
      assert.strictEqual(cents.maxPoints, 1250)
      const points = yield* toWatchRule(
        intent({ windows: [window], maxPoints: 1500, maxDollars: 40 }),
        context(saturdayEarly)
      )
      assert.strictEqual(points.maxPoints, 1500)
      const none = yield* toWatchRule(intent({ windows: [window], maxPoints: 0 }), context(saturdayEarly))
      assert.strictEqual(none.maxPoints, null)
    }))

  it.effect("normalizes keywords, categories and party size", () =>
    Effect.gen(function*() {
      const rule = yield* toWatchRule(
        intent({
          what: "salsa class",
          windows: [{ date: "2026-12-18", start: "19:00", end: "23:00" }],
          categories: ["dance", "dance", "fitness"],
          keywords: [" Salsa ", "salsa", "dance", "Wheel  Throwing", ""],
          partySize: 2.4,
          maxPoints: 12000
        }),
        context(saturdayEarly, "Williamsburg")
      )
      assert.deepStrictEqual(rule.categories, ["dance", "fitness"])
      assert.deepStrictEqual(rule.keywords, ["salsa", "wheel throwing"])
      assert.strictEqual(rule.partySize, 2)
      assert.strictEqual(rule.summary, "Salsa class · Fri Dec 18, 7–11 PM · for 2 · up to 12,000 pts")
      const solo = yield* toWatchRule(
        intent({ windows: [{ date: "2026-12-18", start: "19:00", end: "23:00" }], partySize: 0 }),
        context(saturdayEarly)
      )
      assert.strictEqual(solo.partySize, 1)
    }))
})

describe("WatchIntent.describeWindows", () => {
  const windowsOf = (rule: WatchRule) => rule.windows
  const describe_ = (windows: ReadonlyArray<{ date: string; start: string; end: string }>) =>
    toWatchRule(intent({ windows }), context(saturdayEarly)).pipe(
      Effect.map((rule) => describeWindows(windowsOf(rule), newYork))
    )

  it.effect("writes one line for the common shapes", () =>
    Effect.gen(function*() {
      assert.strictEqual(
        yield* describe_([
          { date: "2026-12-12", start: "08:00", end: "23:00" },
          { date: "2026-12-13", start: "08:00", end: "23:00" }
        ]),
        "Sat Dec 12 or Sun Dec 13, 8 AM–11 PM"
      )
      assert.strictEqual(
        yield* describe_([14, 15, 16, 17, 18].map((day) => ({ date: `2026-12-${day}`, start: "19:00", end: "23:00" }))),
        "Mon Dec 14 – Fri Dec 18, 7–11 PM"
      )
      assert.strictEqual(
        yield* describe_([
          { date: "2026-12-14", start: "17:00", end: "23:00" },
          { date: "2026-12-16", start: "17:00", end: "23:00" },
          { date: "2026-12-18", start: "17:00", end: "23:00" }
        ]),
        "Mon Dec 14, Wed Dec 16 or Fri Dec 18, 5–11 PM"
      )
      assert.strictEqual(
        yield* describe_([
          { date: "2026-12-18", start: "17:00", end: "21:00" },
          { date: "2026-12-19", start: "12:00", end: "17:00" },
          { date: "2026-12-20", start: "10:00", end: "13:00" }
        ]),
        "Fri Dec 18, 5–9 PM; Sat Dec 19, 12–5 PM; +1 more"
      )
      assert.strictEqual(
        yield* describe_([{ date: "2026-12-12", start: "21:00", end: "01:00" }]),
        "Sat Dec 12, 9 PM–1 AM"
      )
    }))
})

describe("WatchIntent model contract", () => {
  it("offers Claude exactly the domain categories", () => {
    const schema = Schema.Struct({
      properties: Schema.Struct({
        categories: Schema.Struct({ items: Schema.Struct({ enum: Schema.Array(Schema.String) }) })
      }),
      required: Schema.Array(Schema.String)
    })
    const parsed = Schema.decodeUnknownSync(schema)(modelIntentJsonSchema)
    assert.deepStrictEqual(parsed.properties.categories.items.enum, [...Category.literals])
    // Structured outputs need every property listed as required.
    assert.deepStrictEqual(
      [...parsed.required].sort(),
      Object.keys(ModelIntentFields).sort()
    )
  })

  it.effect("decodes the JSON text Claude returns", () =>
    Effect.gen(function*() {
      const decoded = yield* decodeModelIntent(JSON.stringify(intent({ categories: ["pottery"] })))
      assert.deepStrictEqual(decoded.categories, ["pottery"])
      const bad = yield* Effect.flip(decodeModelIntent(JSON.stringify({ ...intent({}), categories: ["knitting"] })))
      assert.strictEqual(bad._tag, "SchemaError")
      const notJson = yield* Effect.flip(decodeModelIntent("I cannot help with that"))
      assert.strictEqual(notJson._tag, "SchemaError")
    }))

  it("tells Claude the local time and gives it a calendar", () => {
    const message = intentUserMessage({ text: "free Thursday night", now: saturdayEarly, zone: newYork })
    assert.include(message, "Current local time: Saturday 2026-12-12 03:30 (America/New_York)")
    assert.include(message, "2026-12-12 Saturday (today)")
    assert.include(message, "2026-12-17 Thursday")
    assert.include(message, "2027-01-01 Friday")
    assert.include(message, "<member_request>\nfree Thursday night\n</member_request>")
    // The instant itself never reaches the model.
    assert.notInclude(message, "08:30")
    assert.notInclude(message, "Z")
  })
})

const ModelIntentFields = intent({})
