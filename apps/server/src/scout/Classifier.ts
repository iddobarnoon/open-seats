import type { Category } from "@open-seats/domain"

/**
 * Keyword classifier from listing text to the domain `Category`, plus a few
 * searchable tags. Rules are tried in order and the first match wins, so the
 * specific hands-on crafts (tufting, pottery) come before the broad ones
 * (art, craft) and all of them before venue-style categories (social, talk).
 */

interface Rule {
  readonly category: Category
  readonly pattern: RegExp
}

const words = (...alternatives: ReadonlyArray<string>) => new RegExp(`\\b(?:${alternatives.join("|")})\\b`, "i")

const RULES: ReadonlyArray<Rule> = [
  { category: "tufting", pattern: words("tuft(?:ing|ed)?", "rug[- ]making", "rug workshop", "punch[- ]needle") },
  {
    category: "pottery",
    pattern: words(
      "potter(?:y|s)?",
      "ceramics?",
      "wheel[- ]throw(?:ing|n)?",
      "throwing on the wheel",
      "hand[- ]?build(?:ing)?",
      "clay",
      "kiln",
      "porcelain",
      "stoneware",
      "kintsugi"
    )
  },
  {
    category: "craft",
    pattern: words(
      "knit(?:ting)?",
      "crochet",
      "sew(?:ing)?",
      "embroider(?:y|ing)",
      "quilt(?:ing)?",
      "weav(?:e|ing)",
      "macram[eé]",
      "candle[- ]?making",
      "candles?",
      "soap[- ]?making",
      "perfume(?:ry)?",
      "jewel(?:le)?ry",
      "beading",
      "silversmith(?:ing)?",
      "metalsmith(?:ing)?",
      "leather(?:craft|work(?:ing)?)?",
      "wood[- ]?work(?:ing)?",
      "wood[- ]?turning",
      "mosaics?",
      "stained glass",
      "glass[- ]?blowing",
      "neon sign",
      "resin",
      "terrariums?",
      "floral design",
      "flower arrang(?:ing|ement)",
      "ikebana",
      "wreaths?",
      "ornaments?",
      "book[- ]?binding",
      "origami",
      "papier[- ]m[aâ]ch[eé]",
      "upcycl(?:e|ing)",
      "block print(?:ing)?",
      "screen[- ]?print(?:ing)?",
      "stamp carving",
      "felt(?:ing)?",
      "textiles?",
      "fiber art",
      "crafts?",
      "crafting",
      "diy",
      "maker(?:space)?",
      "gingerbread"
    )
  },
  {
    category: "art",
    pattern: words(
      "paint(?:ing)?",
      "sip (?:and|&|n|'n') paint",
      "paint (?:and|&|n|'n') sip",
      "watercolou?rs?",
      "acrylics?",
      "oil painting",
      "draw(?:ing)?",
      "sketch(?:ing)?",
      "figure drawing",
      "life drawing",
      "illustration",
      "calligraphy",
      "gilding",
      "printmaking",
      "collage",
      "sculpt(?:ure|ing)",
      "photography",
      "art class",
      "art studio",
      "art workshop",
      "fine art",
      "visual arts",
      "exhibition",
      "gallery",
      "art opening"
    )
  },
  {
    category: "cooking",
    pattern: words(
      "cook(?:ing|ery)?",
      "culinary",
      "bak(?:e|ing)",
      "pastry",
      "pasta",
      "sushi",
      "dumplings?",
      "ramen",
      "pizza[- ]making",
      "bread",
      "sourdough",
      "cake",
      "cookies?",
      "macarons?",
      "chocolate",
      "cheese",
      "knife skills",
      "mixology",
      "cocktail(?:s| class| making)?",
      "wine tasting",
      "wine class",
      "tasting",
      "wine",
      "sake",
      "whisk(?:e)?y",
      "barista",
      "brewing",
      "matcha",
      "tea ceremony",
      "food & drink",
      "food and drink",
      "supper club"
    )
  },
  {
    category: "dance",
    pattern: words(
      "danc(?:e|ing)",
      "salsa",
      "bachata",
      "ballet",
      "ballroom",
      "tango",
      "hip[- ]?hop",
      "zumba",
      "belly ?dance",
      "5rhythms"
    )
  },
  {
    category: "fitness",
    pattern: words(
      "yoga",
      "acroyoga",
      "pilates",
      "barre",
      "workout",
      "work out",
      "hiit",
      "bootcamp",
      "boot camp",
      "fitness",
      "run(?:ning)? club",
      "running",
      "marathon",
      "5k",
      "10k",
      "cycling",
      "spin class",
      "boxing",
      "kickboxing",
      "jiu[- ]?jitsu",
      "jujutsu",
      "martial arts",
      "climbing",
      "bouldering",
      "gym",
      "open gym",
      "pickleball",
      "hike",
      "hiking",
      "sports?"
    )
  },
  {
    category: "wellness",
    pattern: words(
      "meditation",
      "mindful(?:ness)?",
      "sound bath",
      "sound healing",
      "breathwork",
      "reiki",
      "wellness",
      "healing",
      "somatic",
      "self[- ]care",
      "spa",
      "sauna",
      "cold plunge",
      "tarot",
      "astrology",
      "mental health"
    )
  },
  { category: "comedy", pattern: words("comedy", "stand[- ]?up", "improv", "comedians?", "roast") },
  {
    category: "music",
    pattern: words(
      "concert",
      "live music",
      "jazz",
      "orchestra",
      "symphony",
      "choir",
      "recital",
      "open mic",
      "dj",
      "karaoke",
      "guitar",
      "piano",
      "ukulele",
      "guqin",
      "singing",
      "songwrit(?:ing|er)",
      "music",
      "listening party"
    )
  },
  {
    category: "theater",
    pattern: words(
      "theat(?:er|re)",
      "musical",
      "broadway",
      "play reading",
      "staged reading",
      "opera",
      "cabaret",
      "burlesque",
      "drama",
      "performance",
      "screening",
      "film"
    )
  },
  {
    category: "talk",
    pattern: words(
      "talk",
      "lecture",
      "panel",
      "seminar",
      "speaker series",
      "fireside",
      "book launch",
      "book talk",
      "author",
      "reading",
      "discussion",
      "conversation",
      "conference",
      "summit",
      "symposium",
      "keynote",
      "philosophy",
      "predictions",
      "meetup",
      "hackathon",
      "demo night",
      "101"
    )
  },
  {
    category: "social",
    pattern: words(
      "mixer",
      "networking",
      "happy hour",
      "party",
      "social",
      "speed dating",
      "singles",
      "game night",
      "trivia",
      "board games?",
      "chess",
      "backgammon",
      "book club",
      "club",
      "market",
      "bazaar",
      "pop[- ]?up",
      "festival",
      "fair",
      "celebration",
      "community",
      "volunteer(?:ing)?",
      "giveaway"
    )
  }
]

const firstMatch = (text: string): Category | null => {
  for (const rule of RULES) {
    if (rule.pattern.test(text)) return rule.category
  }
  return null
}

export interface ClassifyInput {
  readonly title: string
  /** Category names and tags the source itself attached, most specific first ("Yoga", "Sports & Fitness"). */
  readonly sourceTags?: ReadonlyArray<string>
  readonly description?: string
}

const firstTagMatch = (tags: ReadonlyArray<string>): Category | null => {
  for (const tag of tags) {
    const category = firstMatch(tag.replace(/[-_]/g, " "))
    if (category !== null) return category
  }
  return null
}

/**
 * The title decides; the source's own tags are the second opinion, most
 * specific first; the description is the last resort (a pottery studio's
 * party is still `social`, but "Hands-on class" with a clay-filled
 * description is `pottery`).
 */
export const classify = (input: ClassifyInput): Category =>
  firstMatch(input.title) ??
    firstTagMatch(input.sourceTags ?? []) ??
    firstMatch(input.description ?? "") ??
    "other"

/** Categories the product leads with: hands-on things you make. */
export const HANDS_ON: ReadonlySet<Category> = new Set<Category>(["pottery", "tufting", "art", "craft", "cooking"])

/** Smaller is shown / expanded first when a scan has more sessions than budget. */
export const categoryRank = (category: Category): number =>
  category === "pottery" || category === "tufting" ? 0 : HANDS_ON.has(category) ? 1 : 2

const TAG_RULES: ReadonlyArray<readonly [tag: string, pattern: RegExp]> = [
  ["beginner-friendly", words("beginners?", "no experience", "first[- ]timers?", "intro(?:duction)? to", "all levels")],
  ["date-night", words("date night", "couples?")],
  ["byob", words("byob", "sip")],
  ["kids", words("kids?", "children", "toddlers?", "family", "families", "ages? \\d+\\s*(?:-|to|–)\\s*\\d+")],
  ["holiday", words("holiday", "christmas", "hanukkah", "ornaments?", "gingerbread", "wreath", "new year'?s?")],
  ["wheel-throwing", words("wheel[- ]throw(?:ing|n)?", "pottery wheel", "on the wheel")],
  ["hand-building", words("hand[- ]?build(?:ing)?")],
  ["21+", words("21\\+", "21 and (?:older|over)")]
]

const cleanTag = (tag: string) =>
  tag.toLowerCase().replace(/&amp;/g, "&").replace(/[^a-z0-9+&' -]/g, " ").replace(/\s+/g, " ").trim()

/**
 * A few words to search and filter by: what the text reveals (beginner-friendly,
 * byob, kids ...) followed by the source's own tags, lower-cased, without
 * duplicates, at most `max`.
 */
export const tagsFor = (
  input: ClassifyInput & { readonly extra?: ReadonlyArray<string> },
  max = 6
): ReadonlyArray<string> => {
  const text = `${input.title} ${input.description ?? ""}`
  const found = TAG_RULES.filter(([, pattern]) => pattern.test(text)).map(([tag]) => tag)
  const all = [...(input.extra ?? []), ...found, ...(input.sourceTags ?? [])]
    .map(cleanTag)
    .filter((tag) => tag.length >= 2 && tag.length <= 32)
  return [...new Set(all)].slice(0, max)
}
