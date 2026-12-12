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
  readonly mode: BookingMode
}

export interface BookingHooks {
  onSession(info: { readonly browserSessionId: string; readonly watchUrl: string | null }): Effect.Effect<void>
  onStep(text: string): Effect.Effect<void>
}

export class Booker extends Context.Service<Booker, {
  book(request: BookingRequest, hooks: BookingHooks): Effect.Effect<BookingInfo, BookingError | ServiceNotConfigured>
}>()("open-seats/Booker") {}
