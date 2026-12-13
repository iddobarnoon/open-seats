import { LISTINGS, type Category, type Listing } from "@/lib/listings";

/* Mock businesses for whatever the member asks (Kaya, Dec 13: "find me a spa, and then you surface tennis lessons ...
   do the correct mock businesses and mock data, you can just make stuff up"). Prototype only: every name, price and
   time here is made up. Known topics have hand-written places; anything else gets places generated from the words in
   the ask. Generated listings join LISTINGS so the cards, side panel and order card can find them. */

type Topic = { key: string; label: string; category: Category; match: RegExp; places: [string, string, string][]; existing?: string[] };

const TOPICS: Topic[] = [
  { key: "food", label: "Food", category: "Social", match: /\bfood\b|\beat\b|eating|hungry|dinner|supper|tasting menu|omakase|brunch|chef'?s (table|counter)|ramen|tacos?|pizza|dim sum|sushi(?! (making|class|workshop))/, existing: ["supper-club"], places: [
    ["Chef's counter, 7 courses", "Ember & Salt", "Seven small courses cooked in front of you at a 10-seat counter. Wine pairing optional."],
    ["Omakase, 12 pieces", "Hinoki Bar", "Twelve pieces chosen by the chef, about 75 minutes at the bar."],
    ["Family-style dinner party", "Long Table Supper", "One big table, four shared courses, strangers by dessert."]] },
  { key: "spa", label: "Spa", category: "Wellness", match: /\bspas?\b|massage|facial|steam room|day pass|sauna|cold plunge|bathhouse|relax|unwind|pamper|self.?care|stress|decompress/, existing: ["sauna-social"], places: [
    ["90-minute deep tissue massage", "Halcyon Day Spa", "Ninety minutes with a licensed therapist, then tea in the quiet room."],
    ["Signature facial", "Petal & Stone", "A 60-minute facial matched to your skin, with a hand and scalp massage."],
    ["Thermal circuit pass", "Ember Baths", "Two hours across the hot pools, cold plunge and steam room. Robe and slippers included."]] },
  { key: "tennis", label: "Tennis", category: "Fitness", match: /tennis|racquet/, places: [
    ["Beginner tennis clinic", "Court 9 Tennis Club", "An hour of drills with a coach and four players per court. Rackets to borrow."],
    ["Doubles drop-in", "Riverside Racquet", "Rotating doubles for intermediate players. Balls provided."],
    ["Private lesson, 1 hour", "Ace Tennis Studio", "One coach, one court, one hour. Bring your own racket or borrow one."]] },
  { key: "pickleball", label: "Pickleball", category: "Fitness", match: /pickleball/, places: [
    ["Pickleball open play", "Dink House", "Two hours of open play, paddles and balls on the house."],
    ["Intro to pickleball", "Kitchen Line Club", "Rules, scoring and the basic shots, then a few games."],
    ["Pickleball ladder night", "Paddle Yard", "Ranked games for players who know the rules."]] },
  { key: "yoga", label: "Yoga", category: "Fitness", match: /yoga/, places: [
    ["Candlelit vinyasa", "Lumen Yoga", "A 60-minute flow by candlelight. Mats provided."],
    ["Hot yoga, 60 minutes", "Heat Collective", "Sixty minutes in a 95° room. Bring water and a towel."],
    ["Yin and sound bath", "Stillwater Studio", "Slow, long holds, then twenty minutes of singing bowls."]] },
  { key: "climbing", label: "Climbing", category: "Fitness", match: /climb|boulder/, places: [
    ["Intro to bouldering", "Crux Climbing", "Ninety minutes on the beginner wall with a coach. Shoes included."],
    ["Top-rope belay class", "Vertical Brooklyn", "Learn to tie in and belay, then climb the tall walls."],
    ["Climb and coffee morning", "The Wall House", "An hour of climbing, then coffee with the group."]] },
  { key: "wine", label: "Wine tasting", category: "Social", match: /\bwine|sommelier/, places: [
    ["Natural wine tasting", "Skin Contact Wine Bar", "Six natural wines with a sommelier, plus bread and cheese."],
    ["Blind tasting night", "Decant", "Five wines in black glasses. Guess the grape, win a bottle."],
    ["Wine and cheese pairing", "Cellar 22", "Four wines, four cheeses, one cheesemonger explaining why."]] },
  { key: "cocktails", label: "Drinks", category: "Social", match: /cocktail|mixolog|mezcal|martini|\bdrinks?\b|(?<!jazz |piano |karaoke )\bbars?\b(?!.*(live music|jazz|band))|happy hour|speakeasy/, places: [
    ["Cocktail making class", "The Copper Spoon", "Make three classics with a bartender, and drink them."],
    ["Mezcal tasting flight", "Agave Room", "Four mezcals and the story of each, with orange and sal de gusano."],
    ["Martini masterclass", "Hotel Lark Bar", "Gin or vodka, wet or dry: build your perfect martini."]] },
  { key: "museum", label: "Museum", category: "Art", match: /museum|gallery|exhibit/, places: [
    ["After-hours gallery tour", "Kestrel Gallery", "A curator walks a small group through the current show after closing."],
    ["Members' night: modern photography", "The Lens Museum", "The photography floors after hours, with a drink."],
    ["Curator talk and wine", "Ferris Contemporary", "A 30-minute talk on the new show, then wine in the gallery."]] },
  { key: "painting", label: "Painting", category: "Art", match: /paint|drawing|sketch|watercolou?r|\bart (class|workshop)|\bart\b.*\b(class|workshop)/, places: [
    ["Watercolor for beginners", "Wash & Line Studio", "Two hours, all supplies included. Take your painting home."],
    ["Figure drawing drop-in", "The Open Easel", "Ninety minutes with a live model. Paper and charcoal provided."],
    ["Paint and sip", "Brush Social", "A guided canvas and two glasses of wine."]] },
  { key: "boxing", label: "Boxing", category: "Fitness", match: /boxing|kickbox|muay thai/, places: [
    ["Boxing fundamentals", "Southpaw Gym", "Stance, jab, cross and footwork. Gloves and wraps to borrow."],
    ["Heavy bag HIIT", "Rumble Room", "Forty-five minutes of rounds on the bag."],
    ["Muay Thai intro", "Eight Limbs Club", "Kicks, knees and elbows for total beginners."]] },
  { key: "running", label: "Run club", category: "Fitness", match: /run club|running|\b5k\b|jog/, places: [
    ["Sunset run club, 5K", "Stride Social", "An easy-paced 5K, then drinks at the finish."],
    ["Track intervals", "Lane Four", "Coached intervals on the track for all paces."],
    ["Bridge run and brunch", "Pace & Plate", "Over the bridge and back, then brunch together."]] },
  { key: "make", label: "Make something", category: "Art", match: /make something|making something|\bcrafts?\b|crafty|creative|artsy|hands.?on/, places: [
    ["Wheel throwing for beginners", "Clay Hours", "Two hours on the wheel; your piece is fired and ready in two weeks."],
    ["Hand-poured candle workshop", "Wick & Pour", "Blend a scent and pour two candles to take home."],
    ["Tufting a mini rug", "Loop Studio", "Tuft a 12-inch rug with a tufting gun, all yarn included."]] },
  { key: "escape", label: "Escape rooms", category: "Social", match: /escape room|puzzle room|murder mystery/, places: [
    ["The Vault, 60 minutes", "Lockstep Rooms", "A bank-heist room for two to six. Most groups get out with minutes to spare."],
    ["Murder mystery dinner", "Parlor Games", "Three courses and a case to crack, with actors at your table."],
    ["Lighthouse puzzle room", "Clue Works", "A beginner-friendly room with a guide on the radio if you get stuck."]] },
  { key: "karaoke", label: "Karaoke", category: "Social", match: /karaoke/, places: [
    ["Private karaoke room, 2 hours", "Echo Box", "A private room for up to eight, with a tablet full of songs."],
    ["Karaoke night", "Mic Drop Lounge", "Open sign-up on the main stage with a live host."],
    ["K-pop karaoke party", "Neon Noraebang", "K-pop all night, light sticks included."]] },
  { key: "trivia", label: "Trivia", category: "Social", match: /trivia|quiz|board games?|game (night|cafe)/, places: [
    ["Pub trivia night", "The Know-It-Ale", "Six rounds, teams up to six, prizes for the top three."],
    ["Music trivia", "Needle Drop Bar", "Name that tune and other music rounds."],
    ["Movie quiz night", "Reel Pub", "Film stills, quotes and soundtracks."]] },
  { key: "film", label: "Film", category: "Other", match: /movie|film|cinema|screening/, places: [
    ["Rooftop screening", "Skyline Cinema Club", "A classic on the roof, with blankets and popcorn."],
    ["35mm classics night", "Reel House", "A restored print in a 90-seat theater."],
    ["Director Q&A screening", "Arbor Cinema", "A new indie film, then a Q&A with the director."]] },
  { key: "theater", label: "Theater", category: "Theater", match: /theat(er|re)|\bplay\b|musical|improv/, places: [
    ["Improv show", "Second Act Theater", "An hour of improv built on the audience's suggestions."],
    ["New play preview", "Bowery Stage", "A preview performance of a new two-hander."],
    ["Musical revue", "Lantern Playhouse", "Songs from the last fifty years of musicals, in a small room."]] },
  { key: "candle", label: "Candle making", category: "Craft", match: /candle|perfume|fragrance/, places: [
    ["Candle making workshop", "Wick & Wax", "Blend a scent and pour two candles to take home."],
    ["Build your own perfume", "Note Studio", "Mix a 30 ml bottle with a perfumer."],
    ["Soy candle pour", "Hearth & Co.", "Pour a candle in a vintage tin."]] },
  { key: "flowers", label: "Flowers", category: "Craft", match: /flower|floral|bouquet|ikebana/, places: [
    ["Seasonal bouquet workshop", "Stem Society", "Build a bouquet from the week's flowers and take it home."],
    ["Ikebana basics", "Quiet Bloom", "The principles of Japanese flower arranging, with one arrangement to keep."],
    ["Dried flower wreath class", "Fern & Twine", "A wreath that lasts all year."]] },
  { key: "photo", label: "Photography", category: "Art", match: /photo|camera/, places: [
    ["Street photography walk", "Frame Society", "Two hours on the street with a working photographer."],
    ["Film camera basics", "Darkroom 9", "Load, shoot and develop a roll of black-and-white film."],
    ["Portrait lighting workshop", "Studio North", "One light, two lights, then shoot each other."]] },
  { key: "golf", label: "Golf", category: "Fitness", match: /golf|driving range/, places: [
    ["Simulator golf, 1 hour", "Fairway Club", "A private bay on a top course simulator. Clubs provided."],
    ["Golf lesson for beginners", "Back Nine Studio", "Grip, stance and swing with a pro."],
    ["Mini golf and drinks", "Putt Social", "Eighteen indoor holes and a bar."]] },
  { key: "bowling", label: "Bowling", category: "Social", match: /bowling/, places: [
    ["Lane rental, 1 hour", "Strike House", "One lane for up to six, shoes included."],
    ["Cosmic bowling night", "Pinwheel Lanes", "Black lights and a DJ."],
    ["Bowling and burgers", "Ten Pin Club", "Two games and a burger each."]] },
  { key: "swim", label: "Swimming", category: "Fitness", match: /swim|\bpool\b/, places: [
    ["Adult swim lesson", "Blue Lane Aquatics", "Small-group lesson for nervous and new swimmers."],
    ["Rooftop pool day pass", "Hotel Marea", "A lounger by the rooftop pool from noon to six."],
    ["Lap swim, 1 hour", "Tide Club", "A reserved lane in a 25-meter pool."]] },
  { key: "meditation", label: "Meditation", category: "Wellness", match: /meditat|breathwork|sound bath/, places: [
    ["Guided meditation, 45 minutes", "Quiet Hour", "Seated meditation for beginners. Cushions provided."],
    ["Breathwork session", "Inhale Studio", "An hour of guided breathing, lying down."],
    ["Sound bath", "Resonance Room", "Forty-five minutes of gongs and bowls."]] },
  { key: "coffee", label: "Coffee", category: "Cooking", match: /coffee|latte|barista|espresso/, places: [
    ["Latte art class", "Crema Lab", "Steam milk and pour hearts and rosettas."],
    ["Coffee cupping", "Origin Roasters", "Taste six single origins side by side."],
    ["Home espresso workshop", "Pull Shot Studio", "Dial in a shot like a barista."]] },
  { key: "comedy", label: "Comedy", category: "Comedy", match: /comedy|stand.?up|comedian|open mic/, existing: ["open-mic"], places: [
    ["Late-night stand-up", "Basement Laughs", "Five comics, one host, two-drink minimum."],
    ["Comedy showcase", "Punchline Bar", "Comics you've seen online, trying new material."]] },
  { key: "pottery", label: "Pottery", category: "Pottery", match: /pottery|ceramic|\bclay\b|wheel throwing/, existing: ["wheel-101"], places: [
    ["Hand-building workshop", "Mud Room Ceramics", "Pinch, coil and slab a small set of cups."],
    ["Glaze and paint night", "Fired Up Studio", "Paint a bisque piece; we fire it for you."]] },
  { key: "music", label: "Live music", category: "Music", match: /concert|jazz|live music|\bgig\b|band/, existing: ["late-set"], places: [
    ["Jazz trio, late set", "Low Light Jazz Club", "A piano trio in a 60-seat room."],
    ["Singer-songwriter night", "Folk Room", "Four songwriters in the round."]] },
  { key: "cooking", label: "Cooking", category: "Cooking", match: /cooking|noodle|dumpling|pasta|baking|sushi (making|class|workshop)/, existing: ["ramen-class"], places: [
    ["Dumpling workshop", "Fold Kitchen", "Fold three kinds of dumplings, then eat them."],
    ["Pasta from scratch", "Semolina Club", "Make two shapes and a sauce, dinner included."]] },
  { key: "dance", label: "Dance", category: "Dance", match: /danc|salsa|swing|bachata|ballet/, existing: ["salsa"], places: [
    ["Swing dance social", "Lindy Hall", "A beginner lesson, then a social dance with a live band."],
    ["Hip-hop basics", "Groove Lab", "Learn a short routine in an hour."]] },
  { key: "tufting", label: "Tufting", category: "Tufting", match: /tufting|\brug\b|punch needle/, existing: ["tuft-rug"], places: [
    ["Punch needle workshop", "Hook & Loop", "Make a small punch-needle piece to frame."]] },
  { key: "talks", label: "Talks", category: "Talks", match: /author|reading|lecture|book club|\btalk\b/, existing: ["book-talk"], places: [
    ["Book club night", "Margin Notes", "This month's novel, wine and a moderator."],
    ["Science talk and drinks", "Brainwave Bar", "A researcher, thirty minutes, then questions."]] },
];

const HOODS = ["Greenpoint", "Williamsburg", "Fort Greene", "Clinton Hill", "Bushwick", "East Village", "Lower East Side", "Chinatown", "Flatiron", "Union Square"];
const SLOTS: [string, number][] = [["6:30 PM", 4], ["7:00 PM", 4.5], ["8:00 PM", 5.5], ["Tomorrow 7:00 PM", 28], ["Sat 11:00 AM", 44], ["Sat 2:00 PM", 47], ["Sun 10:00 AM", 67]];
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

const IGNORE = /^(seats?|something.*|anything.*|stuff|ideas?|picks?|plans?|experiences?|things?|it|that|this|last.?minute.*|open seats?|me|options?|fun|out)$/;
/* The thing being asked for, when no known topic matches: "find me an archery class" → "archery". */
export function nounOf(q: string): string | null {
  const m = q.toLowerCase().match(/(?:find|show|book|get|want|looking for|any|try|do|where can i)\b(?: me)?(?: to)?(?: an?| some| the| good)? ([a-z][a-z' -]{2,28}?)(?:\s+(?:class(?:es)?|lessons?|workshops?|near|tonight|today|this|on|for|around|with)\b|\?|\.|$)/);
  const n = m?.[1]?.trim().replace(/^(do|go|see|try|find|book|get|have|grab|go to)\s+/, "");
  return n && !IGNORE.test(n) ? n : null;
}
export const topicOf = (q: string) => TOPICS.find((t) => t.match.test(q.toLowerCase())) ?? null;

function make(key: string, label: string, category: Category, [title, merchant, description]: [string, string, string], i: number, tonight = false): Listing {
  const h = hash(`${key}${i}${merchant}`);
  const price = 18 + (h % 12) * 5;
  /* An ask that says tonight gets tonight's times (Kaya, Dec 13: replies must match what was asked). */
  const [slot, startsIn] = (tonight ? SLOTS[(h >>> 4) % 3] : SLOTS[(h >>> 4) % SLOTS.length]) ?? ["7:00 PM", 4.5];
  return {
    id: `mock-${key}-${slug(merchant)}${tonight ? "-tn" : ""}`, title, merchant, category, label, neighborhood: HOODS[(h >>> 8) % HOODS.length] ?? "Williamsburg",
    startsIn, slot, price, regular: Math.round((price * (1.4 + ((h >>> 12) % 4) / 10)) / 5) * 5, seats: 2 + ((h >>> 16) % 7), source: (h & 1) === 0 ? "partner" : "scouted", description,
  };
}
function add(l: Listing) { if (!LISTINGS.some((x) => x.id === l.id)) LISTINGS.push(l); return l.id; }

/* Listings that answer the ask: a known topic's places plus any matching sample listings, or places made up for an
   unknown noun. Returns null when the ask names nothing. */
export function listingsFor(q: string): { label: string; ids: string[] } | null {
  const t = topicOf(q);
  const tn = /tonight|today|right now|last.?minute/.test(q.toLowerCase());
  if (t) return { label: t.label, ids: [...(t.existing ?? []), ...t.places.map((p, i) => add(make(t.key, t.label, t.category, p, i, tn)))].slice(0, 4) };
  const n = nounOf(q);
  if (!n) return null;
  const N = cap(n);
  const head = n.split(" ").pop() ?? n;
  const places: [string, string, string][] = [
    [`${N} for beginners`, `${cap(head)} House`, `A relaxed intro to ${n} with an instructor. Everything you need is provided.`],
    [`${N} night`, `Northside ${cap(head)} Club`, `An evening of ${n} with a small group. Drinks after.`],
    [`Intro to ${n}, small group`, `The ${cap(head)} Collective`, `Six people max, so you get real attention. No experience needed.`],
  ];
  /* Niche asks are thin on purpose, so the chat can offer to watch: only the first place has a time tonight. */
  return { label: N, ids: places.map((p, i) => add(make(slug(n), N, "Other", p, i, tn && i === 0))) };
}
