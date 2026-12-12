/**
 * Intent parser eval: runs a fixed set of member sentences through the real
 * `IntentParserLive` (and so through Claude) against fixed clocks, and prints a
 * pass/fail table.
 *
 *   pnpm --filter @open-seats/server exec tsx --env-file=../../.env scripts/intent-eval.ts
 *
 * Options: `--only=3,7` runs just those rows, `--concurrency=4` (default 4).
 * Exits with status 1 when any row fails.
 */
import { NodeRuntime } from "@effect/platform-node"
import { Clock, DateTime, Effect, Layer, Option, Ref, Schema } from "effect"
import { type Category, type WatchRule } from "@open-seats/domain"
import { AppConfig } from "../src/AppConfig.ts"
import { Claude } from "../src/Claude.ts"
import { IntentParser } from "../src/agent/IntentParser.ts"
import { IntentParserLive } from "../src/agent/IntentParserLive.ts"
import { formatLocalForPrompt, type LocalWindow, toLocal, windowToUtc } from "../src/agent/LocalTime.ts"

// ---- the fixed clocks --------------------------------------------------------

interface FixedNow {
  readonly label: string
  readonly now: DateTime.Utc
  readonly timeZone: string
}

/** Saturday 2026-12-12 03:30 in New York. */
const SAT: FixedNow = { label: "Sat", now: DateTime.makeUnsafe("2026-12-12T08:30:00Z"), timeZone: "America/New_York" }
/** Thursday 2026-12-17 18:30 in New York: the same-day edge. */
const THU: FixedNow = { label: "Thu", now: DateTime.makeUnsafe("2026-12-17T23:30:00Z"), timeZone: "America/New_York" }
/** The Saturday instant seen from Los Angeles, where it is 00:30. */
const LAX: FixedNow = { label: "LA", now: SAT.now, timeZone: "America/Los_Angeles" }

// ---- the cases ---------------------------------------------------------------

interface Expectation {
  /** Local windows, in order. */
  readonly windows: ReadonlyArray<LocalWindow>
  /** Categories that must be present. */
  readonly categories: ReadonlyArray<Category>
  /** Extra categories that are acceptable. Anything else fails the row. */
  readonly alsoOk?: ReadonlyArray<Category>
  readonly autoHold: boolean
  readonly partySize?: number
  readonly maxPoints?: number | null
  readonly neighborhoods?: ReadonlyArray<string>
  /** Each must appear in some keyword. */
  readonly keywords?: ReadonlyArray<string>
}

interface Case {
  readonly at: FixedNow
  readonly text: string
  readonly home?: string
  readonly expect: Expectation | { readonly error: "IntentError"; readonly messageIncludes?: string }
}

const day = (date: string, start: string, end: string): LocalWindow => ({ date, start, end })
const days = (dates: ReadonlyArray<string>, start: string, end: string): ReadonlyArray<LocalWindow> =>
  dates.map((date) => day(date, start, end))

const FLAGSHIP =
  "I am free Thursday night this week and want to do something artsy. If a pottery or tufting event on Open Seats is available, book it for me as long as it's between 5-9"

const cases: ReadonlyArray<Case> = [
  // ---- Saturday 2026-12-12 03:30 America/New_York
  {
    at: SAT,
    text: FLAGSHIP,
    expect: {
      windows: [day("2026-12-17", "17:00", "21:00")],
      categories: ["pottery", "tufting"],
      alsoOk: ["art", "craft"],
      autoHold: true
    }
  },
  {
    at: SAT,
    text: "tonight, anything fun, let me know what comes up",
    expect: { windows: [day("2026-12-12", "17:00", "23:00")], categories: [], autoHold: false }
  },
  {
    at: SAT,
    text: "tomorrow evening, a comedy show for two. grab it if you see one",
    expect: { windows: [day("2026-12-13", "17:00", "23:00")], categories: ["comedy"], autoHold: true, partySize: 2 }
  },
  {
    at: SAT,
    text: "I want to do something active this weekend",
    expect: {
      windows: days(["2026-12-12", "2026-12-13"], "08:00", "23:00"),
      categories: ["fitness", "dance"],
      autoHold: false
    }
  },
  {
    at: SAT,
    text: "Friday or Saturday night, live music or stand-up. Show me what's out there",
    expect: {
      windows: days(["2026-12-18", "2026-12-19"], "17:00", "23:00"),
      categories: ["music", "comedy"],
      autoHold: false
    }
  },
  {
    at: SAT,
    text: "Sunday morning yoga near me, under 1500 points",
    home: "Williamsburg",
    expect: {
      windows: [day("2026-12-13", "08:00", "12:00")],
      categories: ["fitness"],
      alsoOk: ["wellness"],
      autoHold: false,
      maxPoints: 1500,
      neighborhoods: ["Williamsburg"],
      keywords: ["yoga"]
    }
  },
  {
    at: SAT,
    text: "I'd love to try a pottery class sometime, let me know if a seat opens up",
    expect: {
      windows: days(
        ["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"],
        "08:00",
        "23:00"
      ),
      categories: ["pottery"],
      autoHold: false
    }
  },
  {
    at: SAT,
    text:
      "next Wednesday 6:30 to 8:30pm, a cooking class in Williamsburg. Reserve a spot for me and a friend, no more than $40",
    home: "Astoria",
    expect: {
      windows: [day("2026-12-16", "18:30", "20:30")],
      categories: ["cooking"],
      autoHold: true,
      partySize: 2,
      maxPoints: 4000,
      neighborhoods: ["Williamsburg"]
    }
  },
  {
    at: SAT,
    text: "Monday afternoon tufting workshop, sign me up",
    expect: { windows: [day("2026-12-14", "12:00", "17:00")], categories: ["tufting"], autoHold: true }
  },
  {
    at: SAT,
    text: "I'm free Dec 20 from 10 to 1. Anything crafty or a painting class, tell me if something opens up",
    expect: {
      windows: [day("2026-12-20", "10:00", "13:00")],
      categories: ["craft", "art"],
      alsoOk: ["pottery", "tufting"],
      autoHold: false
    }
  },
  {
    at: SAT,
    text: "late one tonight: 9pm to 1am, comedy or live music, book two tickets",
    expect: {
      windows: [day("2026-12-12", "21:00", "01:00")],
      categories: ["comedy", "music"],
      autoHold: true,
      partySize: 2
    }
  },
  {
    at: SAT,
    text: "weeknights after 7 next week, salsa or any dance class, hold one for me",
    expect: {
      windows: days(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"], "19:00", "23:00"),
      categories: ["dance"],
      autoHold: true,
      keywords: ["salsa"]
    }
  },
  {
    at: SAT,
    text: "something artsy this afternoon",
    expect: {
      windows: [day("2026-12-12", "12:00", "17:00")],
      categories: ["art", "pottery", "tufting", "craft"],
      autoHold: false
    }
  },
  {
    at: SAT,
    text: "Tuesday 7:15am-8am spin class before work, grab it",
    expect: {
      windows: [day("2026-12-15", "07:15", "08:00")],
      categories: ["fitness"],
      autoHold: true,
      keywords: ["spin"]
    }
  },
  {
    at: SAT,
    text: "any evening this week, a sound bath or something relaxing in SoHo",
    expect: {
      windows: days(["2026-12-12", "2026-12-13"], "17:00", "23:00"),
      categories: ["wellness"],
      autoHold: false,
      neighborhoods: ["SoHo"],
      keywords: ["sound bath"]
    }
  },
  { at: SAT, text: "what's my points balance?", expect: { error: "IntentError" } },
  { at: SAT, text: "write me a poem about pottery", expect: { error: "IntentError" } },
  {
    at: SAT,
    text: "pottery class yesterday evening, book it",
    expect: { error: "IntentError", messageIncludes: "already passed" }
  },
  // ---- Thursday 2026-12-17 18:30 America/New_York (the same-day edge)
  {
    at: THU,
    text: FLAGSHIP,
    expect: {
      windows: [day("2026-12-17", "17:00", "21:00")],
      categories: ["pottery", "tufting"],
      alsoOk: ["art", "craft"],
      autoHold: true
    }
  },
  {
    at: THU,
    text: "Thursday night this week, pottery, book it",
    expect: { windows: [day("2026-12-17", "17:00", "23:00")], categories: ["pottery"], autoHold: true }
  },
  {
    at: THU,
    text: "Thursday morning yoga class, let me know",
    expect: {
      windows: [day("2026-12-24", "08:00", "12:00")],
      categories: ["fitness"],
      alsoOk: ["wellness"],
      autoHold: false,
      keywords: ["yoga"]
    }
  },
  {
    at: THU,
    text: "a yoga class this morning, book it",
    expect: { error: "IntentError", messageIncludes: "already passed" }
  },
  {
    at: THU,
    text: "tonight between 5-9, comedy, grab me a seat",
    expect: { windows: [day("2026-12-17", "17:00", "21:00")], categories: ["comedy"], autoHold: true }
  },
  {
    at: THU,
    text: "this weekend, something artsy for two",
    expect: {
      windows: days(["2026-12-19", "2026-12-20"], "08:00", "23:00"),
      categories: ["art", "pottery", "tufting", "craft"],
      autoHold: false,
      partySize: 2
    }
  },
  {
    at: THU,
    text: "tomorrow evening or Saturday afternoon, a cooking class. Tell me what you find",
    expect: {
      windows: [day("2026-12-18", "17:00", "23:00"), day("2026-12-19", "12:00", "17:00")],
      categories: ["cooking"],
      autoHold: false
    }
  },
  // ---- the Saturday instant in Los Angeles (Saturday 00:30 there)
  {
    at: LAX,
    text: "tonight 7 to 10, improv or stand-up, book it",
    expect: {
      windows: [day("2026-12-12", "19:00", "22:00")],
      categories: ["comedy"],
      autoHold: true
    }
  }
]

// ---- running a case ----------------------------------------------------------

interface Usage {
  readonly input: number
  readonly output: number
}

const UsageShape = Schema.Struct({
  usage: Schema.Struct({ input_tokens: Schema.Number, output_tokens: Schema.Number })
})
const usageOf = Schema.decodeUnknownOption(UsageShape)

/** The real Claude service, also recording the token usage of each response. */
const recordingClaude = (usage: Ref.Ref<ReadonlyArray<Usage>>) =>
  Layer.effect(
    Claude,
    Effect.gen(function*() {
      const claude = yield* Claude
      return Claude.of({
        model: claude.model,
        configured: claude.configured,
        use: (f) =>
          claude.use(f).pipe(
            Effect.tap((response) =>
              Option.match(usageOf(response), {
                onNone: () => Effect.void,
                onSome: (seen) =>
                  Ref.update(
                    usage,
                    (all) => [...all, { input: seen.usage.input_tokens, output: seen.usage.output_tokens }]
                  )
              })
            )
          )
      })
    })
  )

interface Row {
  readonly index: number
  readonly testCase: Case
  readonly pass: boolean
  readonly checks: {
    readonly windows: boolean
    readonly categories: boolean
    readonly autoHold: boolean
    readonly rest: boolean
  } | null
  readonly got: string
  readonly problems: ReadonlyArray<string>
  readonly usage: Usage
  readonly millis: number
}

const zoneOf = (at: FixedNow): DateTime.TimeZone => DateTime.zoneMakeNamedUnsafe(at.timeZone)

const pad2 = (n: number): string => String(n).padStart(2, "0")
const clock = (minuteOfDay: number): string => `${pad2(Math.floor(minuteOfDay / 60))}:${pad2(minuteOfDay % 60)}`

const showWindows = (rule: WatchRule, zone: DateTime.TimeZone): string =>
  rule.windows.map((window) => {
    const start = toLocal(window.startsAt, zone)
    const end = toLocal(window.endsAt, zone)
    return `${pad2(start.date.month)}-${pad2(start.date.day)} ${clock(start.minuteOfDay)}-${clock(end.minuteOfDay)}`
  }).join(", ")

const sameSet = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((item) => b.includes(item))

const check = (testCase: Case, expect: Expectation, rule: WatchRule): Omit<Row, "index" | "usage" | "millis"> => {
  const zone = zoneOf(testCase.at)
  const problems: Array<string> = []

  const wanted = expect.windows.map((window) =>
    Option.match(windowToUtc(window, zone), {
      onNone: () => "invalid expected window",
      onSome: (w) => `${DateTime.formatIso(w.startsAt)}/${DateTime.formatIso(w.endsAt)}`
    })
  )
  const got = rule.windows.map((w) => `${DateTime.formatIso(w.startsAt)}/${DateTime.formatIso(w.endsAt)}`)
  const windows = wanted.length === got.length && wanted.every((window, index) => window === got[index])
  if (!windows) {
    const expected = expect.windows.map((w) => `${w.date.slice(5)} ${w.start}-${w.end}`).join(", ")
    problems.push(`windows: expected [${expected}], got [${showWindows(rule, zone)}]`)
  }

  const allowed = [...expect.categories, ...(expect.alsoOk ?? [])]
  const categories = expect.categories.every((category) => rule.categories.includes(category)) &&
    rule.categories.every((category) => allowed.includes(category))
  if (!categories) {
    problems.push(`categories: expected [${expect.categories.join(", ")}], got [${rule.categories.join(", ")}]`)
  }

  const autoHold = rule.autoHold === expect.autoHold
  if (!autoHold) problems.push(`autoHold: expected ${expect.autoHold}, got ${rule.autoHold}`)

  const restProblems: Array<string> = []
  const partySize = expect.partySize ?? 1
  if (rule.partySize !== partySize) restProblems.push(`partySize: expected ${partySize}, got ${rule.partySize}`)
  const maxPoints = expect.maxPoints ?? null
  if (rule.maxPoints !== maxPoints) restProblems.push(`maxPoints: expected ${maxPoints}, got ${rule.maxPoints}`)
  const neighborhoods = (expect.neighborhoods ?? []).map((name) => name.toLowerCase())
  if (!sameSet(neighborhoods, rule.neighborhoods.map((name) => name.toLowerCase()))) {
    restProblems.push(`neighborhoods: expected [${neighborhoods.join(", ")}], got [${rule.neighborhoods.join(", ")}]`)
  }
  for (const keyword of expect.keywords ?? []) {
    if (!rule.keywords.some((found) => found.includes(keyword))) {
      restProblems.push(`keywords: expected one containing "${keyword}", got [${rule.keywords.join(", ")}]`)
    }
  }
  problems.push(...restProblems)

  return {
    testCase,
    pass: problems.length === 0,
    checks: { windows, categories, autoHold, rest: restProblems.length === 0 },
    got: rule.summary,
    problems
  }
}

const runCase = Effect.fn("intentEval.runCase")(function*(testCase: Case, index: number) {
  const usage = yield* Ref.make<ReadonlyArray<Usage>>([])
  const started = yield* Clock.currentTimeMillis
  const result = yield* Effect.gen(function*() {
    const parser = yield* IntentParser
    return yield* Effect.result(parser.parseWatch({
      text: testCase.text,
      now: testCase.at.now,
      timeZone: testCase.at.timeZone,
      homeNeighborhood: testCase.home ?? null
    }))
  }).pipe(Effect.provide(IntentParserLive.pipe(Layer.provide(recordingClaude(usage)))))
  const millis = (yield* Clock.currentTimeMillis) - started
  const calls = yield* Ref.get(usage)
  const total: Usage = {
    input: calls.reduce((sum, call) => sum + call.input, 0),
    output: calls.reduce((sum, call) => sum + call.output, 0)
  }
  const expect = testCase.expect

  if ("error" in expect) {
    if (result._tag === "Success") {
      return {
        index,
        testCase,
        pass: false,
        checks: null,
        got: result.success.summary,
        problems: [`expected ${expect.error}, got a rule: ${result.success.summary}`],
        usage: total,
        millis
      } satisfies Row
    }
    const error = result.failure
    const includes = expect.messageIncludes === undefined || error.message.includes(expect.messageIncludes)
    const pass = error._tag === expect.error && includes
    return {
      index,
      testCase,
      pass,
      checks: null,
      got: `${error._tag}: ${error.message}`,
      problems: pass ? [] : [`expected ${expect.error}${includes ? "" : ` mentioning "${expect.messageIncludes}"`}`],
      usage: total,
      millis
    } satisfies Row
  }

  if (result._tag === "Failure") {
    return {
      index,
      testCase,
      pass: false,
      checks: null,
      got: `${result.failure._tag}: ${result.failure.message}`,
      problems: ["expected a rule"],
      usage: total,
      millis
    } satisfies Row
  }
  return { index, usage: total, millis, ...check(testCase, expect, result.success) } satisfies Row
})

// ---- the table ---------------------------------------------------------------

const mark = (ok: boolean | undefined): string => ok === undefined ? "-" : ok ? "ok" : "FAIL"
const clip = (value: string, width: number): string =>
  value.length <= width ? value.padEnd(width) : `${value.slice(0, width - 1)}…`

const printTable = (rows: ReadonlyArray<Row>): string => {
  const header = [
    " #",
    "now",
    clip("sentence", 58),
    "window",
    "categ.",
    "hold",
    "rest",
    "result",
    "in/out tok",
    "   ms",
    "parsed as"
  ].join(" | ")
  const lines = rows.map((row) =>
    [
      String(row.index + 1).padStart(2),
      row.testCase.at.label.padEnd(3),
      clip(row.testCase.text, 58),
      mark(row.checks?.windows).padEnd(6),
      mark(row.checks?.categories).padEnd(6),
      mark(row.checks?.autoHold).padEnd(4),
      mark(row.checks?.rest).padEnd(4),
      (row.pass ? "PASS" : "FAIL").padEnd(6),
      `${row.usage.input}/${row.usage.output}`.padEnd(10),
      String(row.millis).padStart(5),
      row.got
    ].join(" | ")
  )
  return [header, "-".repeat(header.length), ...lines].join("\n")
}

const numberArg = (name: string): Option.Option<ReadonlyArray<number>> => {
  const arg = process.argv.find((value) => value.startsWith(`--${name}=`))
  if (arg === undefined) return Option.none()
  const numbers = arg.slice(name.length + 3).split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0)
  return numbers.length > 0 ? Option.some(numbers) : Option.none()
}

const program = Effect.gen(function*() {
  const claude = yield* Claude
  const only = numberArg("only")
  const concurrency = Option.getOrElse(Option.map(numberArg("concurrency"), (n) => n[0] ?? 4), () => 4)
  const selected = cases
    .map((testCase, index) => ({ testCase, index }))
    .filter(({ index }) => Option.match(only, { onNone: () => true, onSome: (n) => n.includes(index + 1) }))

  yield* Effect.sync(() => {
    console.log(`Intent parser eval: ${selected.length} sentences, model ${claude.model}`)
    for (const at of [SAT, THU, LAX]) {
      console.log(`  ${at.label.padEnd(3)} = ${formatLocalForPrompt(at.now, zoneOf(at))} ${at.timeZone}`)
    }
    console.log("")
  })

  const rows = yield* Effect.forEach(selected, ({ index, testCase }) => runCase(testCase, index), { concurrency })
  const failed = rows.filter((row) => !row.pass)
  const tokensIn = rows.reduce((sum, row) => sum + row.usage.input, 0)
  const tokensOut = rows.reduce((sum, row) => sum + row.usage.output, 0)
  const called = rows.filter((row) => row.usage.input > 0).length

  yield* Effect.sync(() => {
    console.log(printTable(rows))
    console.log("")
    for (const row of failed) {
      console.log(`FAIL ${row.index + 1}: ${row.testCase.text}`)
      for (const problem of row.problems) console.log(`    ${problem}`)
      console.log(`    got: ${row.got}`)
    }
    console.log(`${rows.length - failed.length}/${rows.length} passed`)
    if (called > 0) {
      const millis = rows.reduce((sum, row) => sum + row.millis, 0)
      console.log(
        `tokens per parse (mean of ${called} calls): ${Math.round(tokensIn / called)} in, ${
          Math.round(tokensOut / called)
        } out; mean latency ${Math.round(millis / rows.length)} ms`
      )
    }
  })

  if (failed.length > 0) {
    yield* Effect.sync(() => {
      process.exitCode = 1
    })
  }
})

program.pipe(
  Effect.provide(Claude.layer.pipe(Layer.provide(AppConfig.layer))),
  NodeRuntime.runMain
)
