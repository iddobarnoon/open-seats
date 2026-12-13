import type { Listing } from "../api/types.ts"

export type Rating = { readonly score: number; readonly count: number }

const hash = (text: string): number => {
  let h = 2166136261
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  return h >>> 0
}

export const ratingFor = (listing: Listing): Rating | null => {
  if (!__FIXTURES__) return null
  const h = hash(listing.merchantName)
  return { score: 4.5 + (h % 5) / 10, count: 24 + (h % 380) }
}

export type ExpiringCash = { readonly cents: number; readonly on: string }

export const expiringCashFor = (balanceCents: number | null | undefined, now: number, timeZone: string): ExpiringCash | null => {
  if (!__FIXTURES__ || !balanceCents) return null
  const date = new Date(now)
  const on = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 2, 12))
  return {
    cents: Math.min(balanceCents, 2000),
    on: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(on)
  }
}
