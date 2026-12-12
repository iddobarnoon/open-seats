import { Option } from "effect"

/**
 * Venue address -> human neighbourhood name for the five boroughs.
 *
 * The main path is a ZIP -> neighbourhood table. A ZIP code can straddle two
 * or three neighbourhoods (10013 is Tribeca, Chinatown and part of SoHo); the
 * table names the one most people would use for it. For addresses without a
 * ZIP there are two weaker fallbacks: a Manhattan street-grid rule for numbered
 * streets, and the borough itself.
 */

export type Borough = "Manhattan" | "Brooklyn" | "Queens" | "Bronx" | "Staten Island"

export interface Place {
  readonly neighborhood: string
  readonly borough: Borough
}

const MANHATTAN: { readonly [zip: string]: string } = {
  "10001": "Chelsea",
  "10002": "Lower East Side",
  "10003": "East Village",
  "10004": "Financial District",
  "10005": "Financial District",
  "10006": "Financial District",
  "10007": "Tribeca",
  "10009": "East Village",
  "10010": "Flatiron",
  "10011": "Chelsea",
  "10012": "SoHo",
  "10013": "Tribeca",
  "10014": "West Village",
  "10016": "Murray Hill",
  "10017": "Midtown East",
  "10018": "Midtown",
  "10019": "Midtown West",
  "10020": "Midtown",
  "10021": "Upper East Side",
  "10022": "Midtown East",
  "10023": "Upper West Side",
  "10024": "Upper West Side",
  "10025": "Upper West Side",
  "10026": "Harlem",
  "10027": "Harlem",
  "10028": "Upper East Side",
  "10029": "East Harlem",
  "10030": "Harlem",
  "10031": "Hamilton Heights",
  "10032": "Washington Heights",
  "10033": "Washington Heights",
  "10034": "Inwood",
  "10035": "East Harlem",
  "10036": "Midtown",
  "10037": "Harlem",
  "10038": "Financial District",
  "10039": "Harlem",
  "10040": "Washington Heights",
  "10044": "Roosevelt Island",
  "10065": "Upper East Side",
  "10069": "Upper West Side",
  "10075": "Upper East Side",
  "10128": "Upper East Side",
  "10280": "Battery Park City",
  "10281": "Battery Park City",
  "10282": "Battery Park City"
}

const BRONX: { readonly [zip: string]: string } = {
  "10451": "South Bronx",
  "10452": "Highbridge",
  "10453": "Morris Heights",
  "10454": "Mott Haven",
  "10455": "Mott Haven",
  "10456": "Morrisania",
  "10457": "Tremont",
  "10458": "Fordham",
  "10459": "Longwood",
  "10460": "West Farms",
  "10461": "Morris Park",
  "10462": "Parkchester",
  "10463": "Kingsbridge",
  "10464": "City Island",
  "10465": "Throgs Neck",
  "10466": "Wakefield",
  "10467": "Norwood",
  "10468": "Fordham",
  "10469": "Williamsbridge",
  "10470": "Woodlawn",
  "10471": "Riverdale",
  "10472": "Soundview",
  "10473": "Soundview",
  "10474": "Hunts Point",
  "10475": "Co-op City"
}

const STATEN_ISLAND: { readonly [zip: string]: string } = {
  "10301": "St. George",
  "10302": "Port Richmond",
  "10303": "Mariners Harbor",
  "10304": "Stapleton",
  "10305": "Rosebank",
  "10306": "New Dorp",
  "10307": "Tottenville",
  "10308": "Great Kills",
  "10309": "Charleston",
  "10310": "West Brighton",
  "10312": "Eltingville",
  "10314": "Willowbrook"
}

const BROOKLYN: { readonly [zip: string]: string } = {
  "11201": "Downtown Brooklyn",
  "11203": "East Flatbush",
  "11204": "Bensonhurst",
  "11205": "Clinton Hill",
  "11206": "East Williamsburg",
  "11207": "East New York",
  "11208": "East New York",
  "11209": "Bay Ridge",
  "11210": "Flatbush",
  "11211": "Williamsburg",
  "11212": "Brownsville",
  "11213": "Crown Heights",
  "11214": "Bensonhurst",
  "11215": "Park Slope",
  "11216": "Bedford-Stuyvesant",
  "11217": "Boerum Hill",
  "11218": "Kensington",
  "11219": "Borough Park",
  "11220": "Sunset Park",
  "11221": "Bushwick",
  "11222": "Greenpoint",
  "11223": "Gravesend",
  "11224": "Coney Island",
  "11225": "Prospect Lefferts Gardens",
  "11226": "Flatbush",
  "11228": "Dyker Heights",
  "11229": "Sheepshead Bay",
  "11230": "Midwood",
  "11231": "Carroll Gardens",
  "11232": "Sunset Park",
  "11233": "Bedford-Stuyvesant",
  "11234": "Marine Park",
  "11235": "Brighton Beach",
  "11236": "Canarsie",
  "11237": "Bushwick",
  "11238": "Prospect Heights",
  "11239": "East New York",
  "11249": "Williamsburg",
  "11251": "Brooklyn Navy Yard"
}

const QUEENS: { readonly [zip: string]: string } = {
  "11004": "Glen Oaks",
  "11005": "Glen Oaks",
  "11101": "Long Island City",
  "11102": "Astoria",
  "11103": "Astoria",
  "11104": "Sunnyside",
  "11105": "Astoria",
  "11106": "Astoria",
  "11109": "Long Island City",
  "11354": "Flushing",
  "11355": "Flushing",
  "11356": "College Point",
  "11357": "Whitestone",
  "11358": "Flushing",
  "11360": "Bayside",
  "11361": "Bayside",
  "11362": "Little Neck",
  "11363": "Douglaston",
  "11364": "Oakland Gardens",
  "11365": "Fresh Meadows",
  "11366": "Fresh Meadows",
  "11367": "Kew Gardens Hills",
  "11368": "Corona",
  "11369": "East Elmhurst",
  "11370": "East Elmhurst",
  "11372": "Jackson Heights",
  "11373": "Elmhurst",
  "11374": "Rego Park",
  "11375": "Forest Hills",
  "11377": "Woodside",
  "11378": "Maspeth",
  "11379": "Middle Village",
  "11385": "Ridgewood",
  "11411": "Cambria Heights",
  "11412": "St. Albans",
  "11413": "Springfield Gardens",
  "11414": "Howard Beach",
  "11415": "Kew Gardens",
  "11416": "Ozone Park",
  "11417": "Ozone Park",
  "11418": "Richmond Hill",
  "11419": "Richmond Hill",
  "11420": "South Ozone Park",
  "11421": "Woodhaven",
  "11422": "Rosedale",
  "11423": "Hollis",
  "11426": "Bellerose",
  "11427": "Queens Village",
  "11428": "Queens Village",
  "11429": "Queens Village",
  "11432": "Jamaica",
  "11433": "Jamaica",
  "11434": "Jamaica",
  "11435": "Jamaica",
  "11436": "Jamaica",
  "11691": "Far Rockaway",
  "11692": "Arverne",
  "11693": "Rockaway Beach",
  "11694": "Rockaway Park",
  "11697": "Breezy Point"
}

/** The borough a ZIP code is in, or `None` when it is outside New York City. */
export const boroughOfZip = (zip: string): Option.Option<Borough> => {
  const code = zip.trim().slice(0, 5)
  if (!/^\d{5}$/.test(code)) return Option.none()
  if (code in QUEENS) return Option.some("Queens")
  const prefix = code.slice(0, 3)
  if (prefix === "100" || prefix === "101" || prefix === "102") return Option.some("Manhattan")
  if (prefix === "103") return Option.some("Staten Island")
  if (prefix === "104") return Option.some("Bronx")
  if (prefix === "112") return Option.some("Brooklyn")
  if (prefix === "111" || prefix === "113" || prefix === "114" || prefix === "116") return Option.some("Queens")
  return Option.none()
}

/** The neighbourhood of a New York City ZIP code; the borough name for a ZIP the table does not list. */
export const placeFromZip = (zip: string): Option.Option<Place> => {
  const code = zip.trim().slice(0, 5)
  return Option.map(boroughOfZip(code), (borough) => {
    const table = borough === "Manhattan"
      ? MANHATTAN
      : borough === "Brooklyn"
      ? BROOKLYN
      : borough === "Queens"
      ? QUEENS
      : borough === "Bronx"
      ? BRONX
      : STATEN_ISLAND
    return { neighborhood: table[code] ?? borough, borough }
  })
}

/** The first five-digit ZIP in an address line that follows a state ("..., NY 10013, USA"), if any. */
export const zipInAddress = (address: string): Option.Option<string> => {
  const match = /\b(?:NY|New York)\s+(\d{5})(?:-\d{4})?\b/i.exec(address) ?? /\b(\d{5})(?:-\d{4})?\s*(?:,\s*(?:USA|US|United States))?\s*$/i.exec(address)
  return match?.[1] === undefined ? Option.none() : Option.some(match[1])
}

/**
 * Postal "cities" inside New York City. Queens addresses use the neighbourhood
 * as the city ("Long Island City, NY"), which doubles as the neighbourhood name.
 */
const CITIES: { readonly [city: string]: Place } = {
  "new york": { neighborhood: "Manhattan", borough: "Manhattan" },
  "new york city": { neighborhood: "Manhattan", borough: "Manhattan" },
  "manhattan": { neighborhood: "Manhattan", borough: "Manhattan" },
  "nyc": { neighborhood: "Manhattan", borough: "Manhattan" },
  "brooklyn": { neighborhood: "Brooklyn", borough: "Brooklyn" },
  "kings county": { neighborhood: "Brooklyn", borough: "Brooklyn" },
  "queens": { neighborhood: "Queens", borough: "Queens" },
  "queens county": { neighborhood: "Queens", borough: "Queens" },
  "bronx": { neighborhood: "Bronx", borough: "Bronx" },
  "the bronx": { neighborhood: "Bronx", borough: "Bronx" },
  "bronx county": { neighborhood: "Bronx", borough: "Bronx" },
  "staten island": { neighborhood: "Staten Island", borough: "Staten Island" },
  "richmond county": { neighborhood: "Staten Island", borough: "Staten Island" },
  "long island city": { neighborhood: "Long Island City", borough: "Queens" },
  "astoria": { neighborhood: "Astoria", borough: "Queens" },
  "sunnyside": { neighborhood: "Sunnyside", borough: "Queens" },
  "woodside": { neighborhood: "Woodside", borough: "Queens" },
  "jackson heights": { neighborhood: "Jackson Heights", borough: "Queens" },
  "elmhurst": { neighborhood: "Elmhurst", borough: "Queens" },
  "corona": { neighborhood: "Corona", borough: "Queens" },
  "flushing": { neighborhood: "Flushing", borough: "Queens" },
  "forest hills": { neighborhood: "Forest Hills", borough: "Queens" },
  "rego park": { neighborhood: "Rego Park", borough: "Queens" },
  "ridgewood": { neighborhood: "Ridgewood", borough: "Queens" },
  "maspeth": { neighborhood: "Maspeth", borough: "Queens" },
  "middle village": { neighborhood: "Middle Village", borough: "Queens" },
  "jamaica": { neighborhood: "Jamaica", borough: "Queens" },
  "bayside": { neighborhood: "Bayside", borough: "Queens" },
  "kew gardens": { neighborhood: "Kew Gardens", borough: "Queens" },
  "richmond hill": { neighborhood: "Richmond Hill", borough: "Queens" },
  "ozone park": { neighborhood: "Ozone Park", borough: "Queens" },
  "far rockaway": { neighborhood: "Far Rockaway", borough: "Queens" },
  "rockaway park": { neighborhood: "Rockaway Park", borough: "Queens" },
  "rockaway beach": { neighborhood: "Rockaway Beach", borough: "Queens" },
  "college point": { neighborhood: "College Point", borough: "Queens" },
  "whitestone": { neighborhood: "Whitestone", borough: "Queens" },
  "fresh meadows": { neighborhood: "Fresh Meadows", borough: "Queens" },
  "woodhaven": { neighborhood: "Woodhaven", borough: "Queens" },
  "howard beach": { neighborhood: "Howard Beach", borough: "Queens" },
  "east elmhurst": { neighborhood: "East Elmhurst", borough: "Queens" },
  "glendale": { neighborhood: "Glendale", borough: "Queens" }
}

/** The place a postal city inside New York City stands for ("Brooklyn", "Long Island City"), else `None`. */
export const placeFromCity = (city: string): Option.Option<Place> => {
  const place = CITIES[city.trim().toLowerCase()]
  return place === undefined ? Option.none() : Option.some(place)
}

/**
 * Manhattan's street grid: the neighbourhood of an address on a numbered
 * street ("336 W 37th St", "214 East 9th Street"). Avenue and named-street
 * addresses are not resolved.
 */
export const manhattanGridNeighborhood = (street: string): Option.Option<string> => {
  const match = /\b(e|east|w|west)\.?\s+(\d{1,3})(?:st|nd|rd|th)?\s+(?:st|street)\b/i.exec(street)
  if (match === null) return Option.none()
  const east = (match[1] ?? "").toLowerCase().startsWith("e")
  const number = Number(match[2])
  if (!Number.isInteger(number) || number < 1 || number > 220) return Option.none()
  if (number < 14) return Option.some(east ? "East Village" : "West Village")
  if (number < 23) return Option.some(east ? "Gramercy" : "Chelsea")
  if (number < 30) return Option.some(east ? "Flatiron" : "Chelsea")
  if (number < 42) return Option.some(east ? "Murray Hill" : "Midtown")
  if (number < 59) return Option.some(east ? "Midtown East" : "Midtown West")
  if (number < 97) return Option.some(east ? "Upper East Side" : "Upper West Side")
  if (number < 111) return Option.some(east ? "East Harlem" : "Upper West Side")
  if (number < 156) return Option.some(east ? "East Harlem" : "Harlem")
  if (number < 191) return Option.some("Washington Heights")
  return Option.some("Inwood")
}

/** Neighbourhood names a listing title may carry: "One Day Wheel Throwing (Williamsburg)". */
const NAMED: ReadonlyArray<string> = [
  "Upper West Side",
  "Upper East Side",
  "Lower East Side",
  "Financial District",
  "Battery Park City",
  "Greenwich Village",
  "West Village",
  "East Village",
  "Hell's Kitchen",
  "Midtown East",
  "Midtown West",
  "Midtown",
  "Murray Hill",
  "Gramercy",
  "Flatiron",
  "NoMad",
  "Chelsea",
  "SoHo",
  "NoHo",
  "Nolita",
  "Tribeca",
  "Chinatown",
  "East Harlem",
  "Harlem",
  "Washington Heights",
  "East Williamsburg",
  "Williamsburg",
  "Greenpoint",
  "Bushwick",
  "Bedford-Stuyvesant",
  "Bed-Stuy",
  "Crown Heights",
  "Prospect Heights",
  "Park Slope",
  "Gowanus",
  "Carroll Gardens",
  "Cobble Hill",
  "Boerum Hill",
  "Brooklyn Heights",
  "Downtown Brooklyn",
  "DUMBO",
  "Fort Greene",
  "Clinton Hill",
  "Red Hook",
  "Sunset Park",
  "Bay Ridge",
  "Long Island City",
  "Astoria",
  "Sunnyside",
  "Ridgewood",
  "Flushing",
  "Forest Hills"
]

/**
 * A neighbourhood named in a listing title, in parentheses or after a dash:
 * "Sip & Spin Pottery Workshop (Greenpoint)", "Wheel Throwing - Financial District".
 */
export const neighborhoodInTitle = (title: string): Option.Option<string> => {
  const tails = [
    ...[...title.matchAll(/\(([^)]+)\)/g)].map((match) => match[1] ?? ""),
    ...title.split(/\s[-–—|@]\s/).slice(1)
  ]
  for (const tail of tails) {
    const lower = tail.toLowerCase()
    const found = NAMED.find((name) => lower.includes(name.toLowerCase()))
    if (found !== undefined) return Option.some(found === "Bed-Stuy" ? "Bedford-Stuyvesant" : found)
  }
  return Option.none()
}

/** Names that say "somewhere in this borough" rather than a neighbourhood. */
const GENERIC: ReadonlySet<string> = new Set([
  "manhattan",
  "brooklyn",
  "queens",
  "bronx",
  "the bronx",
  "staten island",
  "new york",
  "new york city",
  "nyc"
])

export const isSpecificNeighborhood = (name: string): boolean =>
  name.trim().length > 0 && !GENERIC.has(name.trim().toLowerCase())
