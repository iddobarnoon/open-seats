/**
 * Sample data for fixtures mode: plausible New York classes and events with
 * invented merchants, at times relative to now. Prices come from the real
 * pricing rule in `@open-seats/domain`.
 */
import { ActivityId, ListingId, MemberId, OrderId, Pricing, WatchId } from "@open-seats/domain"
import { DateTime } from "effect"
import type {
  Activity,
  ActivityKind,
  BookingInfo,
  Category,
  Listing,
  ListingSource,
  Order,
  OrderStatus,
  Watch
} from "../api/types.ts"
import { atLocalTime, DEFAULT_TIME_ZONE, localHour, localWeekDay } from "../lib/time.ts"
import { STATE_VERSION, type FixtureState } from "./state.ts"

export const FIXTURE_TIME_ZONE = DEFAULT_TIME_ZONE
export const FIXTURE_HOLD_MINUTES = 10

const seedId = (prefix: string, n: number): string =>
  `${prefix}0000000-0000-4000-8000-${n.toString().padStart(12, "0")}`

export const listingIdOf = (n: number): ListingId => ListingId.make(seedId("1", n))
const orderIdOf = (n: number): OrderId => OrderId.make(seedId("2", n))
const watchIdOf = (n: number): WatchId => WatchId.make(seedId("3", n))
const activityIdOf = (n: number): ActivityId => ActivityId.make(seedId("4", n))
export const FIXTURE_MEMBER_ID = MemberId.make(seedId("5", 1))

interface Spec {
  readonly n: number
  readonly source: ListingSource
  readonly sourceName: string
  readonly bookingKind: Listing["bookingKind"]
  readonly merchant: string
  readonly title: string
  readonly description: string
  readonly category: Category
  readonly tags: ReadonlyArray<string>
  readonly neighborhood: string
  readonly address: string
  readonly startsAt: DateTime.Utc
  readonly minutes: number
  readonly capacity: number | null
  readonly seatsLeft: number | null
  readonly listPriceCents: number
}

export const priceListing = (
  now: number,
  input: { readonly listPriceCents: number; readonly startsAt: DateTime.Utc; readonly capacity: number | null; readonly seatsLeft: number | null }
): Pricing.Quote =>
  Pricing.quote({
    listPriceCents: input.listPriceCents,
    hoursUntilStart: Math.max(0, (DateTime.toEpochMillis(input.startsAt) - now) / 3_600_000),
    capacity: input.capacity,
    seatsLeft: input.seatsLeft
  })

const slug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const toListing = (now: number, spec: Spec): Listing => {
  const quote = priceListing(now, spec)
  const stamp = DateTime.makeUnsafe(now - 40 * 60_000)
  const started = DateTime.toEpochMillis(spec.startsAt) < now
  const page = spec.source === "scouted" ? `https://example.com/${spec.sourceName}/${slug(spec.title)}` : null
  return {
    id: listingIdOf(spec.n),
    source: spec.source,
    sourceName: spec.sourceName,
    sourceKey: `${spec.sourceName}:${slug(spec.title)}`,
    sourceUrl: page,
    bookingUrl: page,
    bookingKind: spec.bookingKind,
    merchantName: spec.merchant,
    title: spec.title,
    description: spec.description,
    category: spec.category,
    tags: spec.tags,
    imageUrl: null,
    neighborhood: spec.neighborhood,
    address: spec.address,
    startsAt: spec.startsAt,
    endsAt: DateTime.add(spec.startsAt, { minutes: spec.minutes }),
    capacity: spec.capacity,
    seatsLeft: spec.seatsLeft,
    listPriceCents: spec.listPriceCents,
    openSeatPriceCents: quote.openSeatPriceCents,
    pointsPrice: quote.pointsPrice,
    discountPct: quote.discountPct,
    status: started ? "expired" : "open",
    lastSeenAt: stamp,
    createdAt: stamp,
    updatedAt: stamp
  }
}

const partner = { source: "partner", sourceName: "partner", bookingKind: "partner_direct" } as const
const scoutedFree = (sourceName: string) => ({ source: "scouted", sourceName, bookingKind: "free_rsvp" }) as const
const scoutedPaid = (sourceName: string) => ({ source: "scouted", sourceName, bookingKind: "paid_ticket" }) as const

const listingSpecs = (now: number): ReadonlyArray<Spec> => {
  const zone = FIXTURE_TIME_ZONE
  const at = (days: number, hours: number, minutes = 0): DateTime.Utc => atLocalTime(now, zone, days, hours, minutes)
  /** The next time this weekday and hour comes round (0 = Sunday), at least half an hour from now. */
  const next = (weekDay: number, hours: number, minutes = 0): DateTime.Utc => {
    const days = (weekDay - localWeekDay(now, zone) + 7) % 7
    const first = at(days, hours, minutes)
    return DateTime.toEpochMillis(first) > now + 30 * 60_000 ? first : at(days + 7, hours, minutes)
  }
  /** Tonight, but never in the past: late in the day these slide to "in a little while". */
  const tonight = (hours: number, minutes = 0): DateTime.Utc => {
    const planned = at(0, hours, minutes)
    return DateTime.toEpochMillis(planned) > now + 40 * 60_000
      ? planned
      : DateTime.makeUnsafe(now + (50 + ((hours * 7) % 40)) * 60_000)
  }

  return [
    {
      n: 1, ...partner, merchant: "Kiln Theory", title: "Wheel Throwing: Your First Bowl",
      description:
        "Two unhurried hours at the wheel with an instructor at your elbow. You will centre, pull and shape one bowl; the studio glazes and fires it, ready to collect in two weeks. Aprons and clay are provided.",
      category: "pottery", tags: ["beginner friendly", "take it home", "small group"],
      neighborhood: "Murray Hill", address: "214 E 34th St, New York", startsAt: tonight(19, 0), minutes: 120,
      capacity: 10, seatsLeft: 4, listPriceCents: 8500
    },
    {
      n: 2, ...partner, merchant: "Loop & Pile Studio", title: "Tuft Your Own Rug",
      description:
        "Pick a design, load a tufting gun and make a 20 inch rug in an evening. The studio backs and trims it for you while you have a drink. No experience needed, only closed shoes.",
      category: "tufting", tags: ["beginner friendly", "BYOB", "take it home"],
      neighborhood: "Williamsburg", address: "88 N 6th St, Brooklyn", startsAt: tonight(18, 0), minutes: 150,
      capacity: 8, seatsLeft: 5, listPriceCents: 12000
    },
    {
      n: 3, ...partner, merchant: "Second Bowl Kitchen", title: "Hand-Pulled Noodles Workshop",
      description:
        "Mix, rest, stretch and slap a batch of Lanzhou-style noodles, then eat them in a beef and chilli broth you build yourself. Vegetarian broth on request.",
      category: "cooking", tags: ["dinner included", "hands-on"],
      neighborhood: "Chinatown", address: "41 Mott St, New York", startsAt: tonight(18, 30), minutes: 120,
      capacity: 12, seatsLeft: 7, listPriceCents: 9500
    },
    {
      n: 4, ...scoutedPaid("eventbrite"), merchant: "The Understudy Room", title: "Basement Stand-Up Showcase",
      description:
        "Eight comics, ten minutes each, in a forty-seat basement. A mix of club regulars working out new material and first-time headliners. Two-drink minimum at the bar.",
      category: "comedy", tags: ["21+", "late show"],
      neighborhood: "East Village", address: "132 E 7th St, New York", startsAt: tonight(20, 30), minutes: 90,
      capacity: 40, seatsLeft: 11, listPriceCents: 2500
    },
    {
      n: 5, ...partner, merchant: "Slow Burn Pilates", title: "Candlelit Reformer Flow",
      description:
        "A fifty-minute reformer class by candlelight: slow tempo, long holds, a proper stretch at the end. Grip socks required; they sell them at the desk.",
      category: "fitness", tags: ["all levels", "50 minutes"],
      neighborhood: "Flatiron", address: "15 W 21st St, New York", startsAt: tonight(19, 45), minutes: 50,
      capacity: 14, seatsLeft: 3, listPriceCents: 4200
    },
    {
      n: 6, ...scoutedFree("luma"), merchant: "Plain Sight Gallery", title: "Winter Group Show: Opening Night",
      description:
        "Fourteen New York painters on the theme of interiors. The artists are in the room, there is wine, and the gallery asks for an RSVP so they know how many glasses to pour.",
      category: "art", tags: ["free", "opening"],
      neighborhood: "Chelsea", address: "531 W 25th St, New York", startsAt: tonight(18, 0), minutes: 180,
      capacity: null, seatsLeft: null, listPriceCents: 0
    },
    {
      n: 7, ...scoutedPaid("eventbrite"), merchant: "Still Hour", title: "Sound Bath and Breathwork",
      description:
        "Guided breathing for twenty minutes, then forty lying down under crystal bowls and a gong. Mats, bolsters and blankets are laid out for you.",
      category: "wellness", tags: ["restorative", "mats provided"],
      neighborhood: "NoMad", address: "9 W 29th St, New York", startsAt: tonight(20, 0), minutes: 60,
      capacity: 24, seatsLeft: 9, listPriceCents: 3800
    },
    {
      n: 8, ...scoutedPaid("luma"), merchant: "Side B Listening Room", title: "Full-Album Night: A Love Supreme",
      description:
        "Coltrane's record played start to finish on a restored hi-fi, phones away, lights low. A short introduction from the host and a drink afterwards.",
      category: "music", tags: ["listening session", "hi-fi"],
      neighborhood: "Lower East Side", address: "77 Ludlow St, New York", startsAt: tonight(21, 0), minutes: 75,
      capacity: 30, seatsLeft: 6, listPriceCents: 2000
    },
    {
      n: 9, ...partner, merchant: "Fold & Thread", title: "Bookbinding: Coptic Stitch Journal",
      description:
        "Fold signatures, pierce and sew an exposed-spine journal with linen thread. You leave with a 96-page notebook and enough know-how to make another.",
      category: "craft", tags: ["small group", "take it home"],
      neighborhood: "Murray Hill", address: "160 Lexington Ave, New York", startsAt: at(1, 14, 0), minutes: 150,
      capacity: 8, seatsLeft: 2, listPriceCents: 7800
    },
    {
      n: 10, ...partner, merchant: "Third Rail Atelier", title: "Figure Drawing, Long Poses",
      description:
        "One model, three long poses, no instruction unless you ask for it. Easels and boards are provided; bring your own paper and charcoal, or buy them at the door.",
      category: "art", tags: ["all levels", "drop-in"],
      neighborhood: "Gramercy", address: "239 E 22nd St, New York", startsAt: at(1, 18, 30), minutes: 150,
      capacity: 16, seatsLeft: 9, listPriceCents: 3500
    },
    {
      n: 11, ...scoutedPaid("eventbrite"), merchant: "Paso Uno", title: "Salsa Fundamentals and Social",
      description:
        "An hour of on-1 basics with rotating partners, then the floor opens for a social until late. Come alone or with someone; leather-soled shoes help.",
      category: "dance", tags: ["no partner needed", "beginner friendly"],
      neighborhood: "Hell's Kitchen", address: "412 W 46th St, New York", startsAt: at(1, 19, 30), minutes: 150,
      capacity: 40, seatsLeft: 18, listPriceCents: 2200
    },
    {
      n: 12, ...scoutedFree("luma"), merchant: "The Reading Annex", title: "How Neighbourhood Bakeries Survive",
      description:
        "Three owners of small New York bakeries talk rent, flour prices and 4 AM starts with a food writer. Questions from the room, and day-old pastries to take home.",
      category: "talk", tags: ["free", "panel"],
      neighborhood: "Kips Bay", address: "301 E 29th St, New York", startsAt: at(1, 18, 0), minutes: 90,
      capacity: 60, seatsLeft: 21, listPriceCents: 0
    },
    {
      n: 13, ...scoutedPaid("eventbrite"), merchant: "Lantern House Theater", title: "The Understory: Preview Performance",
      description:
        "A new two-hander about a brother and sister clearing their mother's apartment. This is a preview: the script may still change, and the director takes notes from the back row.",
      category: "theater", tags: ["new work", "90 minutes"],
      neighborhood: "West Village", address: "38 Commerce St, New York", startsAt: at(1, 20, 0), minutes: 90,
      capacity: 90, seatsLeft: 22, listPriceCents: 4500
    },
    {
      n: 14, ...partner, merchant: "Loop & Pile Studio", title: "Tufting Taster: Mini Rug",
      description:
        "A shorter session for the curious: learn the gun, tuft a 12 inch piece and take it home the same night. The studio provides yarn in forty colours.",
      category: "tufting", tags: ["beginner friendly", "take it home"],
      neighborhood: "Williamsburg", address: "88 N 6th St, Brooklyn", startsAt: next(4, 18, 0), minutes: 120,
      capacity: 8, seatsLeft: 3, listPriceCents: 11000
    },
    {
      n: 15, ...partner, merchant: "Kiln Theory", title: "Glaze Night",
      description:
        "Bring bisque-fired pieces or pick two from the studio shelf, and learn dipping, pouring and wax resist. Everything is fired for you by the following weekend.",
      category: "pottery", tags: ["all levels", "take it home"],
      neighborhood: "Murray Hill", address: "214 E 34th St, New York", startsAt: next(4, 18, 30), minutes: 120,
      capacity: 10, seatsLeft: 6, listPriceCents: 7000
    },
    {
      n: 16, ...partner, merchant: "Crumb Lab", title: "Sourdough from Starter",
      description:
        "Mix, fold, shape and score a country loaf, with a cold-proofed dough to bake at home and a jar of the bakery's twelve-year-old starter.",
      category: "cooking", tags: ["take it home", "hands-on"],
      neighborhood: "Greenpoint", address: "120 Franklin St, Brooklyn", startsAt: next(6, 11, 0), minutes: 180,
      capacity: 10, seatsLeft: 5, listPriceCents: 11000
    },
    {
      n: 17, ...scoutedFree("luma"), merchant: "The Long Table", title: "Board Game Night for Newcomers",
      description:
        "A hosted evening for people new to the neighbourhood. You are seated at a table of five with a game the host teaches in ten minutes.",
      category: "social", tags: ["free", "come solo"],
      neighborhood: "Murray Hill", address: "545 3rd Ave, New York", startsAt: next(6, 19, 0), minutes: 150,
      capacity: 30, seatsLeft: 12, listPriceCents: 0
    },
    {
      n: 18, ...scoutedPaid("eventbrite"), merchant: "Fourth Floor Sessions", title: "Chamber Trio in a Loft",
      description:
        "Piano, violin and cello in a SoHo living room: Ravel, then a new piece written for the trio. Sixty seats, cushions on the floor at the front.",
      category: "music", tags: ["intimate", "BYOB"],
      neighborhood: "SoHo", address: "110 Greene St, New York", startsAt: next(6, 20, 0), minutes: 90,
      capacity: 60, seatsLeft: 12, listPriceCents: 4000
    },
    {
      n: 19, ...scoutedFree("meetup"), merchant: "Kips Bay Striders", title: "Sunday Run Club and Coffee",
      description:
        "An easy five kilometres along the East River at conversation pace, finishing at a coffee cart. All paces welcome; nobody is left behind.",
      category: "fitness", tags: ["free", "outdoors"],
      neighborhood: "Kips Bay", address: "E 34th St Ferry Landing, New York", startsAt: next(0, 9, 0), minutes: 75,
      capacity: null, seatsLeft: null, listPriceCents: 0
    },
    {
      n: 20, ...partner, merchant: "Two Tone Press", title: "Risograph Poster Printing",
      description:
        "Design a two-colour poster and print an edition of fifteen on the studio's risograph. A short lesson on layers and overprinting comes first.",
      category: "art", tags: ["edition of 15", "take it home"],
      neighborhood: "Bushwick", address: "56 Bogart St, Brooklyn", startsAt: next(0, 13, 0), minutes: 180,
      capacity: 8, seatsLeft: 4, listPriceCents: 9000
    },
    {
      n: 21, ...partner, merchant: "Thaw Bathhouse", title: "Sauna and Cold Plunge Circuit",
      description:
        "Ninety minutes of guided rounds: cedar sauna, cold plunge, rest. Towels, robes and tea are included; bring a swimsuit.",
      category: "wellness", tags: ["guided", "towels provided"],
      neighborhood: "Flatiron", address: "27 W 24th St, New York", startsAt: next(0, 17, 0), minutes: 90,
      capacity: 12, seatsLeft: 8, listPriceCents: 6500
    },
    // Sessions that have already happened, for the order history.
    {
      n: 30, ...scoutedFree("luma"), merchant: "Corkscrew Society", title: "Natural Wine 101",
      description: "Six pours and a plain-spoken guide to what makes a wine natural.",
      category: "social", tags: ["tasting"],
      neighborhood: "Nolita", address: "19 Prince St, New York", startsAt: at(-6, 19, 0), minutes: 90,
      capacity: 20, seatsLeft: 4, listPriceCents: 0
    },
    {
      n: 31, ...scoutedPaid("eventbrite"), merchant: "Yes And Annex", title: "Improv Drop-In",
      description: "Two hours of scene work for people who have never done improv.",
      category: "comedy", tags: ["beginner friendly"],
      neighborhood: "Chelsea", address: "208 W 23rd St, New York", startsAt: at(-3, 19, 0), minutes: 120,
      capacity: 16, seatsLeft: 5, listPriceCents: 3000
    },
    {
      n: 32, ...partner, merchant: "Slow Burn Pilates", title: "Morning Mat Pilates",
      description: "A brisk forty-five minutes on the mat.",
      category: "fitness", tags: ["all levels"],
      neighborhood: "Flatiron", address: "15 W 21st St, New York", startsAt: at(-2, 8, 0), minutes: 45,
      capacity: 14, seatsLeft: 6, listPriceCents: 3200
    }
  ]
}

const emptyBooking = (mode: BookingInfo["mode"]): BookingInfo => ({
  mode,
  outcome: null,
  browserSessionId: null,
  watchUrl: null,
  replayUrl: null,
  confirmationCode: null,
  summary: null,
  screenshotPath: null,
  steps: []
})

interface OrderSpec {
  readonly n: number
  readonly listing: Listing
  readonly status: OrderStatus
  readonly createdAt: number
  readonly booking: BookingInfo | null
  readonly failureReason: string | null
  readonly watchId?: WatchId
}

const toOrder = (spec: OrderSpec): Order => ({
  id: orderIdOf(spec.n),
  memberId: FIXTURE_MEMBER_ID,
  listingId: spec.listing.id,
  watchId: spec.watchId ?? null,
  quantity: 1,
  status: spec.status,
  holdExpiresAt: DateTime.makeUnsafe(spec.createdAt + FIXTURE_HOLD_MINUTES * 60_000),
  amountCents: spec.listing.openSeatPriceCents,
  pointsPrice: spec.listing.pointsPrice,
  checkoutSessionId: spec.status === "expired" || spec.status === "cancelled" ? null : `cs_fixture_${spec.n}`,
  checkoutPaymentId: spec.booking === null ? null : `pay_fixture_${spec.n}`,
  booking: spec.booking,
  failureReason: spec.failureReason,
  createdAt: DateTime.makeUnsafe(spec.createdAt),
  updatedAt: DateTime.makeUnsafe(spec.createdAt + 3 * 60_000)
})

interface ActivitySpec {
  readonly minutesAgo: number
  readonly kind: ActivityKind
  readonly message: string
  readonly listingId?: ListingId
  readonly watchId?: WatchId
  readonly orderId?: OrderId
}

/** Pin the sample "now" to late afternoon when the real clock is outside 10:00-18:30. */
const clockOffset = (realNow: number): number => {
  const hour = localHour(realNow, FIXTURE_TIME_ZONE)
  const minutesIntoHour = new Date(realNow).getMinutes()
  if (hour >= 10 && (hour < 18 || (hour === 18 && minutesIntoHour < 30))) return 0
  // Before 4 AM still belongs to "yesterday evening"; pin to that day's afternoon.
  const days = hour < 4 ? -1 : 0
  return DateTime.toEpochMillis(atLocalTime(realNow, FIXTURE_TIME_ZONE, days, 16, 12)) - realNow
}

export const seedState = (): FixtureState => {
  const realNow = Date.now()
  const offset = clockOffset(realNow)
  const now = realNow + offset
  const minutesAgo = (minutes: number): number => now - minutes * 60_000
  const stamp = (minutes: number): DateTime.Utc => DateTime.makeUnsafe(minutesAgo(minutes))

  const listings = listingSpecs(now).map((spec) => toListing(now, spec))
  const byNumber = (n: number): Listing => {
    const found = listings.find((listing) => listing.id === listingIdOf(n))
    if (found === undefined) throw new Error(`fixture listing ${n} is missing`)
    return found
  }

  const weekDay = localWeekDay(now, FIXTURE_TIME_ZONE)
  const daysToSaturday = (6 - weekDay + 7) % 7
  const daysToSunday = (7 - weekDay) % 7

  const comedyWatch: Watch = {
    id: watchIdOf(1),
    memberId: FIXTURE_MEMBER_ID,
    prompt: "Let me know if a comedy show opens up this weekend for under 2,000 points",
    rule: {
      summary: "Comedy this weekend, under 2,000 pts",
      windows: [
        { startsAt: atLocalTime(now, FIXTURE_TIME_ZONE, daysToSaturday, 17), endsAt: atLocalTime(now, FIXTURE_TIME_ZONE, daysToSaturday, 23, 30) },
        { startsAt: atLocalTime(now, FIXTURE_TIME_ZONE, daysToSunday, 17), endsAt: atLocalTime(now, FIXTURE_TIME_ZONE, daysToSunday, 23, 30) }
      ],
      categories: ["comedy"],
      keywords: [],
      neighborhoods: [],
      maxPoints: 2000,
      partySize: 1,
      autoHold: false
    },
    status: "active",
    fulfilledOrderId: null,
    createdAt: stamp(21),
    updatedAt: stamp(21)
  }

  const bookbinding = byNumber(9)
  const wine = byNumber(30)
  const improv = byNumber(31)
  const pilates = byNumber(32)
  const soundBath = byNumber(7)

  const orders: ReadonlyArray<Order> = [
    toOrder({
      n: 1,
      listing: bookbinding,
      status: "confirmed",
      createdAt: minutesAgo(26 * 60),
      failureReason: null,
      booking: {
        ...emptyBooking("dry_run"),
        outcome: "confirmed",
        confirmationCode: "OS-4KD92M",
        summary: "Fold & Thread confirmed 1 seat.",
        steps: [
          { at: stamp(26 * 60 - 1), text: "Sent your booking to Fold & Thread" },
          { at: stamp(26 * 60 - 2), text: "Fold & Thread confirmed 1 seat" }
        ]
      }
    }),
    toOrder({
      n: 2,
      listing: wine,
      status: "confirmed",
      createdAt: minutesAgo(6 * 24 * 60 + 200),
      failureReason: null,
      booking: {
        ...emptyBooking("dry_run"),
        outcome: "dry_run_complete",
        browserSessionId: "sess_fixture_2",
        summary: "Practice run: filled in the RSVP for 1 guest and stopped before the final Register click.",
        screenshotPath: "fixture/natural-wine-101.svg",
        steps: [
          { at: stamp(6 * 24 * 60 + 199), text: "Opened the event page" },
          { at: stamp(6 * 24 * 60 + 198), text: "Chose 1 ticket" },
          { at: stamp(6 * 24 * 60 + 197), text: "Filled in your name and email" },
          { at: stamp(6 * 24 * 60 + 196), text: "Stopped before the final Register click" }
        ]
      }
    }),
    toOrder({
      n: 3,
      listing: improv,
      status: "refunded",
      createdAt: minutesAgo(3 * 24 * 60 + 300),
      failureReason: "The organiser's page showed the session as sold out by the time the agent got there.",
      booking: {
        ...emptyBooking("dry_run"),
        outcome: "failed",
        browserSessionId: "sess_fixture_3",
        summary: "The session sold out on the organiser's site before the booking could be made.",
        steps: [
          { at: stamp(3 * 24 * 60 + 299), text: "Opened the event page" },
          { at: stamp(3 * 24 * 60 + 298), text: "The page says: Sold out" }
        ]
      }
    }),
    toOrder({
      n: 4,
      listing: soundBath,
      status: "expired",
      createdAt: minutesAgo(19 * 60),
      failureReason: null,
      booking: null
    }),
    toOrder({
      n: 5,
      listing: pilates,
      status: "cancelled",
      createdAt: minutesAgo(2 * 24 * 60 + 600),
      failureReason: null,
      booking: null
    })
  ]

  const activitySpecs: ReadonlyArray<ActivitySpec> = [
    { minutesAgo: 52, kind: "scan", message: "Scanning Eventbrite for sessions with open seats near Murray Hill" },
    { minutesAgo: 51, kind: "scan", message: "Eventbrite: found 14 sessions, 3 new" },
    {
      minutesAgo: 44,
      kind: "listing",
      message: "Kiln Theory released 4 seats for Wheel Throwing: Your First Bowl",
      listingId: listingIdOf(1)
    },
    { minutesAgo: 38, kind: "scan", message: "Luma: found 6 sessions, 1 new" },
    {
      minutesAgo: 21,
      kind: "watch",
      message: "Watching for: Comedy this weekend, under 2,000 pts",
      watchId: comedyWatch.id
    },
    {
      minutesAgo: 12,
      kind: "listing",
      message: "Loop & Pile Studio released 5 seats for Tuft Your Own Rug",
      listingId: listingIdOf(2)
    },
    { minutesAgo: 6, kind: "bilt", message: "Read your Bilt profile: 48,210 points, Gold" }
  ]

  const activity: ReadonlyArray<Activity> = activitySpecs.map((spec, index) => ({
    id: activityIdOf(index + 1),
    memberId: FIXTURE_MEMBER_ID,
    kind: spec.kind,
    message: spec.message,
    orderId: spec.orderId ?? null,
    listingId: spec.listingId ?? null,
    watchId: spec.watchId ?? null,
    data: null,
    createdAt: stamp(spec.minutesAgo)
  }))

  return {
    version: STATE_VERSION,
    seededAt: realNow,
    clockOffsetMs: offset,
    member: {
      id: FIXTURE_MEMBER_ID,
      displayName: "Maya Okafor",
      email: "maya@example.com",
      phone: "+1 212 555 0142",
      homeNeighborhood: "Murray Hill",
      interests: ["pottery", "live music", "cooking"],
      createdAt: stamp(9 * 24 * 60),
      updatedAt: stamp(26 * 60)
    },
    bilt: {
      connected: true,
      accessTokenExpiresAt: DateTime.makeUnsafe(now + 11 * 60_000),
      refreshTokenExpiresAt: DateTime.makeUnsafe(now + 4 * 24 * 3_600_000),
      toolCount: 31
    },
    profile: {
      displayName: "Maya Okafor",
      pointsBalance: 48_210,
      statusTier: "Gold",
      biltCashCents: 3500,
      homeNeighborhood: "Murray Hill",
      homeCity: "New York",
      fetchedAt: stamp(6)
    },
    listings,
    orders,
    watches: [comedyWatch],
    activity,
    sources: [
      {
        name: "eventbrite",
        description: "Classes and shows in Manhattan and Brooklyn starting in the next seven days",
        lastScanAt: stamp(51),
        lastFound: 14,
        lastError: null
      },
      {
        name: "luma",
        description: "Free and low-cost community events in New York",
        lastScanAt: stamp(38),
        lastFound: 6,
        lastError: null
      },
      {
        name: "meetup",
        description: "Run clubs, game nights and other recurring meetups near Murray Hill",
        lastScanAt: stamp(96),
        lastFound: null,
        lastError: "String answered 429 (rate limited). It will be tried again on the next scan."
      }
    ],
    bookingRuns: [],
    paidCheckouts: [],
    pendingMatches: [],
    pendingScans: [],
    // Salsa Fundamentals: the organiser's page asks for a login the first time.
    failFirstAttempt: [listingIdOf(11)]
  }
}
