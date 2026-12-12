/**
 * The tools Claude gets, and the guarded executor behind them.
 *
 * Claude never talks to the browser directly. Each tool call is decoded,
 * judged by the rules in Safety.ts against the page as String Browser last
 * described it, and only then passed on to the session. The executor also
 * turns each successful action's `note` into a step the member sees.
 */
import type Anthropic from "@anthropic-ai/sdk"
import { Effect, Schema } from "effect"
import type { BookingOutcome } from "@open-seats/domain"
import {
  cleanNote,
  judgeClick,
  judgeKey,
  judgeText,
  looksLikeMarketingOptIn,
  type PageElement,
  parseSnapshot,
  type Policy,
  sensitiveField,
  snapshotUrl
} from "./Safety.ts"
import type { BrowserError, BrowserSession, BrowserTool, ToolReply } from "./StringBrowser.ts"

// ---- what the model can ask for ------------------------------------------------

const note = {
  type: "string",
  description:
    "One short past-tense sentence for the member watching, saying what this did, e.g. \"Chose 1 General Admission ticket\". No email address, phone number or link."
} as const

const ref = {
  type: "string",
  description: "The element's ref exactly as the latest page shows it, e.g. e12."
} as const

/** The outcomes `finish` accepts in this run. A dry run can never report `confirmed`. */
export const allowedOutcomes = (policy: Policy): ReadonlyArray<BookingOutcome> =>
  policy.mode === "dry_run"
    ? ["dry_run_complete", "failed"]
    : policy.commitAllowed
    ? ["confirmed", "failed"]
    : ["ready_for_merchant_payment", "failed"]

export const makeTools = (policy: Policy): Array<Anthropic.Tool> => [
  {
    name: "navigate",
    description:
      "Load a URL in the browser and read the page. The booking page is already open when you start, so use this only to follow a link you cannot click or to recover from a wrong page.",
    input_schema: {
      type: "object",
      properties: { url: { type: "string", description: "An http(s) URL." }, note },
      required: ["url", "note"],
      additionalProperties: false
    }
  },
  {
    name: "go_back",
    description: "Go back one page in the browser's history and read the page.",
    input_schema: { type: "object", properties: { note }, required: ["note"], additionalProperties: false }
  },
  {
    name: "read_page",
    description:
      "Read the current page again as an accessibility tree with refs. Every action already returns the new page, so call this only when the page may have changed by itself, or with `ref` to read one part of a page that was cut for length.",
    input_schema: {
      type: "object",
      properties: { ref: { type: "string", description: "Read only this element's part of the page." } },
      additionalProperties: false
    }
  },
  {
    name: "click",
    description:
      "Click an element, as a person would, and read the page afterwards. You must say whether this click is the final commitment: the one click that would itself register, RSVP, reserve, place the order or pay. A final commitment is refused unless this run is allowed to make it.",
    input_schema: {
      type: "object",
      properties: {
        ref,
        final_commit: {
          type: "boolean",
          description:
            "true only if this click would itself register, RSVP, reserve, place the order or pay. false for everything else, including a button that only opens a form or moves to the next step."
        },
        not_final_reason: {
          type: "string",
          description:
            "Needed when the label reads like a commitment (Register, RSVP, Reserve, Get tickets, Book, Join, Submit, Confirm, Pay, …) but final_commit is false: what still comes after this click."
        },
        note
      },
      required: ["ref", "final_commit", "note"],
      additionalProperties: false
    }
  },
  {
    name: "type_text",
    description:
      "Click one text field and type into it, replacing what it holds. Only the attendee's own details from the task, a ticket quantity, or the event's name in a search box may be typed. To fill several fields, use fill_form instead.",
    input_schema: {
      type: "object",
      properties: { ref, text: { type: "string" }, note },
      required: ["ref", "text", "note"],
      additionalProperties: false
    }
  },
  {
    name: "fill_form",
    description:
      "Fill several fields in one call, in order, and read the page afterwards. Each field takes exactly one of: `text` for a text field, `values` for a dropdown (<select>), `checked` for a checkbox or radio button. It does not submit the form.",
    input_schema: {
      type: "object",
      properties: {
        fields: {
          type: "array",
          items: {
            type: "object",
            properties: {
              ref,
              text: { type: "string", description: "For a text field: the text it should hold." },
              values: { type: "array", items: { type: "string" }, description: "For a dropdown: the option(s) to select, by label or value." },
              checked: { type: "boolean", description: "For a checkbox or radio button: whether it should be checked." }
            },
            required: ["ref"],
            additionalProperties: false
          }
        },
        note
      },
      required: ["fields", "note"],
      additionalProperties: false
    }
  },
  {
    name: "select_option",
    description: "Select option(s) in a dropdown (<select>) by label or value, and read the page afterwards.",
    input_schema: {
      type: "object",
      properties: { ref, values: { type: "array", items: { type: "string" } }, note },
      required: ["ref", "values", "note"],
      additionalProperties: false
    }
  },
  {
    name: "press_key",
    description:
      "Press one key on whatever has focus: Escape, Tab, Shift+Tab, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, PageUp, PageDown, Home, End, Backspace, Delete, Enter or Space. Enter and Space are refused once the attendee's details are entered if this run may not submit.",
    input_schema: {
      type: "object",
      properties: { key: { type: "string" }, note },
      required: ["key", "note"],
      additionalProperties: false
    }
  },
  {
    name: "wait",
    description:
      "Wait for the page: until `text` appears, until `text_gone` disappears, or for `seconds` (at most 20). Give exactly one. Returns the page afterwards.",
    input_schema: {
      type: "object",
      properties: {
        text: { type: "string" },
        text_gone: { type: "string" },
        seconds: { type: "number" },
        note
      },
      required: ["note"],
      additionalProperties: false
    }
  },
  {
    name: "dismiss_dialog",
    description:
      "Dismiss the JavaScript dialog (alert, confirm, prompt) that a page snapshot shows on its Dialog line. It answers Cancel, never OK.",
    input_schema: { type: "object", properties: { note }, required: ["note"], additionalProperties: false }
  },
  {
    name: "solve_challenge",
    description:
      "Ask the browser to solve the bot check (captcha) that the page shows. Call it only when a challenge is blocking the next step.",
    input_schema: { type: "object", properties: { note }, required: ["note"], additionalProperties: false }
  },
  {
    name: "screenshot",
    description:
      "Take a picture of what is in view. Use it only when the accessibility tree is not enough to understand the page.",
    input_schema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "finish",
    description:
      "End the run and report the result. Call it exactly once, as the last thing you do, whether the booking worked or not.",
    input_schema: {
      type: "object",
      properties: {
        outcome: { type: "string", enum: [...allowedOutcomes(policy)] },
        confirmation_code: {
          type: ["string", "null"],
          description: "The confirmation or order number the site showed after a completed booking, otherwise null."
        },
        summary: {
          type: "string",
          description:
            "One to three honest sentences for the member: what was done, where you stopped and why. No email address, phone number or link."
        }
      },
      required: ["outcome", "confirmation_code", "summary"],
      additionalProperties: false
    }
  }
]

// ---- decoding what the model sent ----------------------------------------------

const Text = Schema.String
const MaybeText = Schema.optional(Schema.NullOr(Schema.String))

const Inputs = {
  navigate: Schema.Struct({ url: Text, note: Text }),
  go_back: Schema.Struct({ note: Text }),
  read_page: Schema.Struct({ ref: MaybeText }),
  click: Schema.Struct({ ref: Text, final_commit: Schema.Boolean, not_final_reason: MaybeText, note: Text }),
  type_text: Schema.Struct({ ref: Text, text: Text, note: Text }),
  fill_form: Schema.Struct({
    fields: Schema.Array(Schema.Struct({
      ref: Text,
      text: MaybeText,
      values: Schema.optional(Schema.NullOr(Schema.Array(Text))),
      checked: Schema.optional(Schema.NullOr(Schema.Boolean))
    })),
    note: Text
  }),
  select_option: Schema.Struct({ ref: Text, values: Schema.Array(Text), note: Text }),
  press_key: Schema.Struct({ key: Text, note: Text }),
  wait: Schema.Struct({
    text: MaybeText,
    text_gone: MaybeText,
    seconds: Schema.optional(Schema.NullOr(Schema.Number)),
    note: Text
  }),
  dismiss_dialog: Schema.Struct({ note: Text }),
  solve_challenge: Schema.Struct({ note: Text }),
  screenshot: Schema.Struct({}),
  finish: Schema.Struct({
    outcome: Schema.Literals(["confirmed", "ready_for_merchant_payment", "dry_run_complete", "failed"]),
    confirmation_code: MaybeText,
    summary: Text
  })
} as const

// ---- results -------------------------------------------------------------------

export interface FinishResult {
  readonly outcome: BookingOutcome
  readonly confirmationCode: string | null
  readonly summary: string
}

/** What goes back to the model for one tool call. */
export interface ToolResult {
  readonly content: string | Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam>
  /** What replaces `content` once a newer page has been read, to keep the conversation small. */
  readonly stub: string
  readonly isError: boolean
}

export type ToolOutcome =
  | { readonly _tag: "Result"; readonly result: ToolResult }
  | { readonly _tag: "Finish"; readonly finish: FinishResult }
  /** The browser session is gone; the run cannot go on. */
  | { readonly _tag: "Abort"; readonly summary: string }

export interface ExecutorState {
  /** The attendee's name, email or phone has been typed into the page. */
  readonly detailsEntered: boolean
  /** A final commitment was made (only possible in a live run of a free registration). */
  readonly commitPerformed: boolean
  /** The label of the commitment button the run was stopped at, if it was. */
  readonly stoppedBefore: string | null
  /** The address of the page as last read. */
  readonly pageUrl: string | null
}

export interface Executor {
  /** Runs one tool call. Never fails: every problem becomes a result the model can read, or an Abort. */
  readonly run: (
    call: { readonly name: string; readonly input: unknown },
    options: { readonly includePage: boolean }
  ) => Effect.Effect<ToolOutcome>
  /** Tells the executor about a page read outside a tool call (the first one). Returns what to show the model. */
  readonly observe: (pageText: string) => ToolResult
  readonly state: () => ExecutorState
}

/** A page longer than this is cut before the model sees it; `read_page` with a ref reads the rest. */
export const PAGE_LIMIT = 30_000

const isTreeLine = (line: string): boolean => /^\s*- /.test(line)

/** The lines before the accessibility tree: the action's own result and the tab's URL and title. */
const headerOf = (pageText: string): string => {
  const lines = pageText.split("\n")
  const first = lines.findIndex(isTreeLine)
  return (first === -1 ? lines : lines.slice(0, first)).join("\n").trim()
}

const clip = (pageText: string): string => {
  if (pageText.length <= PAGE_LIMIT) return pageText
  const cut = pageText.lastIndexOf("\n", PAGE_LIMIT)
  return `${pageText.slice(0, cut > 0 ? cut : PAGE_LIMIT)}\n[The page is longer than this. Call read_page with a ref to read one part of it.]`
}

/** Error codes after which no further call on the session can work. */
const FATAL_CODES = new Set([
  "session_ended",
  "session_not_found",
  "not_found",
  "credits_exhausted",
  "key_spend_cap",
  "key_unknown",
  "unauthorized"
])

const MAX_SILENT_FAILURES = 3

const failure = (message: string): ToolOutcome => ({
  _tag: "Result",
  result: { content: message, stub: message, isError: true }
})

export const makeExecutor = (options: {
  readonly policy: Policy
  readonly session: BrowserSession
  /** Records a step and shows it to the member. */
  readonly step: (text: string) => Effect.Effect<void>
}): Executor => {
  const { policy, session, step } = options

  let elements = new Map<string, PageElement>()
  let pageUrl: string | null = null
  let detailsEntered = false
  let commitPerformed = false
  let stoppedBefore: string | null = null
  let silentFailures = 0

  const readPage = (pageText: string, partial: boolean) => {
    const parsed = parseSnapshot(pageText)
    if (partial) {
      for (const [key, element] of parsed) elements.set(key, element)
    } else {
      elements = parsed
      pageUrl = snapshotUrl(pageText) ?? pageUrl
    }
  }

  const pageResult = (pageText: string, includePage: boolean): ToolResult => {
    const header = headerOf(pageText)
    const stub = `${header}\n[Page snapshot removed. The latest page is in the most recent tool result.]`.trim()
    return { content: includePage ? clip(pageText) : stub, stub, isError: false }
  }

  const noSuchElement = (elementRef: string): ToolOutcome =>
    failure(`No element with ref ${elementRef} is in the page as last read. Call read_page and use a ref from it.`)

  const refuse = (message: string): ToolOutcome => failure(message)

  const say = (text: string, fallback: string) => step(cleanNote(text, policy.attendee, fallback))

  const lost = (error: BrowserError): ToolOutcome => {
    silentFailures += 1
    if ((error.code !== null && FATAL_CODES.has(error.code)) || silentFailures >= MAX_SILENT_FAILURES) {
      return { _tag: "Abort", summary: `The browser session stopped answering (${error.message}).` }
    }
    return failure(`${error.message}. The action may or may not have happened: call read_page to see where the page is.`)
  }

  /** Calls the browser and turns every way it can go wrong into an outcome. */
  const act = (
    tool: BrowserTool,
    args: Readonly<Record<string, unknown>>,
    onReply: (reply: ToolReply) => Effect.Effect<ToolOutcome>
  ): Effect.Effect<ToolOutcome> =>
    session.call(tool, args).pipe(
      Effect.matchEffect({
        onFailure: (error) => Effect.succeed(lost(error)),
        onSuccess: (reply) => {
          silentFailures = 0
          if (!reply.ok) {
            return Effect.succeed<ToolOutcome>(
              reply.code !== null && FATAL_CODES.has(reply.code)
                ? { _tag: "Abort", summary: `The browser session ended early (${reply.text.split("\n")[0] ?? reply.code}).` }
                : failure(reply.text.length > 0 ? reply.text : `${tool} failed.`)
            )
          }
          return onReply(reply)
        }
      })
    )

  /** The common ending of an action that returns the new page. */
  const pageAction = (
    tool: BrowserTool,
    args: Readonly<Record<string, unknown>>,
    text: string,
    fallback: string,
    includePage: boolean,
    after: Effect.Effect<void> = Effect.void
  ) =>
    act(tool, args, (reply) =>
      Effect.gen(function*() {
        readPage(reply.text, false)
        yield* after
        yield* say(text, fallback)
        return { _tag: "Result", result: pageResult(reply.text, includePage) }
      }))

  const stopStep = (label: string) =>
    Effect.suspend(() => {
      if (stoppedBefore === label) return Effect.void
      stoppedBefore = label
      return step(
        policy.mode === "dry_run"
          ? `Stopped before “${label}”: this is a dry run, so nothing is submitted`
          : `Stopped before “${label}”: Open Seats does not order or pay on the merchant's site`
      )
    })

  const run: Executor["run"] = Effect.fnUntraced(function*(call, { includePage }) {
    const decode = <S extends Schema.Top>(schema: S) =>
      Schema.decodeUnknownEffect(schema)(call.input).pipe(
        Effect.mapError((error) => failure(`Invalid input for ${call.name}: ${error.message}`))
      )

    switch (call.name) {
      case "navigate": {
        const input = yield* decode(Inputs.navigate)
        if (!/^https?:\/\//i.test(input.url) || !URL.canParse(input.url)) {
          return refuse("Refused: navigate takes a full http(s) URL.")
        }
        return yield* pageAction("browser_navigate", { url: input.url }, input.note, "Opened a page", includePage)
      }
      case "go_back": {
        const input = yield* decode(Inputs.go_back)
        return yield* pageAction("browser_navigate", { history: "back" }, input.note, "Went back a page", includePage)
      }
      case "read_page": {
        const input = yield* decode(Inputs.read_page)
        const part = input.ref ?? null
        return yield* act("browser_snapshot", part === null ? {} : { ref: part }, (reply) =>
          Effect.sync(() => {
            readPage(reply.text, part !== null)
            return { _tag: "Result", result: pageResult(reply.text, true) }
          }))
      }
      case "click": {
        const input = yield* decode(Inputs.click)
        const element = elements.get(input.ref)
        if (element === undefined) return noSuchElement(input.ref)
        const verdict = judgeClick(policy, { detailsEntered }, element, {
          finalCommit: input.final_commit,
          notFinalReason: input.not_final_reason ?? null
        })
        if (verdict._tag === "Refuse") {
          if (verdict.reason === "final_commit" || verdict.reason === "looks_final") {
            yield* stopStep(element.label.length > 0 ? element.label : element.role)
          }
          return refuse(verdict.message)
        }
        return yield* pageAction(
          "browser_click",
          { ref: input.ref },
          input.note,
          "Clicked a button",
          includePage,
          Effect.sync(() => {
            if (verdict.commits) commitPerformed = true
          })
        )
      }
      case "type_text": {
        const input = yield* decode(Inputs.type_text)
        const element = elements.get(input.ref)
        if (element === undefined) return noSuchElement(input.ref)
        const verdict = judgeText(policy, element.label, input.text)
        if (!verdict.allowed) return refuse(verdict.message)
        // Set before the call: if it half-happened, the details may be in the page.
        if (verdict.attendeeDetail) detailsEntered = true
        return yield* pageAction(
          "browser_type",
          { ref: input.ref, text: input.text, clear: true },
          input.note,
          "Filled in a field",
          includePage
        )
      }
      case "fill_form": {
        const input = yield* decode(Inputs.fill_form)
        const fields: Array<Record<string, unknown>> = []
        let enters = false
        for (const field of input.fields) {
          const element = elements.get(field.ref)
          if (element === undefined) return noSuchElement(field.ref)
          const given = [field.text, field.values, field.checked].filter((value) => value != null).length
          if (given !== 1) {
            return refuse(`Field ${field.ref} must give exactly one of text, values and checked. Nothing was filled.`)
          }
          if (field.text != null) {
            const verdict = judgeText(policy, element.label, field.text)
            if (!verdict.allowed) return refuse(`Field ${field.ref} ("${element.label}"): ${verdict.message} Nothing was filled.`)
            enters = enters || verdict.attendeeDetail
            fields.push({ ref: field.ref, text: field.text })
          } else if (field.values != null) {
            if (sensitiveField(element.label) === "payment") {
              return refuse(`Refused: field ${field.ref} ("${element.label}") asks for payment details. Nothing was filled.`)
            }
            fields.push({ ref: field.ref, values: field.values })
          } else {
            if (field.checked === true && looksLikeMarketingOptIn(element.label)) {
              return refuse(
                `Refused: field ${field.ref} ("${element.label}") is a marketing opt-in and must stay unticked. Nothing was filled; send the other fields again without it.`
              )
            }
            fields.push({ ref: field.ref, checked: field.checked })
          }
        }
        if (fields.length === 0) return refuse("fill_form needs at least one field.")
        if (enters) detailsEntered = true
        return yield* pageAction("browser_fill_form", { fields }, input.note, "Filled in the form", includePage)
      }
      case "select_option": {
        const input = yield* decode(Inputs.select_option)
        const element = elements.get(input.ref)
        if (element === undefined) return noSuchElement(input.ref)
        if (sensitiveField(element.label) === "payment") {
          return refuse(`Refused: "${element.label}" asks for payment details, which Open Seats never enters.`)
        }
        return yield* pageAction(
          "browser_select_option",
          { ref: input.ref, values: input.values },
          input.note,
          "Chose an option",
          includePage
        )
      }
      case "press_key": {
        const input = yield* decode(Inputs.press_key)
        const verdict = judgeKey(policy, { detailsEntered }, input.key)
        if (verdict._tag === "Refuse") return refuse(verdict.message)
        return yield* pageAction(
          "browser_press_key",
          { key: input.key === " " ? "Space" : input.key },
          input.note,
          "Pressed a key",
          includePage,
          Effect.sync(() => {
            if (verdict.commits) commitPerformed = true
          })
        )
      }
      case "wait": {
        const input = yield* decode(Inputs.wait)
        const given = [input.text, input.text_gone, input.seconds].filter((value) => value != null).length
        if (given !== 1) return refuse("wait takes exactly one of text, text_gone and seconds.")
        const args = input.text != null
          ? { text: input.text }
          : input.text_gone != null
          ? { textGone: input.text_gone }
          : { time: Math.min(20, Math.max(1, input.seconds ?? 1)) }
        return yield* pageAction("browser_wait_for", args, input.note, "Waited for the page", includePage)
      }
      case "dismiss_dialog": {
        const input = yield* decode(Inputs.dismiss_dialog)
        return yield* pageAction("browser_handle_dialog", { accept: false }, input.note, "Closed a dialog", includePage)
      }
      case "solve_challenge": {
        const input = yield* decode(Inputs.solve_challenge)
        return yield* act("browser_solve", { start: true }, (reply) =>
          say(input.note, "Passed a bot check").pipe(
            Effect.as<ToolOutcome>({ _tag: "Result", result: { content: reply.text, stub: reply.text, isError: false } })
          ))
      }
      case "screenshot": {
        yield* decode(Inputs.screenshot)
        return yield* act("browser_take_screenshot", {}, (reply) =>
          Effect.sync((): ToolOutcome => {
            const image = reply.images[0]
            if (image === undefined) return failure("The browser returned no picture.")
            const mediaType = image.mediaType === "image/png" ? "image/png" : "image/jpeg"
            return {
              _tag: "Result",
              result: {
                content: [
                  { type: "image", source: { type: "base64", media_type: mediaType, data: image.data } },
                  { type: "text", text: "This is what is in view. Refs come from the page tree, not from this picture." }
                ],
                stub: "[Screenshot removed.]",
                isError: false
              }
            }
          }))
      }
      case "finish": {
        const input = yield* decode(Inputs.finish)
        const allowed = allowedOutcomes(policy)
        if (!allowed.includes(input.outcome)) {
          return refuse(`In this run the outcome must be one of: ${allowed.join(", ")}. Call finish again.`)
        }
        if (input.outcome === "confirmed" && !commitPerformed) {
          return refuse(
            "No final commitment has been made in this run, so the outcome cannot be \"confirmed\". Make the final click first, or call finish with outcome \"failed\" and say why."
          )
        }
        const code = input.confirmation_code?.trim() ?? ""
        return {
          _tag: "Finish",
          finish: {
            outcome: input.outcome,
            confirmationCode: input.outcome === "confirmed" && code.length > 0 ? code.slice(0, 80) : null,
            summary: cleanNote(input.summary, policy.attendee, "The booking agent finished without a summary.", 600)
          }
        }
      }
      default:
        return failure(`There is no tool named ${call.name}.`)
    }
  }, Effect.catch((outcome: ToolOutcome) => Effect.succeed(outcome)))

  return {
    run,
    observe: (pageText) => {
      readPage(pageText, false)
      return pageResult(pageText, true)
    },
    state: () => ({ detailsEntered, commitPerformed, stoppedBefore, pageUrl })
  }
}
