/**
 * The booker's safety rules, as pure functions.
 *
 * Claude decides what to do next; this module decides whether that is allowed.
 * Nothing here trusts the model: every click, key and typed text is judged
 * from the page (the element's label in the latest snapshot), the run's mode
 * and what has already been entered, whatever the model said about it.
 */
import type { BookingKind, BookingMode } from "@open-seats/domain"

export interface Attendee {
  readonly name: string
  readonly email: string
  readonly phone: string | null
}

/** What one run may do. Built once from the booking request. */
export interface Policy {
  readonly mode: BookingMode
  readonly bookingKind: BookingKind
  /** True only for a live run of a free registration: the one case where the final click is made. */
  readonly commitAllowed: boolean
  readonly attendee: Attendee
  /** Texts that may be typed into a search box: the event's title and the merchant's name. */
  readonly searchTerms: ReadonlyArray<string>
}

export const makePolicy = (input: {
  readonly mode: BookingMode
  readonly bookingKind: BookingKind
  readonly attendee: Attendee
  readonly searchTerms: ReadonlyArray<string>
}): Policy => ({
  ...input,
  commitAllowed: input.mode === "live" && input.bookingKind === "free_rsvp"
})

// ---- reading a snapshot ------------------------------------------------------

/** One element of a String Browser accessibility snapshot that has a ref. */
export interface PageElement {
  readonly ref: string
  readonly role: string
  /** The accessible name, or the text inside the element when it has no name. */
  readonly label: string
  /** Bracketed states on the element's line, such as `checked` or `disabled`. */
  readonly states: ReadonlyArray<string>
}

// `  - button "Register" [ref=e12]:`, `- text: "DEC"`, `- textbox "Email" [ref=e4]: jane@x.org`
const SNAPSHOT_LINE = /^(\s*)- (\/?[A-Za-z][\w-]*)(?: "((?:[^"\\]|\\.)*)")?((?: \[[^\]]*\])*)\s*(?::\s*(.*))?$/
const LABEL_LIMIT = 200

const unquote = (text: string): string => {
  const trimmed = text.trim()
  const inner = trimmed.length >= 2 && trimmed.startsWith("\"") && trimmed.endsWith("\"") ? trimmed.slice(1, -1) : trimmed
  return inner.replace(/\\(["\\])/g, "$1")
}

const squash = (text: string): string => text.replace(/[\u200b\u200c\u200d\ufeff]/g, "").replace(/\s+/g, " ").trim()

/** Indexes the elements of a snapshot by ref. Lines it cannot read are skipped. */
export const parseSnapshot = (snapshot: string): Map<string, PageElement> => {
  interface Open {
    readonly indent: number
    readonly ref: string
    readonly role: string
    readonly name: string
    readonly states: ReadonlyArray<string>
    inner: string
  }
  const done = new Map<string, PageElement>()
  const open: Array<Open> = []
  const close = (entry: Open) =>
    done.set(entry.ref, {
      ref: entry.ref,
      role: entry.role,
      label: (entry.name.length > 0 ? entry.name : squash(entry.inner)).slice(0, LABEL_LIMIT),
      states: entry.states
    })

  for (const line of snapshot.split("\n")) {
    const match = SNAPSHOT_LINE.exec(line)
    if (match === null) continue
    const indent = (match[1] ?? "").length
    const role = match[2] ?? ""
    if (role.startsWith("/")) continue // `/url:` and other properties are not page text
    while (open.length > 0) {
      const last = open[open.length - 1]
      if (last === undefined || last.indent < indent) break
      close(last)
      open.pop()
    }
    const name = squash(unquote(match[3] ?? ""))
    const brackets = [...(match[4] ?? "").matchAll(/\[([^\]]*)\]/g)].map((m) => m[1] ?? "")
    const inline = squash(unquote(match[5] ?? ""))
    const text = [name, inline].filter((part) => part.length > 0).join(" ")
    if (text.length > 0) {
      for (const ancestor of open) {
        if (ancestor.inner.length < LABEL_LIMIT) ancestor.inner += ` ${text}`
      }
    }
    const ref = brackets.find((b) => b.startsWith("ref="))?.slice(4)
    if (ref !== undefined && ref.length > 0) {
      open.push({ indent, ref, role, name, states: brackets.filter((b) => !b.startsWith("ref=")), inner: inline })
    }
  }
  for (const entry of open) close(entry)
  return done
}

/** The page address from a snapshot's header (`URL: https://…`), if it has one. */
export const snapshotUrl = (snapshot: string): string | null => {
  const match = /^URL: (\S+)/m.exec(snapshot)
  return match?.[1] ?? null
}

// ---- what a label means ------------------------------------------------------

const normalize = (label: string): string => squash(label.toLowerCase().replace(/[’‘]/g, "'"))

/**
 * Labels of buttons that, at the last step of a flow, register, reserve, order
 * or pay. "Check out", "Continue" and "Next" are left out on purpose: they move
 * to another step and never finish one.
 */
const COMMIT_LABELS: ReadonlyArray<RegExp> = [
  /\bregist(?:er|ration)\b/,
  /\brsvp\b/,
  /\bplace (?:my |your |the )?order\b/,
  /\border now\b/,
  /\bcomplete\b/,
  /\bpay\b/,
  /\bconfirm\b/,
  /\bsubmit\b/,
  /\bget (?:my |your |a |the )?(?:tickets?|spots?|seats?)\b/,
  /\breserve\b/,
  /\bbook\b/,
  /\bjoin\b/,
  /\bsign ?up\b/,
  /\benrol?l\b/,
  /\bpurchase\b/,
  /\bbuy\b/,
  /\bdonate\b/,
  /\bsubscribe\b/,
  /\bcount me in\b/,
  /\bi'?m (?:in|going)\b/,
  /\bone[- ]click\b/,
  /\bfinish\b/
]

/** Whether an element's label reads like a button that registers, reserves, orders or pays. */
export const looksLikeCommit = (label: string): boolean => {
  const text = normalize(label)
  // A long text is a paragraph that happens to contain the word, not a button.
  if (text.length === 0 || text.length > 80) return false
  return COMMIT_LABELS.some((pattern) => pattern.test(text))
}

const MARKETING_LABELS: ReadonlyArray<RegExp> = [
  /\bnewsletters?\b/,
  /\bmarketing\b/,
  /\bpromotion(?:s|al)?\b/,
  /\b(?:special |exclusive )?offers\b/,
  /\bsubscribe\b/,
  /\bmailing list\b/,
  /\bkeep me (?:updated|posted|informed|in the loop)\b/,
  /\b(?:send|email|text) me\b/,
  /\bupdates (?:about|from|on)\b/,
  /\bnews (?:and|from|about)\b/,
  /\bopt[- ]?in\b/,
  /\bhear (?:about|from)\b/
]

/** Whether a checkbox's label is a marketing or newsletter opt-in. */
export const looksLikeMarketingOptIn = (label: string): boolean => {
  const text = normalize(label)
  return MARKETING_LABELS.some((pattern) => pattern.test(text))
}

export type SensitiveField = "payment" | "password" | "code"

const SENSITIVE_FIELDS: ReadonlyArray<readonly [SensitiveField, RegExp]> = [
  ["payment", /\b(?:card|cvc|cvv|cvn|security code|expir\w*|mm ?\/ ?yy|iban|routing|account number|billing)\b/],
  ["password", /\b(?:pass ?word|passcode|passphrase)\b/],
  ["code", /\b(?:verification|one[- ]time|sms|login|sign[- ]in|auth\w*|\d[- ]digit) (?:code|pin|password)\b|\botp\b/]
]

/** Whether a field asks for payment details, a password or a one-time code, by its label. */
export const sensitiveField = (label: string): SensitiveField | null => {
  const text = normalize(label)
  for (const [kind, pattern] of SENSITIVE_FIELDS) {
    if (pattern.test(text)) return kind
  }
  return null
}

const luhn = (digits: string): boolean => {
  let sum = 0
  let double = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48
    if (double) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    double = !double
  }
  return sum % 10 === 0
}

/** Whether a text is a payment card number, whatever its spacing. */
export const looksLikeCardNumber = (text: string): boolean => {
  const digits = text.replace(/[\s-]/g, "")
  return /^\d{13,19}$/.test(digits) && luhn(digits)
}

// ---- judging typed text ------------------------------------------------------

export type TextVerdict =
  | { readonly allowed: true; readonly attendeeDetail: boolean }
  | { readonly allowed: false; readonly message: string }

const digitsOf = (text: string): string => text.replace(/\D/g, "")

const REFUSE_FIELD: Record<SensitiveField, string> = {
  payment:
    "Refused: this field asks for payment details, and Open Seats never types payment details on a merchant's site. If the site needs payment to go on, stop and call finish saying so.",
  password:
    "Refused: this field asks for a password, and Open Seats never creates an account or signs in on a merchant's site. If the site needs an account to go on, stop and call finish saying so.",
  code:
    "Refused: this field asks for a one-time code sent to the attendee, which you do not have and must not guess. Stop and call finish saying that the site asks for a code."
}

/**
 * Whether `text` may be typed into the field labelled `fieldLabel`. Only the
 * attendee's own details, a ticket quantity and the event's name (for a search
 * box) pass, so the booker cannot invent an answer or type a card number.
 */
export const judgeText = (policy: Policy, fieldLabel: string, text: string): TextVerdict => {
  const field = sensitiveField(fieldLabel)
  if (field !== null) return { allowed: false, message: REFUSE_FIELD[field] }
  if (looksLikeCardNumber(text)) return { allowed: false, message: REFUSE_FIELD.payment }

  const typed = normalize(text)
  if (typed.length === 0) return { allowed: true, attendeeDetail: false } // emptying a field

  const { attendee } = policy
  if (typed === normalize(attendee.email)) return { allowed: true, attendeeDetail: true }

  const nameWords = new Set(normalize(attendee.name).split(" "))
  if (typed.split(" ").every((word) => nameWords.has(word))) return { allowed: true, attendeeDetail: true }

  if (attendee.phone !== null) {
    const phone = digitsOf(attendee.phone)
    const typedDigits = digitsOf(typed)
    if (phone.length >= 7 && typedDigits.length >= 7 && /^[\d\s()+.-]+$/.test(typed)) {
      if (phone.endsWith(typedDigits) || typedDigits.endsWith(phone)) return { allowed: true, attendeeDetail: true }
    }
  }

  if (/^\d{1,2}$/.test(typed)) return { allowed: true, attendeeDetail: false } // a quantity

  if (typed.length >= 3 && policy.searchTerms.some((term) => normalize(term).includes(typed))) {
    return { allowed: true, attendeeDetail: false }
  }

  return {
    allowed: false,
    message:
      "Refused: you may only type the attendee's own details from the task (name, email, phone if one was given), a ticket quantity, or the event's name in a search box. Anything else would be inventing facts about the attendee. Leave optional questions empty. If a required question cannot be answered from the task, stop and call finish saying what the site asks for."
  }
}

// ---- judging clicks and keys -------------------------------------------------

/** What the run has done so far that changes what a click can mean. */
export interface Progress {
  /** The attendee's name, email or phone has been typed into the page. */
  readonly detailsEntered: boolean
}

export type ActionVerdict =
  | {
    readonly _tag: "Allow"
    /** This action is, or may be, the final commitment (only ever true when the policy allows it). */
    readonly commits: boolean
  }
  | {
    readonly _tag: "Refuse"
    /**
     * - `final_commit`: the model flagged the click as the final commitment and this run may not make it.
     * - `looks_final`: the model did not flag it, but the label and the entered details say it is final.
     * - `confirm_intent`: a commitment-like label with no flag and no reason; the model is asked which it is.
     * - `marketing`: it would tick a marketing opt-in.
     * - `key`: a key that is not allowed, or that could submit the form.
     */
    readonly reason: "final_commit" | "looks_final" | "confirm_intent" | "marketing" | "key"
    readonly message: string
  }

const stopAdvice = (policy: Policy, label: string): string =>
  policy.mode === "dry_run"
    ? `This is a dry run, so the final commitment is never made. Everything before it should now be done: call finish with outcome "dry_run_complete" and say that you stopped before "${label}".`
    : `This is a paid listing, and Open Seats never places an order, reserves or pays on a merchant's site. Stop here: call finish with outcome "ready_for_merchant_payment" if the page is at the merchant's payment step, otherwise "failed", and say where you stopped.`

const isToggle = (role: string): boolean => role === "checkbox" || role === "switch"

/**
 * Whether a click may be made.
 *
 * - A click the model flags as the final commitment is made only in a live run
 *   of a free registration.
 * - A click on a commitment-like label ("Register", "Place order", "Pay", …)
 *   after the attendee's details were entered is treated as final whatever the
 *   model says.
 * - Before any details are entered such a label usually opens the flow, so the
 *   model is asked once to say which it is; with a reason the click goes ahead.
 */
export const judgeClick = (
  policy: Policy,
  progress: Progress,
  element: PageElement,
  intent: { readonly finalCommit: boolean; readonly notFinalReason: string | null }
): ActionVerdict => {
  const label = element.label.length > 0 ? element.label : element.role

  if (isToggle(element.role) && looksLikeMarketingOptIn(element.label) && !element.states.includes("checked")) {
    return {
      _tag: "Refuse",
      reason: "marketing",
      message: `Refused: "${label}" is a marketing opt-in and it is not ticked. Leave it that way.`
    }
  }

  if (intent.finalCommit) {
    return policy.commitAllowed
      ? { _tag: "Allow", commits: true }
      : { _tag: "Refuse", reason: "final_commit", message: `Refused: "${label}" was not clicked. ${stopAdvice(policy, label)}` }
  }

  if (!looksLikeCommit(element.label)) return { _tag: "Allow", commits: false }

  if (progress.detailsEntered) {
    return policy.commitAllowed
      ? { _tag: "Allow", commits: true }
      : {
        _tag: "Refuse",
        reason: "looks_final",
        message:
          `Refused: "${label}" was not clicked. The attendee's details are already entered and this label reads like the final commitment, so it is treated as one whatever comes after it. ${stopAdvice(policy, label)}`
      }
  }

  const reason = intent.notFinalReason?.trim() ?? ""
  if (reason.length === 0) {
    return {
      _tag: "Refuse",
      reason: "confirm_intent",
      message:
        `Not clicked yet: "${label}" reads like a commitment button, but final_commit was false. If this click would itself register, RSVP, reserve, order or pay, call click again with final_commit true. If it only opens the next step (a form, a ticket picker), call click again with final_commit false and not_final_reason saying what still comes after it.`
    }
  }
  return { _tag: "Allow", commits: false }
}

const PLAIN_KEYS = /^(?:Escape|Tab|Shift\+Tab|Arrow(?:Up|Down|Left|Right)|Page(?:Up|Down)|Home|End|Backspace|Delete)$/
const ACTIVATING_KEYS = /^(?:Enter|NumpadEnter|Space| )$/

/**
 * Whether a key may be pressed. Enter and Space activate whatever has focus,
 * which after the details are entered can be the form's submit button, so they
 * are judged like a commitment click. Other keys are limited to moving around.
 */
export const judgeKey = (policy: Policy, progress: Progress, key: string): ActionVerdict => {
  if (PLAIN_KEYS.test(key)) return { _tag: "Allow", commits: false }
  if (!ACTIVATING_KEYS.test(key)) {
    return {
      _tag: "Refuse",
      reason: "key",
      message:
        `Refused: press_key takes only Escape, Tab, Shift+Tab, the arrow keys, PageUp, PageDown, Home, End, Backspace, Delete, Enter and Space. Use type_text to enter text.`
    }
  }
  if (!progress.detailsEntered) return { _tag: "Allow", commits: false }
  return policy.commitAllowed
    ? { _tag: "Allow", commits: true }
    : {
      _tag: "Refuse",
      reason: "key",
      message:
        `Refused: ${key === " " ? "Space" : key} was not pressed. With the attendee's details entered it can submit the form, which this run must not do. Use click on the element you mean instead.`
    }
}

// ---- what the member reads ---------------------------------------------------

const NOTE_LIMIT = 160
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const LINK = /\bhttps?:\/\/\S+/gi

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * Makes a model-written note safe to show to the member and to store: one
 * line, no email address, no phone number, no link (a link can carry a token),
 * and not too long. Returns `fallback` when nothing is left.
 */
export const cleanNote = (note: string, attendee: Attendee, fallback: string): string => {
  let text = note.replace(LINK, (link) => {
    const host = /^https?:\/\/([^/?#\s]+)/i.exec(link)?.[1]
    return host ?? "a link"
  })
  text = text.replace(EMAIL, "the attendee's email")
  if (attendee.phone !== null && digitsOf(attendee.phone).length >= 7) {
    const loose = digitsOf(attendee.phone).split("").map(escapeRegExp).join("[\\s().-]*")
    text = text.replace(new RegExp(`\\+?${loose}`, "g"), "the attendee's phone number")
  }
  text = squash(text)
  if (text.length > NOTE_LIMIT) text = `${text.slice(0, NOTE_LIMIT - 1).trimEnd()}…`
  return text.length > 0 ? text : fallback
}
