/* The question bank (Kaya, Dec 12: "establish like how concierge works … you can ask questions in natural language
   … establish some of the questions they would ask … we only need to figure out ai ui specifically for chat").
   Each entry: a question in a member's own words, what the concierge understood from it, and the replies it sends,
   in order. Grounded in what the handoff says the concierge can do: search availability, hold seats, create and
   look up watches, look up orders, read the Bilt profile; receipts after changes; errors inline. Open Seats is NYC
   only and the concierge can't pay for you (checkout is always the member's tap). */

export type Step =
  | { t: "tool"; text: string }
  | { t: "say"; text: string }
  | { t: "results"; ids: string[]; total?: number }
  | { t: "detail"; id: string }
  | { t: "hold"; id: string; qty: number }
  | { t: "ask"; text: string; options: string[] }
  | { t: "watch"; mode: "hold" | "notify" }
  | { t: "watchlist" }
  | { t: "order"; at: number }
  | { t: "booking"; kind: "confirmed" | "practice" | "attention" }
  | { t: "profile" }
  | { t: "error" };

export type Question = {
  id: string;
  group: "Find" | "Decide" | "Hold" | "Watch" | "Orders" | "Points" | "Limits";
  q: string;
  understands: [string, string][];
  steps: Step[];
  keys: string[]; // words that route a typed message here
};

export const GROUPS: { key: Question["group"]; what: string }[] = [
  { key: "Find", what: "Open-ended or filtered searches. Answers with a line, then results." },
  { key: "Decide", what: "Comparing or digging into one. Answers with a recommendation and the seat opened up." },
  { key: "Hold", what: "Taking a seat. Answers with a hold receipt; payment stays the member's tap." },
  { key: "Watch", what: "Asking it to keep looking. Clarifies the mode if needed, then a watch receipt." },
  { key: "Orders", what: "Where things stand after a hold or payment." },
  { key: "Points", what: "Balance, tier and whether points cover something." },
  { key: "Limits", what: "Things it can't do. Says so plainly and offers what it can." },
];

export const QUESTIONS: Question[] = [
  {
    id: "tonight", group: "Find", q: "anything fun to do tonight near me?",
    understands: [["When", "Tonight (until 4 AM)"], ["Where", "Near home: Greenpoint"], ["What", "Anything"]],
    keys: ["tonight", "fun", "near me", "anything"],
    steps: [
      { t: "tool", text: "Searched tonight near Greenpoint · 5 found" },
      { t: "say", text: "A few seats opened up tonight. The pottery class is closest to you and 40% off." },
      { t: "results", ids: ["wheel-101", "late-set", "open-mic", "book-talk"], total: 5 },
    ],
  },
  {
    id: "pottery-weekend", group: "Find", q: "pottery or tufting this weekend, under $70?",
    understands: [["When", "This weekend"], ["What", "Pottery, Tufting"], ["Budget", "Up to $70 a seat"]],
    keys: ["pottery", "tufting", "weekend", "under"],
    steps: [
      { t: "tool", text: "Searched this weekend · Pottery, Tufting · up to $70 · 2 found" },
      { t: "say", text: "Two this weekend. The rug tufting runs a bit over at $65, but you leave with a finished piece." },
      { t: "results", ids: ["tuft-rug", "wheel-101"] },
    ],
  },
  {
    id: "group", group: "Find", q: "something for 4 of us friday night",
    understands: [["When", "Friday night"], ["Seats", "4"], ["Where", "Not given"]],
    keys: ["4 of us", "friday", "group", "friends"],
    steps: [
      { t: "say", text: "Happy to. Anywhere in particular, or near you?" },
      { t: "ask", text: "", options: ["Near me", "Brooklyn", "Manhattan", "Anywhere"] },
    ],
  },
  {
    id: "free", group: "Find", q: "is there anything free tonight",
    understands: [["When", "Tonight"], ["Budget", "Free"]],
    keys: ["free"],
    steps: [
      { t: "tool", text: "Searched tonight · free · 2 found" },
      { t: "say", text: "Two free ones tonight. Both are first come, so I can't hold a seat, but I can keep an eye on them." },
      { t: "results", ids: ["open-mic", "book-talk"] },
    ],
  },
  {
    id: "best-deal", group: "Decide", q: "which one's the best deal?",
    understands: [["Compare", "The last results"], ["By", "Discount"]],
    keys: ["best deal", "cheapest", "which one"],
    steps: [
      { t: "say", text: "The pottery class: 40% off and closest to you. Only 3 seats left." },
      { t: "detail", id: "wheel-101" },
    ],
  },
  {
    id: "more", group: "Decide", q: "tell me more about the sauna one",
    understands: [["Seat", "Sauna and cold plunge social"]],
    keys: ["tell me more", "sauna", "more about"],
    steps: [{ t: "say", text: "Here it is. Towels and robes are included." }, { t: "detail", id: "sauna-social" }],
  },
  {
    id: "hold", group: "Hold", q: "hold 2 seats at the pottery class",
    understands: [["Seat", "Wheel throwing for beginners"], ["Seats", "2"]],
    keys: ["hold", "book", "reserve", "grab"],
    steps: [
      { t: "tool", text: "Held 2 seats" },
      { t: "say", text: "Done. They're yours for 10 minutes while you check out with Bilt. Nothing's charged until then." },
      { t: "hold", id: "wheel-101", qty: 2 },
    ],
  },
  {
    id: "watch", group: "Watch", q: "let me know if a thursday pottery class opens up",
    understands: [["When", "Thu Dec 17, any time"], ["What", "Pottery"], ["Mode", "Let me know"]],
    keys: ["let me know", "watch", "look out", "opens up", "keep an eye"],
    steps: [{ t: "tool", text: "Created a watch" }, { t: "say", text: "I'm on it. You'll hear from me once per match." }, { t: "watch", mode: "notify" }],
  },
  {
    id: "watch-hold", group: "Watch", q: "if anything opens up for tufting next week, just grab it for me",
    understands: [["When", "Next 7 days"], ["What", "Tufting"], ["Mode", "Hold it for me"]],
    keys: ["grab it", "hold it for me", "next week"],
    steps: [
      { t: "say", text: "Will do. How many seats should I hold?" },
      { t: "ask", text: "", options: ["Just me", "2", "3", "4"] },
    ],
  },
  {
    id: "watching", group: "Watch", q: "what am i watching for right now?",
    understands: [["Look up", "Your watches"]],
    keys: ["watching", "my watches"],
    steps: [{ t: "say", text: "Two watches on, one paused." }, { t: "watchlist" }],
  },
  {
    id: "status", group: "Orders", q: "did my pottery booking go through?",
    understands: [["Look up", "Order for Wheel throwing for beginners"]],
    keys: ["go through", "booking", "status", "order"],
    steps: [{ t: "tool", text: "Looked up your order" }, { t: "say", text: "You've paid. The studio is confirming now, usually within a few minutes." }, { t: "order", at: 3 }],
  },
  {
    id: "ticket", group: "Orders", q: "where's my ticket for tonight",
    understands: [["Look up", "Tonight's booking"]],
    keys: ["ticket", "confirmation", "code"],
    steps: [{ t: "say", text: "Here's your confirmation. Show the code at the door." }, { t: "booking", kind: "confirmed" }],
  },
  {
    id: "points", group: "Points", q: "how many points do i have",
    understands: [["Look up", "Bilt profile"]],
    keys: ["points", "balance", "tier"],
    steps: [{ t: "say", text: "You have 12,480 points, enough for about three classes like the pottery one." }, { t: "profile" }],
  },
  {
    id: "afford", group: "Points", q: "can i cover the sauna for 4 with points?",
    understands: [["Seat", "Sauna and cold plunge social"], ["Seats", "4"], ["Check", "Points vs total"]],
    keys: ["cover", "afford", "enough"],
    steps: [{ t: "say", text: "Almost: 4 seats is 14,000 points and you have 12,480. I can still hold them; you'd pay the rest at checkout." }, { t: "detail", id: "sauna-social" }],
  },
  {
    id: "sold-out", group: "Limits", q: "hold the late set at third rail",
    understands: [["Seat", "Late set: Mara Quinn trio"]],
    keys: ["third rail", "late set"],
    steps: [{ t: "tool", text: "Tried to hold 1 seat" }, { t: "error" }],
  },
  {
    id: "out-of-scope", group: "Limits", q: "can you book me a flight to miami",
    understands: [["Ask", "Flight booking"], ["Can do", "No"]],
    keys: ["flight", "hotel", "uber", "miami"],
    steps: [{ t: "say", text: "I can't book flights. I find last-minute seats at New York classes, shows and workshops, and keep watch for new ones. Want something for tonight instead?" }, { t: "ask", text: "", options: ["Something tonight", "This weekend"] }],
  },
];

/* route a typed message to the closest question; null when nothing fits */
export function route(text: string): Question | null {
  const t = text.toLowerCase();
  let best: Question | null = null;
  let score = 0;
  for (const q of QUESTIONS) {
    const s = q.keys.reduce((n, k) => n + (t.includes(k) ? k.length : 0), 0);
    if (s > score) {
      score = s;
      best = q;
    }
  }
  return best;
}

/* suggestions shown on the empty chat */
export const STARTERS = ["tonight", "pottery-weekend", "watch", "points"];
