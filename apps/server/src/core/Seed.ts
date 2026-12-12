import { DateTime, Option } from "effect"
import type { Category, ListingDraft } from "@open-seats/domain"

/**
 * Demo partner listings, generated relative to the clock so the feed is never
 * empty on a fresh database. Every merchant here is invented.
 *
 * The demo sentence is "free Thursday night, pottery or tufting, between 5 and
 * 9", said on any day of the week, so a pottery session and a tufting session
 * start between 5pm and 9pm local time on each of the next `seedEvenings`
 * evenings. The rest are a mix of categories over the next three days.
 */

interface SessionTemplate {
  readonly slug: string
  readonly merchantName: string
  readonly title: string
  readonly description: string
  readonly category: Category
  readonly tags: ReadonlyArray<string>
  readonly neighborhood: string
  readonly address: string
  /** Local start time in the app's time zone. */
  readonly hour: number
  readonly minute: number
  readonly durationMinutes: number
  readonly capacity: number
  readonly seatsLeft: number
  readonly listPriceCents: number
}

/** How many evenings ahead get a pottery and a tufting session. Seven covers every weekday. */
export const seedEvenings = 7

/** Sessions closer than this to "now" are not seeded: nobody could get there. */
const minimumLeadMinutes = 120

const potteryEvenings: ReadonlyArray<SessionTemplate> = [
  {
    slug: "kiln-and-clay-wheel",
    merchantName: "Kiln & Clay Collective",
    title: "Evening Wheel Throwing",
    description:
      "Two hours at the pottery wheel with an instructor. Throw two pieces, pick your glaze, and collect them fired in two weeks. Beginners welcome; aprons provided.",
    category: "pottery",
    tags: ["pottery", "wheel throwing", "ceramics", "beginner friendly", "evening"],
    neighborhood: "Williamsburg",
    address: "214 Wythe Ave, Brooklyn, NY",
    hour: 18,
    minute: 30,
    durationMinutes: 120,
    capacity: 10,
    seatsLeft: 4,
    listPriceCents: 8500
  },
  {
    slug: "mudlark-hand-building",
    merchantName: "Mudlark Pottery Studio",
    title: "Hand-Building Night: Mugs & Planters",
    description:
      "Build a mug or a planter from slabs and coils, no wheel needed. Clay, tools, glazing and firing are included. A relaxed pottery class for first-timers.",
    category: "pottery",
    tags: ["pottery", "hand-building", "ceramics", "mugs", "evening"],
    neighborhood: "Lower East Side",
    address: "88 Orchard St, New York, NY",
    hour: 18,
    minute: 0,
    durationMinutes: 120,
    capacity: 12,
    seatsLeft: 7,
    listPriceCents: 7500
  },
  {
    slug: "slow-wheel-date-night",
    merchantName: "Slow Wheel Ceramics",
    title: "Pottery Wheel Date Night",
    description:
      "Share a wheel or take one each. A guided evening on the pottery wheel with a glass of something and a playlist. Two finished pieces per person.",
    category: "pottery",
    tags: ["pottery", "wheel throwing", "ceramics", "date night", "evening"],
    neighborhood: "Gowanus",
    address: "301 Bond St, Brooklyn, NY",
    hour: 19,
    minute: 0,
    durationMinutes: 105,
    capacity: 8,
    seatsLeft: 2,
    listPriceCents: 9000
  }
]

const tuftingEvenings: ReadonlyArray<SessionTemplate> = [
  {
    slug: "loop-and-pile-rug",
    merchantName: "Loop & Pile Tufting Lab",
    title: "Rug Tufting Workshop: Make a 2x2 Rug",
    description:
      "Sketch a design, load the tufting gun and leave with your own 2x2 ft rug. Yarn, frame, backing and finishing are all included.",
    category: "tufting",
    tags: ["tufting", "rug making", "textiles", "craft", "evening"],
    neighborhood: "Bushwick",
    address: "56 Bogart St, Brooklyn, NY",
    hour: 17,
    minute: 30,
    durationMinutes: 180,
    capacity: 8,
    seatsLeft: 3,
    listPriceCents: 12000
  },
  {
    slug: "tuft-luck-intro",
    merchantName: "Tuft Luck Studio",
    title: "Intro to Tufting: Coasters & Wall Art",
    description:
      "Learn the tufting gun on a small frame and take home a set of coasters or a wall piece. A good first tufting class; every colour of yarn you can think of.",
    category: "tufting",
    tags: ["tufting", "textiles", "wall art", "beginner friendly", "evening"],
    neighborhood: "Greenpoint",
    address: "140 Franklin St, Brooklyn, NY",
    hour: 18,
    minute: 30,
    durationMinutes: 120,
    capacity: 10,
    seatsLeft: 6,
    listPriceCents: 9500
  },
  {
    slug: "yarn-yard-after-dark",
    merchantName: "The Yarn Yard",
    title: "Tufting After Dark",
    description:
      "A late tufting session with music on. Bring a design or pick one of ours and tuft a 16-inch piece to hang or stand on.",
    category: "tufting",
    tags: ["tufting", "rug making", "textiles", "evening"],
    neighborhood: "Chelsea",
    address: "245 W 24th St, New York, NY",
    hour: 19,
    minute: 0,
    durationMinutes: 120,
    capacity: 6,
    seatsLeft: 2,
    listPriceCents: 11000
  }
]

/** Each one is placed on its next local start time, plus `extraDays`. */
const mixed: ReadonlyArray<SessionTemplate & { readonly extraDays: number }> = [
  {
    slug: "brick-basement-late-show",
    merchantName: "The Brick Basement",
    title: "Late Show: New Material Night",
    description:
      "Seven comics try out new material in a sixty-seat basement room. Two-drink minimum is waived for Open Seats.",
    category: "comedy",
    tags: ["comedy", "stand-up", "late show"],
    neighborhood: "East Village",
    address: "97 E 7th St, New York, NY",
    hour: 21,
    minute: 30,
    durationMinutes: 90,
    capacity: 60,
    seatsLeft: 22,
    listPriceCents: 2500,
    extraDays: 0
  },
  {
    slug: "borough-flow-sunrise",
    merchantName: "Borough Flow Yoga",
    title: "Sunrise Vinyasa Flow",
    description: "A sixty-minute all-levels vinyasa class to start the day. Mats and towels provided.",
    category: "fitness",
    tags: ["yoga", "vinyasa", "morning", "all levels"],
    neighborhood: "Park Slope",
    address: "412 5th Ave, Brooklyn, NY",
    hour: 7,
    minute: 30,
    durationMinutes: 60,
    capacity: 24,
    seatsLeft: 15,
    listPriceCents: 2800,
    extraDays: 0
  },
  {
    slug: "saffron-table-pasta",
    merchantName: "Saffron Table Cooking School",
    title: "Handmade Pasta Night",
    description:
      "Roll, cut and fill fresh pasta, then sit down to eat what you made with the rest of the class. Wine included.",
    category: "cooking",
    tags: ["cooking", "pasta", "italian", "dinner"],
    neighborhood: "East Village",
    address: "331 E 9th St, New York, NY",
    hour: 19,
    minute: 0,
    durationMinutes: 150,
    capacity: 14,
    seatsLeft: 5,
    listPriceCents: 11500,
    extraDays: 1
  },
  {
    slug: "blue-hour-jazz-trio",
    merchantName: "Blue Hour Listening Room",
    title: "Jazz Trio: Standards & Originals",
    description: "A piano trio plays two sets in a forty-seat listening room. Doors half an hour before the first set.",
    category: "music",
    tags: ["jazz", "live music", "listening room"],
    neighborhood: "Harlem",
    address: "2271 Adam Clayton Powell Jr Blvd, New York, NY",
    hour: 20,
    minute: 0,
    durationMinutes: 120,
    capacity: 40,
    seatsLeft: 12,
    listPriceCents: 3500,
    extraDays: 1
  },
  {
    slug: "paso-salsa-social",
    merchantName: "Paso Dance Studio",
    title: "Beginner Salsa Class & Social",
    description: "One hour of salsa basics, then the floor opens for a social. No partner needed.",
    category: "dance",
    tags: ["salsa", "dance", "social", "beginner friendly"],
    neighborhood: "Astoria",
    address: "30-18 Steinway St, Queens, NY",
    hour: 19,
    minute: 30,
    durationMinutes: 120,
    capacity: 30,
    seatsLeft: 18,
    listPriceCents: 3000,
    extraDays: 2
  },
  {
    slug: "lantern-street-figure-drawing",
    merchantName: "Lantern Street Atelier",
    title: "Figure Drawing with a Live Model",
    description:
      "Three hours of short and long poses with a live model. Easels and drawing boards provided; bring your own paper and charcoal or buy them at the door.",
    category: "art",
    tags: ["drawing", "figure drawing", "art", "afternoon"],
    neighborhood: "DUMBO",
    address: "68 Jay St, Brooklyn, NY",
    hour: 14,
    minute: 0,
    durationMinutes: 180,
    capacity: 20,
    seatsLeft: 9,
    listPriceCents: 4000,
    extraDays: 2
  }
]

const toDraft = (template: SessionTemplate, startsAt: DateTime.Zoned): ListingDraft => ({
  source: "partner",
  sourceName: "partner",
  // Stable for one session, so seeding twice updates the row instead of duplicating it.
  sourceKey: `seed:${template.slug}:${DateTime.formatIsoDate(startsAt)}`,
  sourceUrl: null,
  bookingUrl: null,
  bookingKind: "partner_direct",
  merchantName: template.merchantName,
  title: template.title,
  description: template.description,
  category: template.category,
  tags: template.tags,
  imageUrl: null,
  neighborhood: template.neighborhood,
  address: template.address,
  startsAt: DateTime.toUtc(startsAt),
  endsAt: DateTime.toUtc(DateTime.add(startsAt, { minutes: template.durationMinutes })),
  capacity: template.capacity,
  seatsLeft: template.seatsLeft,
  listPriceCents: template.listPriceCents
})

/**
 * The demo listings for a database that has no upcoming partner listings.
 * `timeZone` is the IANA zone the local start times are in; an unknown zone
 * falls back to UTC.
 */
export const seedDrafts = (now: DateTime.Utc, timeZone: string): Array<ListingDraft> => {
  const localNow = Option.getOrElse(
    DateTime.setZoneNamed(now, timeZone),
    () => DateTime.setZone(now, DateTime.zoneMakeOffset(0))
  )
  const earliest = DateTime.toEpochMillis(now) + minimumLeadMinutes * 60_000
  const startOn = (template: SessionTemplate, dayOffset: number): DateTime.Zoned =>
    DateTime.setParts(DateTime.add(localNow, { days: dayOffset }), {
      hour: template.hour,
      minute: template.minute,
      second: 0,
      millisecond: 0
    })
  const farEnough = (startsAt: DateTime.Zoned): boolean => DateTime.toEpochMillis(startsAt) >= earliest

  const drafts: Array<ListingDraft> = []

  // Pottery and tufting on each of the next evenings, rotating through the studios.
  let evenings = 0
  for (let dayOffset = 0; evenings < seedEvenings && dayOffset <= seedEvenings + 1; dayOffset++) {
    const pottery = potteryEvenings[evenings % potteryEvenings.length]
    const tufting = tuftingEvenings[evenings % tuftingEvenings.length]
    if (pottery === undefined || tufting === undefined) break
    const potteryStart = startOn(pottery, dayOffset)
    const tuftingStart = startOn(tufting, dayOffset)
    if (!farEnough(potteryStart) || !farEnough(tuftingStart)) continue
    drafts.push(toDraft(pottery, potteryStart), toDraft(tufting, tuftingStart))
    evenings++
  }

  for (const template of mixed) {
    const today = startOn(template, 0)
    const firstDay = farEnough(today) ? 0 : 1
    drafts.push(toDraft(template, startOn(template, firstDay + template.extraDays)))
  }

  return drafts
}
