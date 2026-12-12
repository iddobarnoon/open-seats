import { Context, type Effect } from "effect"
import type { BookingError, BookingInfo, BookingMode, Listing, Order, ServiceNotConfigured } from "@open-seats/domain"

export interface BookingRequest {
  readonly order: Order
  readonly listing: Listing
  readonly attendee: {
    readonly name: string
    readonly email: string
    readonly phone: string | null
  }
  /**
   * - "dry_run": do every step up to, but NOT including, the final submit / confirm
   *   / place-order click. Nothing is registered or bought.
   * - "live": complete free registrations (`bookingKind: "free_rsvp"`). For
   *   `paid_ticket` listings still stop at the merchant's payment step; the
   *   booker never enters payment details.
   */
  readonly mode: BookingMode
}

export interface BookingHooks {
  /** Called as soon as the String browser session exists, so the UI can embed the live view. */
  onSession(info: { readonly browserSessionId: string; readonly watchUrl: string | null }): Effect.Effect<void>
  /** Called for each human-readable step, e.g. "Opened the event page", "Chose 1 ticket". */
  onStep(text: string): Effect.Effect<void>
}

/**
 * Books the seat on the merchant's own site with a String stealth browser
 * session, driven by Claude. Returns a `BookingInfo` whose `outcome` says how
 * far it got; a `BookingError` means it could not even produce that.
 *
 * Implemented in booker/BookerLive.ts.
 */
export class Booker extends Context.Service<Booker, {
  book(request: BookingRequest, hooks: BookingHooks): Effect.Effect<BookingInfo, BookingError | ServiceNotConfigured>
}>()("open-seats/Booker") {}
