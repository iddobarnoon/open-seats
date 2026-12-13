/* Sample inventory for the mockups. Fields follow the handoff doc's Explore card and listing page (Dec 12):
   category, discount, start, neighborhood, title, merchant, points or Free, current vs regular price,
   remaining seats (only when the source gives a count), image (falls back to category artwork), source.
   Starts are hours from now so "Tonight" and "Tomorrow" always have something in them. Names and places are
   made up. */

export const CATEGORIES = [
  "Pottery", "Tufting", "Art", "Craft", "Cooking", "Fitness", "Dance", "Music",
  "Comedy", "Theater", "Wellness", "Social", "Talks", "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Source = "partner" | "scouted";

export type Listing = {
  id: string;
  title: string;
  merchant: string;
  category: Category;
  neighborhood: string;
  address?: string;
  startsIn: number; // hours from now
  price: number; // current price per seat, dollars; 0 = free
  regular?: number; // regular price per seat
  seats?: number; // remaining, when the source discloses it
  capacity?: number; // total, for the seats-left bar (partner releases only)
  released?: number; // minutes since a partner released it
  image?: string;
  label?: string; // what it is, when the category is too broad (mock listings: "Spa", "Tennis")
  slot?: string; // start, for mock listings
  source: Source;
  description: string;
};

export const LISTINGS: Listing[] = [
  {
    id: "wheel-101", title: "Wheel throwing for beginners", merchant: "Kiln & Co.", category: "Pottery",
    neighborhood: "Greenpoint", address: "112 Franklin St, Brooklyn", startsIn: 3.5, price: 42, regular: 70, seats: 3,
    capacity: 12, released: 14, source: "partner",
    description: "Two hours at the wheel with a teacher beside you. Clay, glazes and firing are included; pick up your pieces in two weeks.",
  },
  {
    id: "reformer-9", title: "Reformer, all levels", merchant: "Still Point Pilates", category: "Fitness",
    neighborhood: "Fort Greene", startsIn: 14, price: 22, regular: 38, seats: 2, image: "/img/pilates.webp",
    capacity: 14, released: 40, source: "partner",
    description: "A 50-minute full-body reformer class. Grip socks on the house. Arrive ten minutes early for your first time.",
  },
  {
    id: "late-set", title: "Late set: Mara Quinn trio", merchant: "Third Rail", category: "Music",
    neighborhood: "East Village", startsIn: 5, price: 18, regular: 30, image: "/img/gig.webp", source: "scouted",
    description: "A guitar-led trio playing two sets of new material. Standing room with a few stools at the bar.",
  },
  {
    id: "tuft-rug", title: "Tuft your own mini rug", merchant: "Loop Studio", category: "Tufting",
    neighborhood: "Bushwick", startsIn: 27, price: 65, regular: 95, seats: 4, capacity: 10, released: 25, source: "partner",
    description: "Design and tuft a 12-inch rug with a tufting gun. All yarn and backing provided; you leave with a finished piece.",
  },
  {
    id: "sauna-social", title: "Sauna and cold plunge social", merchant: "Bathhouse Row", category: "Wellness",
    neighborhood: "Williamsburg", startsIn: 52, price: 35, regular: 55, seats: 6, image: "/img/sauna.webp",
    capacity: 16, released: 8, source: "partner",
    description: "Ninety minutes of rounds between the sauna and the plunge, with tea after. Towels and robes included.",
  },
  {
    id: "supper-club", title: "Neighborhood supper club", merchant: "Table Nine", category: "Social",
    neighborhood: "Clinton Hill", startsIn: 28, price: 48, regular: 80, image: "/img/supper.webp", source: "scouted",
    description: "Seven courses at one long table with twenty strangers. BYOB, and the host does the introductions.",
  },
  {
    id: "open-mic", title: "Open mic comedy", merchant: "The Basement", category: "Comedy",
    neighborhood: "Lower East Side", startsIn: 4, price: 0, source: "scouted",
    description: "Ten comics, five minutes each, one very forgiving room. Free with a one-drink minimum.",
  },
  {
    id: "ramen-class", title: "Hand-pulled noodles", merchant: "Kitchen 47", category: "Cooking",
    neighborhood: "Chinatown", startsIn: 50, price: 55, regular: 85, seats: 5, image: "/img/ramen.webp", capacity: 12, released: 55, source: "partner",
    description: "Make dough, pull noodles and build a bowl of shoyu ramen from scratch. You eat what you make.",
  },
  {
    id: "book-talk", title: "Author talk: cities after dark", merchant: "Word on Bedford", category: "Talks",
    neighborhood: "Williamsburg", startsIn: 6, price: 0, image: "/img/bookstore.webp", source: "scouted",
    description: "An hour-long talk and Q&A on the history of nightlife in New York. Seats are first come.",
  },
  {
    id: "salsa", title: "Salsa basics, partner optional", merchant: "Casa Ritmo", category: "Dance",
    neighborhood: "Harlem", startsIn: 30, price: 15, regular: 25, seats: 8, capacity: 24, released: 90, source: "partner",
    description: "An hour of footwork and turns, then social dancing until close. Come alone or bring someone.",
  },
];

/* Points estimate: the doc gives no formula, so this is a stand-in (Bilt-style, 100 points per discounted dollar). */
export const pointsFor = (dollars: number) => Math.round(dollars * 100);

export const discountOf = (l: Listing) => (l.regular && l.price < l.regular ? Math.round((1 - l.price / l.regular) * 100) : 0);

export type Period = "any" | "tonight" | "tomorrow" | "weekend";

/* The doc's windows run on a 4 AM local cutoff; with hour offsets this is a close stand-in. */
export function inPeriod(l: Listing, p: Period, now: Date) {
  if (p === "any") return true;
  const start = new Date(now.getTime() + l.startsIn * 3600e3);
  const cutoff = new Date(now);
  cutoff.setHours(4, 0, 0, 0);
  if (cutoff <= now) cutoff.setDate(cutoff.getDate() + 1);
  if (p === "tonight") return start < cutoff;
  if (p === "tomorrow") return start >= cutoff && start < new Date(cutoff.getTime() + 24 * 3600e3);
  const day = start.getDay();
  return day === 6 || day === 0;
}

export const startOf = (l: Listing, now: Date) => new Date(now.getTime() + l.startsIn * 3600e3);

export function untilStart(l: Listing) {
  const h = l.startsIn;
  if (h < 1) return `in ${Math.round(h * 60)} min`;
  if (h < 24) return `in ${Math.round(h)}h`;
  return `in ${Math.round(h / 24)}d`;
}

export function startLabel(l: Listing, now: Date) {
  const d = startOf(l, now);
  const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const sameDay = d.toDateString() === now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay) return `Today ${t}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow ${t}`;
  return `${d.toLocaleDateString("en-US", { weekday: "short" })} ${t}`;
}

export const listingBy = (id: string) => LISTINGS.find((l) => l.id === id);

/* category artwork for listings without a photo: a quiet tone per category */
export const CATEGORY_TONE: Record<Category, string> = {
  Pottery: "#d9c3a8", Tufting: "#c9cfe0", Art: "#e3d2cf", Craft: "#d6dcc8", Cooking: "#e6d3b8", Fitness: "#d0d8d8",
  Dance: "#e2cbd8", Music: "#cdc8dc", Comedy: "#e6dcb6", Theater: "#d8c4c4", Wellness: "#c8d8cc", Social: "#dccfc2",
  Talks: "#cfd4da", Other: "#dcdcdc",
};
