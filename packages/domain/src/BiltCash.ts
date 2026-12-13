import { DateTime } from "effect"
import type { ConciergeReply } from "./Api.ts"
import type { Listing } from "./Listing.ts"

export const BILT_CASH_PROMPT = "Use my Bilt Cash before it expires"

export const cashNotice = (reply: string): ConciergeReply => ({
  reply,
  actions: [{ kind: "info", listingIds: [], orderId: null, watchId: null }]
})

export const connectForCash = cashNotice("Connect Bilt on the Account page so I can check your Bilt Cash balance.")

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 })

// Both catalogs return upcoming sessions soonest first. Only the demo has an expiry schedule.
export function cashSuggestions(
  balance: number | null,
  upcoming: ReadonlyArray<Pick<Listing, "id" | "title" | "status" | "seatsLeft" | "openSeatPriceCents" | "startsAt">>,
  quantity: number,
  expiring?: { readonly cents: number; readonly on: string; readonly untilMs: number } | null
): ConciergeReply {
  if (balance === null) return cashNotice("Your Bilt Cash balance is unavailable. Try refreshing your profile on the Account page.")
  if (balance <= 0) return cashNotice("You have no Bilt Cash to use right now.")

  const budget = Math.min(expiring?.cents ?? balance, balance)
  const amount = usd.format(budget / 100)
  const intro = expiring
    ? `${amount} of your Bilt Cash expires ${expiring.on}.`
    : `You have ${amount} in Bilt Cash. Check Bilt for the expiration date.`
  const picks = upcoming.filter(l =>
    l.status === "open" && (l.seatsLeft === null || l.seatsLeft >= quantity) &&
    l.openSeatPriceCents > 0 && l.openSeatPriceCents * quantity <= budget &&
    (!expiring || DateTime.toEpochMillis(l.startsAt) < expiring.untilMs)
  ).slice(0, 3)
  const seats = quantity === 1 ? "one seat" : `${quantity} seats`
  if (!picks.length) return cashNotice(`${intro} I found no upcoming paid experiences within that amount for ${seats}.`)

  const titles = new Intl.ListFormat("en-US", { type: "disjunction" }).format(picks.map(l => l.title))
  return {
    reply: `${intro} For ${seats}, ${titles} would fit that budget. Checkout accepts test cards only and won’t spend your Bilt Cash.`,
    actions: [{ kind: "listings", listingIds: picks.map(l => l.id), orderId: null, watchId: null }]
  }
}
