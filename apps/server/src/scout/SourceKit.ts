import { DateTime, Effect, Option, Predicate, Schema } from "effect"
import { type ListingDraft, ScanError, type ServiceNotConfigured, type StringError } from "@open-seats/domain"
import type { StringPage } from "../string/StringWebAccess.ts"
import type { ScoutSourceDescriptor } from "./ScoutSources.ts"

/** What every source file under scout/sources/ builds: a descriptor and a scan. */
export interface ScoutSource {
  readonly descriptor: ScoutSourceDescriptor
  scan(options: ScanOptions): Effect.Effect<ReadonlyArray<ListingDraft>, ScanError | ServiceNotConfigured>
}

export interface ScanOptions {
  readonly horizonHours: number
  readonly limit: number
}

/** The time span a scan looks for session starts in: after `now`, up to `until`. */
export interface ScanWindow {
  readonly now: DateTime.Utc
  readonly until: DateTime.Utc
}

export const scanWindow = (now: DateTime.Utc, horizonHours: number): ScanWindow => ({
  now,
  until: DateTime.add(now, { minutes: Math.max(0, Math.round(horizonHours * 60)) })
})

/** A session is listed only while it has not started yet and starts within the horizon. */
export const startsInWindow = (window: ScanWindow, startsAt: DateTime.Utc): boolean =>
  DateTime.isGreaterThan(startsAt, window.now) && DateTime.isLessThanOrEqualTo(startsAt, window.until)

/** `optional` + `null`: vendor JSON leaves fields out and nulls them interchangeably. */
export const nullish = <S extends Schema.Top>(schema: S) => Schema.optional(Schema.NullOr(schema))

// ---- text ------------------------------------------------------------------

const ENTITIES: { readonly [name: string]: string } = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: "\"",
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  eacute: "é",
  trade: "™",
  reg: "®",
  copy: "©"
}

const codePoint = (value: number, fallback: string) =>
  Number.isInteger(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : fallback

/** Decodes the HTML entities that show up in titles and descriptions. */
export const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole: string, name: string) => {
    if (name.startsWith("#x") || name.startsWith("#X")) return codePoint(Number.parseInt(name.slice(2), 16), whole)
    if (name.startsWith("#")) return codePoint(Number.parseInt(name.slice(1), 10), whole)
    return ENTITIES[name.toLowerCase()] ?? whole
  })

/** HTML or loosely formatted text as one line of plain text. */
export const plainText = (html: string): string =>
  decodeEntities(
    html
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6])>/gi, " ")
      .replace(/<[^>]+>/g, "")
  ).replace(/[​‌‍﻿]/g, "").replace(/\s+/g, " ").trim()

/** Trims text to about `max` characters at a word boundary. */
export const clip = (text: string, max = 400): string => {
  const clean = text.replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(" ")
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.–—-]+$/, "")}…`
}

/** "$97.99", "$1,250", "97.99 USD" -> cents. `None` when there is no amount. */
export const centsFromText = (text: string): Option.Option<number> => {
  const match = /(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/.exec(text)
  if (match === null) return Option.none()
  const dollars = Number((match[1] ?? "").replace(/,/g, ""))
  const fraction = (match[2] ?? "").padEnd(2, "0")
  const cents = dollars * 100 + (fraction === "" ? 0 : Number(fraction))
  return Number.isSafeInteger(cents) ? Option.some(cents) : Option.none()
}

/** A whole number of seats, or null when the source gave something else. */
export const seatCount = (value: number | null | undefined): number | null =>
  Predicate.isNumber(value) && Number.isInteger(value) && value >= 0 ? value : null

// ---- reading pages ---------------------------------------------------------

/**
 * The JSON object literal that follows `marker` in a page, e.g. the value of
 * `window.__SERVER_DATA__ = {...}`. Braces are matched outside strings, so
 * the object can be followed by anything.
 */
export const embeddedJson = (html: string, marker: string): Option.Option<unknown> => {
  const at = html.indexOf(marker)
  if (at < 0) return Option.none()
  const start = html.indexOf("{", at)
  if (start < 0) return Option.none()
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < html.length; index++) {
    const char = html[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === "\"") inString = false
    } else if (char === "\"") {
      inString = true
    } else if (char === "{") {
      depth++
    } else if (char === "}") {
      depth--
      if (depth === 0) {
        try {
          const value: unknown = JSON.parse(html.slice(start, index + 1))
          return Option.some(value)
        } catch {
          return Option.none()
        }
      }
    }
  }
  return Option.none()
}

// ---- errors ----------------------------------------------------------------

/**
 * Turns a String failure into a scan failure a person can act on. A missing
 * key (`ServiceNotConfigured`) passes through unchanged.
 */
export const asScanError = (source: string, doing: string) =>
<A, R>(
  self: Effect.Effect<A, StringError | ServiceNotConfigured, R>
): Effect.Effect<A, ScanError | ServiceNotConfigured, R> =>
  Effect.catchTag(self, "StringError", (error) =>
    Effect.fail(
      new ScanError({
        source,
        message: `Could not ${doing}: ${error.message}${error.code === null ? "" : ` [${error.code}]`}`
      })
    ))

/** Fails the scan when the destination itself answered with an error page. */
export const expectOk = (source: string, what: string) => (page: StringPage): Effect.Effect<StringPage, ScanError> =>
  page.statusCode >= 200 && page.statusCode < 300
    ? Effect.succeed(page)
    : Effect.fail(
      new ScanError({
        source,
        message: `${what} answered HTTP ${page.statusCode} through String (${page.finalUrl}). ` +
          (page.statusCode === 403 || page.statusCode === 429
            ? "The site is blocking or rate-limiting this request; try again later."
            : "The page may have moved; check the URL in the source file.")
      })
    )

// ---- choosing what to return -----------------------------------------------

const byStart = (a: ListingDraft, b: ListingDraft) =>
  DateTime.toEpochMillis(a.startsAt) - DateTime.toEpochMillis(b.startsAt)

/** Sessions of the same class at the same merchant belong together. */
const seriesOf = (draft: ListingDraft) => `${draft.merchantName}\u0000${draft.title}`.toLowerCase()

/**
 * At most `limit` drafts, soonest first, without letting one class with many
 * time slots crowd out everything else: each class contributes its soonest
 * session before any class contributes a second one, and no class contributes
 * more than `perSeries`. Duplicate `sourceKey`s are dropped.
 */
export const selectDrafts = (
  drafts: ReadonlyArray<ListingDraft>,
  limit: number,
  perSeries = 4
): ReadonlyArray<ListingDraft> => {
  const max = Math.max(0, Math.floor(limit))
  const seen = new Set<string>()
  const groups = new Map<string, Array<ListingDraft>>()
  for (const draft of [...drafts].sort(byStart)) {
    if (seen.has(draft.sourceKey)) continue
    seen.add(draft.sourceKey)
    const key = seriesOf(draft)
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [draft])
    else if (group.length < perSeries) group.push(draft)
  }
  const chosen: Array<ListingDraft> = []
  for (let round = 0; round < perSeries && chosen.length < max; round++) {
    for (const group of groups.values()) {
      const draft = group[round]
      if (draft === undefined) continue
      chosen.push(draft)
      if (chosen.length >= max) break
    }
  }
  return chosen.sort(byStart)
}

/** Counts why items were left out, for the scan's debug log line. */
export class Tally {
  private readonly counts = new Map<string, number>()
  add(reason: string): void {
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1)
  }
  summary(): string {
    return this.counts.size === 0
      ? "nothing dropped"
      : [...this.counts.entries()].map(([reason, count]) => `${count} ${reason}`).join(", ")
  }
  get(reason: string): number {
    return this.counts.get(reason) ?? 0
  }
}
