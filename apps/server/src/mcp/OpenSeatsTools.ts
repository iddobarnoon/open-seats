/**
 * The tools of the Open Seats MCP server: their names, descriptions and
 * schemas, written for an AI assistant to read. The handlers are in McpLive.ts.
 */
import {
  BookingOutcome,
  Category,
  ListingId,
  ListingSource,
  ListingStatus,
  OrderId,
  OrderStatus,
  WatchId,
  WatchRule,
  WatchStatus
} from "@open-seats/domain"
import { Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"

/** What a tool call fails with. The message is shown to the assistant as the tool error. */
export class OpenSeatsToolError extends Schema.TaggedError<OpenSeatsToolError>()("OpenSeatsToolError", {
  message: Schema.String
}) {}

// ---- results ---------------------------------------------------------------

export const ListingView = Schema.Struct({
  id: Schema.String.annotate({ description: "Listing id. Pass it to get_listing or hold_seat." }),
  title: Schema.String,
  merchant: Schema.String,
  category: Category,
  neighborhood: Schema.String,
  startsAt: Schema.String.annotate({ description: "Start time, ISO 8601 in UTC." }),
  startsAtLocal: Schema.String.annotate({ description: "Start time as people in New York would read it." }),
  seatsLeft: Schema.NullOr(Schema.Int).annotate({ description: "null when the source does not say." }),
  listPriceCents: Schema.Int.annotate({ description: "The merchant's regular price, in US cents." }),
  openSeatsPriceCents: Schema.Int.annotate({ description: "The discounted Open Seats price, in US cents." }),
  pointsPrice: Schema.Int.annotate({ description: "The Open Seats price in Bilt points." }),
  discountPct: Schema.Int,
  price: Schema.String.annotate({ description: "The prices above in one readable line." }),
  source: ListingSource.annotate({
    description: "partner: the merchant released these seats on Open Seats. scouted: found on the public web; " +
      "the event is real, the Open Seats price is a demo pricing rule rather than a merchant-agreed discount."
  }),
  sourceName: Schema.String.annotate({ description: "Where the listing came from, e.g. eventbrite." }),
  url: Schema.NullOr(Schema.String).annotate({ description: "The event's public page." })
})
export type ListingView = typeof ListingView.Type

export const ListingDetail = Schema.Struct({
  ...ListingView.fields,
  description: Schema.String,
  tags: Schema.Array(Schema.String),
  address: Schema.NullOr(Schema.String),
  endsAt: Schema.NullOr(Schema.String).annotate({ description: "End time, ISO 8601 in UTC." }),
  capacity: Schema.NullOr(Schema.Int),
  status: ListingStatus,
  imageUrl: Schema.NullOr(Schema.String)
})
export type ListingDetail = typeof ListingDetail.Type

export const WatchView = Schema.Struct({
  id: Schema.String.annotate({ description: "Watch id. Pass it to cancel_watch." }),
  status: WatchStatus,
  prompt: Schema.String.annotate({ description: "The member's own words." }),
  rule: WatchRule.annotate({ description: "What Open Seats understood: when, what kind, where, and limits." }),
  fulfilledOrderId: Schema.NullOr(Schema.String).annotate({
    description: "The order of the seat that was held for this watch, if one was."
  }),
  createdAt: Schema.String
})
export type WatchView = typeof WatchView.Type

export const OrderView = Schema.Struct({
  id: Schema.String.annotate({ description: "Order id. Pass it to get_order." }),
  status: OrderStatus.annotate({
    description: "held and checkout_open: waiting for the member to pay. paid and booking: paid, the seat is being " +
      "booked on the merchant's site. confirmed: done. needs_attention: paid but the booking did not finish. " +
      "expired and cancelled: the hold is gone."
  }),
  quantity: Schema.Int,
  amountCents: Schema.Int.annotate({ description: "Total to pay, in US cents." }),
  pointsPrice: Schema.Int.annotate({ description: "The same total in Bilt points." }),
  holdExpiresAt: Schema.String.annotate({ description: "When the hold ends, ISO 8601 in UTC." }),
  holdExpiresAtLocal: Schema.String.annotate({ description: "When the hold ends, in New York time." }),
  payUrl: Schema.NullOr(Schema.String).annotate({
    description: "Link the member opens to pay with Bilt Checkout. null once the order no longer needs paying."
  }),
  bookingOutcome: Schema.NullOr(BookingOutcome).annotate({
    description: "How booking the seat on the merchant's site ended. null until it has been attempted."
  }),
  bookingSummary: Schema.NullOr(Schema.String),
  confirmationCode: Schema.NullOr(Schema.String),
  failureReason: Schema.NullOr(Schema.String),
  listing: ListingView
})
export type OrderView = typeof OrderView.Type

export const HoldResult = Schema.Struct({
  order: OrderView,
  holdExpiresAt: Schema.String.annotate({ description: "When the hold ends, ISO 8601 in UTC." }),
  holdExpiresAtLocal: Schema.String.annotate({ description: "When the hold ends, in New York time." }),
  payUrl: Schema.String.annotate({ description: "Give this link to the member: they open it to pay." }),
  nextStep: Schema.String
})
export type HoldResult = typeof HoldResult.Type

// ---- tools -----------------------------------------------------------------

const instant = (what: string) =>
  Schema.DateTimeUtcFromString.annotate({
    description: `${what} ISO 8601 with a UTC offset, e.g. 2026-12-17T17:00:00-05:00 ` +
      "(New York is -05:00 in winter and -04:00 in summer)."
  })

export const SearchOpenSeats = Tool.make("search_open_seats", {
  description: "Search Open Seats: unsold seats at local classes and events (pottery, tufting, cooking, fitness, " +
    "comedy, music and more) starting soon, at a discount, priced in dollars and Bilt points. Returns upcoming " +
    "listings that still have seats, soonest first. Every filter is optional; call it with no arguments to see " +
    "what is on. Read-only.",
  parameters: Schema.Struct({
    q: Schema.optional(Schema.String.annotate({
      description: "Words to look for in the title, merchant or description, e.g. 'wheel throwing'."
    })),
    category: Schema.optional(Category.annotate({ description: "Only this kind of experience." })),
    neighborhood: Schema.optional(Schema.String.annotate({
      description: "Only listings in this neighbourhood, e.g. 'Williamsburg'."
    })),
    startsAfter: Schema.optional(instant("Only sessions starting at or after this time.")),
    startsBefore: Schema.optional(instant("Only sessions starting at or before this time.")),
    maxPoints: Schema.optional(Schema.Int.annotate({
      description: "Only listings that cost at most this many Bilt points."
    })),
    limit: Schema.optional(
      Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 })).annotate({
        description: "How many listings to return, 1 to 50. Defaults to 10."
      })
    )
  }),
  success: Schema.Struct({
    count: Schema.Int,
    listings: Schema.Array(ListingView)
  })
})
  .annotate(Tool.Title, "Search open seats")
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)

export const GetListing = Tool.make("get_listing", {
  description: "Get everything about one Open Seats listing: description, address, times, seats left and prices. " +
    "Read-only.",
  parameters: Schema.Struct({
    id: ListingId.annotate({ description: "The listing id from search_open_seats." })
  }),
  success: ListingDetail,
  failure: OpenSeatsToolError
})
  .annotate(Tool.Title, "Get a listing")
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)

export const CreateWatch = Tool.make("create_watch", {
  description: "Set up a watch: a standing request that Open Seats keeps checking as new seats appear. Pass the " +
    "member's own sentence saying when they are free and what they would like; Open Seats turns it into a rule " +
    "(time windows, categories, neighbourhoods, points limit, party size). If the sentence asks for it ('book it " +
    "for me'), the first match is held automatically and the member gets a link to pay. Returns the stored watch " +
    "with the rule as understood, so you can read it back to the member. A watch never pays for anything.",
  parameters: Schema.Struct({
    text: Schema.String.check(Schema.isNonEmpty()).annotate({
      description: "The member's sentence, e.g. 'free Thursday night, pottery or tufting, 5-9, book it for me'. " +
        "It must say when they are free."
    })
  }),
  success: WatchView,
  failure: OpenSeatsToolError
})
  .annotate(Tool.Title, "Create a watch")
  .annotate(Tool.Destructive, false)
  .annotate(Tool.OpenWorld, false)

export const ListWatches = Tool.make("list_watches", {
  description: "List the member's watches with their status (active, paused, fulfilled, expired, cancelled) and " +
    "the rule each one follows. Read-only.",
  success: Schema.Struct({
    count: Schema.Int,
    watches: Schema.Array(WatchView)
  })
})
  .annotate(Tool.Title, "List watches")
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)

export const CancelWatch = Tool.make("cancel_watch", {
  description: "Cancel a watch so Open Seats stops looking for matches for it. Seats already held for the watch " +
    "are not affected.",
  parameters: Schema.Struct({
    id: WatchId.annotate({ description: "The watch id from list_watches or create_watch." })
  }),
  success: WatchView,
  failure: OpenSeatsToolError
})
  .annotate(Tool.Title, "Cancel a watch")
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)

export const HoldSeat = Tool.make("hold_seat", {
  description: "Hold a seat at a listing for the member for a few minutes. This only holds the seat: it does NOT " +
    "pay and nothing is charged. The result has payUrl; give that link to the member, who opens it to pay with " +
    "Bilt Checkout before the hold expires. After they pay, Open Seats books the seat on the merchant's site. " +
    "An unpaid hold simply expires.",
  parameters: Schema.Struct({
    listingId: ListingId.annotate({ description: "The listing id from search_open_seats." }),
    quantity: Schema.optional(
      Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({ description: "How many seats. Defaults to 1." })
    )
  }),
  success: HoldResult,
  failure: OpenSeatsToolError
})
  .annotate(Tool.Title, "Hold a seat (does not pay)")
  .annotate(Tool.Destructive, false)
  .annotate(Tool.OpenWorld, false)

export const ListOrders = Tool.make("list_orders", {
  description: "List the member's Open Seats orders: seats on hold, paid, being booked, confirmed, expired or " +
    "cancelled, each with its listing. Read-only.",
  success: Schema.Struct({
    count: Schema.Int,
    orders: Schema.Array(OrderView)
  })
})
  .annotate(Tool.Title, "List orders")
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)

export const GetOrder = Tool.make("get_order", {
  description: "Get one order: its status, when the hold expires, the link to pay while it still needs paying, " +
    "and, once paid, how booking the seat on the merchant's site went (outcome, summary, confirmation code). " +
    "Read-only.",
  parameters: Schema.Struct({
    id: OrderId.annotate({ description: "The order id from hold_seat or list_orders." })
  }),
  success: OrderView,
  failure: OpenSeatsToolError
})
  .annotate(Tool.Title, "Get an order")
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Idempotent, true)
  .annotate(Tool.OpenWorld, false)

export const OpenSeatsToolkit = Toolkit.make(
  SearchOpenSeats,
  GetListing,
  CreateWatch,
  ListWatches,
  CancelWatch,
  HoldSeat,
  ListOrders,
  GetOrder
)
