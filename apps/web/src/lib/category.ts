import type { Category } from "../api/types.ts"

export const categoryLabels: Record<Category, string> = {
  pottery: "Pottery",
  tufting: "Tufting",
  art: "Art",
  craft: "Craft",
  cooking: "Cooking",
  fitness: "Fitness",
  dance: "Dance",
  music: "Music",
  comedy: "Comedy",
  theater: "Theater",
  wellness: "Wellness",
  social: "Social",
  talk: "Talks",
  other: "Other"
}

export const categoryOrder: ReadonlyArray<Category> = [
  "pottery",
  "tufting",
  "art",
  "craft",
  "cooking",
  "fitness",
  "dance",
  "music",
  "comedy",
  "theater",
  "wellness",
  "social",
  "talk",
  "other"
]

export const categoryLabel = (category: Category): string => categoryLabels[category]

/** "eventbrite" -> "Eventbrite"; used for the source badge and explanation. */
export const sourceLabel = (sourceName: string): string => {
  const known: Record<string, string> = {
    eventbrite: "Eventbrite",
    luma: "Luma",
    meetup: "Meetup",
    partiful: "Partiful",
    googlemaps: "Google Maps",
    partner: "Open Seats partner"
  }
  const key = sourceName.trim().toLowerCase()
  const label = known[key]
  if (label !== undefined) return label
  return sourceName
    .split(/[\s_-]+/)
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}
