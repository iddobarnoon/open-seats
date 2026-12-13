import type { MemberPreferences } from "@open-seats/domain"
import type { Category, Listing } from "../api/types.ts"
import { formatWeekday, localHour, toMillis } from "./time.ts"

const photos: Partial<Record<Category, string>> = {
  cooking: "ramen", social: "supper", fitness: "pilates", music: "gig", talk: "bookstore", wellness: "sauna"
}

export function listingImage(listing: Listing) {
  const photo = photos[listing.category]
  return listing.imageUrl ?? (photo ? `/img/${photo}.webp` : null)
}

/**
 * The photo for a listing on the Book an Experience page: only its own scraped photo.
 * Listings without one show a plain gray box. The stock category photos looked random,
 * and the live version fills these in with photos pulled from the web.
 */
export function coverImage(listing: Listing): string | null {
  return listing.imageUrl ?? null
}

export { matchesInterests } from "@open-seats/domain/Discovery"

type Session = Pick<Listing, "category" | "title" | "tags" | "description" | "startsAt" | "seatsLeft" | "openSeatPriceCents">

export function fitsSchedule(listing: Session, prefs: MemberPreferences, zone: string) {
  const ms = toMillis(listing.startsAt)
  const hour = localHour(ms, zone)
  const slot = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : hour < 20 ? "Evening" : "Late"
  return (prefs.availability.length === 0 || prefs.availability.includes(formatWeekday(ms, zone) + "-" + slot)) &&
    (listing.seatsLeft === null || listing.seatsLeft >= prefs.partySize) &&
    (prefs.budgetDollars === null || listing.openSeatPriceCents <= prefs.budgetDollars * 100)
}

export type Coordinates = readonly [number, number]
// Approximate neighborhood centers. The catalog supplies neighborhood names, not venue coordinates.
const centers: Record<string, Coordinates> = {
  "new york": [40.7359,-73.9911], "union square": [40.7359,-73.9911], "hudson yards": [40.754,-74.002],
  "east village": [40.7265,-73.9815], "lower east side": [40.715,-73.984], "park slope": [40.672,-73.978],
  williamsburg: [40.714,-73.958], gowanus: [40.674,-73.99], bushwick: [40.696,-73.918],
  greenpoint: [40.73,-73.954], chelsea: [40.746,-74.001], harlem: [40.812,-73.946], astoria: [40.764,-73.923],
  dumbo: [40.703,-73.989], "fort greene": [40.689,-73.975], "clinton hill": [40.689,-73.966],
  chinatown: [40.715,-73.997], "murray hill": [40.748,-73.976], midtown: [40.755,-73.984], soho: [40.723,-74.002],
  flatiron: [40.7411,-73.9897], gramercy: [40.7368,-73.9845], "hell's kitchen": [40.7638,-73.9918], "kips bay": [40.7423,-73.9801],
  nomad: [40.7448,-73.9877], nolita: [40.7230,-73.9955], "west village": [40.7358,-74.0036], "brooklyn heights": [40.6959,-73.9956],
  "downtown brooklyn": [40.6928,-73.9903], "boerum hill": [40.6849,-73.9844], tribeca: [40.7163,-74.0086], "upper west side": [40.787,-73.9754],
  "east williamsburg": [40.714,-73.935], "prospect heights": [40.677,-73.969],
  "prospect lefferts gardens": [40.659,-73.953], ridgewood: [40.701,-73.905],
  "lower manhattan": [40.710,-74.008], "midtown east": [40.754,-73.969], "midtown west": [40.762,-73.988],
  "upper east side": [40.7736,-73.9566], "long island city": [40.7447,-73.9485], "crown heights": [40.6694,-73.9422], "bed-stuy": [40.6872,-73.9418]
}

export function coordsFor(neighborhood: string): Coordinates | null {
  return centers[neighborhood.toLowerCase().trim()] ?? null
}

export function milesFrom(origin: string | Coordinates, neighborhood: string) {
  const destination = neighborhood.toLowerCase().trim()
  if (typeof origin === "string" && origin.toLowerCase().trim() === destination) return 0
  const start = typeof origin === "string" ? centers[origin.toLowerCase().trim()] : origin
  const end = centers[destination]
  if (!start || !end) return Infinity
  return Math.hypot((start[0] - end[0]) * 69, (start[1] - end[1]) * 52.3)
}

/* Text search over listings. Every word typed must start a word in the title, studio, neighborhood,
   category or tags ("pot" finds Pottery; "hi" does not find "tufting" through "this" in a description).
   Words of four letters or more may also start a word in the description. */
const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

export const matchesSearch = (listing: Listing, query: string): boolean => {
  const asked = wordsOf(query)
  if (asked.length === 0) return true
  const names = wordsOf(`${listing.title} ${listing.merchantName} ${listing.neighborhood} ${listing.category} ${listing.tags.join(" ")}`)
  const detail = wordsOf(listing.description)
  return asked.every(word => names.some(name => name.startsWith(word)) || (word.length >= 4 && detail.some(d => d.startsWith(word))))
}
