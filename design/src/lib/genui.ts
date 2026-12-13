/* Open Seats concierge: the generative-UI contract, for engineering (Kaya, Dec 13: "how do we package the handoff
   ... the generative UI logic for the AI chat for concierge").

   The model never invents UI. Each reply is plain text plus blocks picked from the fixed CATALOG below, each filled
   with real data from the server. The client renders each block with its own component. RULES say which blocks a
   reply uses; SAFETY says what no block may ever do; CASES (src/lib/cases.ts) are the test set, one row per kind of
   ask, checked by scripts/check-genui.ts.

   This file is the source of truth for the design. It changes in the same step as any chat design change.
   Prototype component names are given so engineers can see each block working at /desktop/chat and /desktop/cases.
   Everything here is design intent: names, fields and limits are proposals for packages/domain, not code there. */

import { CASES, type Case } from "@/lib/cases";

/* ---------- 1. What the model returns ---------- */

/* One concierge turn. The server validates it against these types (as Effect Schema in packages/domain) before the
   client renders anything; a block that fails validation is dropped and the text still shows. */
export type Reply = {
  text: string; // one or two sentences, bold lead allowed; always present, so the reply makes sense with no blocks
  blocks: Block[]; // zero to three, in order
  chips?: string[]; // up to four refine chips; tapping one sends it as the member's next message
};

export type ListingRef = { listingId: string }; // the model only ever references listings; the server fills the facts
export type Pick = ListingRef & { tag: string; times: string[]; why: string }; // times: open-seat times only

export type Block =
  | { type: "picks"; module: "timeline" | "map" | "points" | "none"; items: Pick[] }
  | { type: "listing"; listingId: string; why: string }
  | { type: "question"; question: string; options: string[]; suggested?: string }
  | { type: "form"; title: string; lead: string; submit: string; questions: { key: string; q: string; options: string[]; pick?: string; why?: string; freeText?: boolean }[] }
  | { type: "setPlace"; kind: "work" | "home"; suggestions: string[] }
  | { type: "order"; listingId: string; slot: string; seats: number; pay: "points" | "cash"; full?: boolean }
  | { type: "confirmation"; orderId: string }
  | { type: "receipt"; orderId: string }
  | { type: "watchOffer"; why: string; draft: WatchDraft }
  | { type: "watchDraft"; draft: WatchDraft }
  | { type: "watchStatus"; watchId: string }
  | { type: "starters"; options: string[] };

export type WatchDraft = {
  what: string; day: string; time: string; where: string; seats: number; maxPrice: number | null;
  act: "tell" | "save"; // save = hold seats for 10 minutes and ping; a watch never pays
  until: "booked" | "week" | "stopped";
  from: Partial<Record<keyof Omit<WatchDraft, "from">, "member" | "default">>; // which fields came from the ask
};

/* ---------- 2. The catalog ---------- */

export type Action = { label: string; does: string; safety?: SafetyId };
export type Entry = {
  name: string;
  purpose: string;
  when: string;
  actions: Action[];
  never: string[];
  data: string; // where the facts come from (server services, see AGENTS.md layout)
  prototype: string; // where to see it working
};

export const CATALOG: Record<Block["type"], Entry> = {
  picks: {
    name: "Picks",
    purpose: "Two to four seat cards for an ask with options, opened by one small module that fits the ask: a timeline for tonight, a map for a place, a points meter for a budget.",
    when: "The member wants options: a thing, a time, a budget, a place, a group.",
    actions: [
      { label: "Time chip", does: "Picks that open-seat time on the card; the timeline pin moves with it." },
      { label: "Book", does: "Saves the seats for 10 minutes and adds an order block. Nothing is charged.", safety: "hold-is-not-pay" },
      { label: "Heart", does: "Saves the listing to the member's list." },
      { label: "Card", does: "Opens the listing panel beside the chat." },
    ],
    never: ["More than four cards", "Regular-price times on a card (those live on the listing panel)", "Scrolling inside a card", "A tag that contradicts the module above it"],
    data: "core/Marketplace listings and open slots; Pick.why is the model's own words",
    prototype: "chat/page.tsx CompactCard, TimeStrip, PicksMap",
  },
  listing: {
    name: "Listing panel",
    purpose: "One experience in full beside the chat: photo, what it is, when, where, seats left, every time (open seats marked), Book.",
    when: "The member taps a card or asks about one listing.",
    actions: [{ label: "Book", does: "Same as on a card.", safety: "hold-is-not-pay" }, { label: "Ask", does: "Pins the listing to the next message." }],
    never: ["Facts that aren't in the listing; unknowns say [?]", "Repeating the neighborhood (it's in the header)"],
    data: "core/Marketplace listing; 'Why I surfaced this' is the model's words",
    prototype: "chat/page.tsx Detail",
  },
  question: {
    name: "One question",
    purpose: "A single plain question with a few tap answers, when one missing fact would change the picks.",
    when: "Exactly one thing is missing (how many seats, where).",
    actions: [{ label: "Option", does: "Answers and continues; the answer shows as the member's message." }],
    never: ["More than one question at a time (use a form)", "Asking what the message already said"],
    data: "none",
    prototype: "chat/page.tsx SetPlace (where), FormCard with one question",
  },
  form: {
    name: "Step form",
    purpose: "One question per step with progress, likely answers already picked and marked Suggested; answers are sent as the member's message.",
    when: "Several things are missing, the ask is vague, or the member asks for a form.",
    actions: [{ label: "Next / Back", does: "Moves between questions." }, { label: "Submit", does: "Sends the answers as a message and the reply follows." }],
    never: ["Long forms when one question would do", "Pre-picking an answer the model has no reason for"],
    data: "the model fills pick and why from the ask and the member's taste",
    prototype: "chat/page.tsx FormCard, FindForm",
  },
  setPlace: {
    name: "Save a place",
    purpose: "Asks once for the member's office (or home) and saves it, then the answer uses it.",
    when: "The ask is relative to a place we don't know yet ('near my office').",
    actions: [{ label: "Save as work", does: "Saves the address to the member's profile." }],
    never: ["Asking again once saved", "Guessing an address"],
    data: "member profile",
    prototype: "chat/page.tsx SetPlace",
  },
  order: {
    name: "Order",
    purpose: "What is being bought, a grey summary box (time, seats picker), pay with points or cash, total, Pay. A red stopwatch shows the minutes left on the saved seats.",
    when: "After Book, or the member says book.",
    actions: [
      { label: "Seats", does: "Changes the seat count (custom menu, up to seats left, max 8)." },
      { label: "Pay with", does: "Switches points / cash; total updates." },
      { label: "Pay", does: "Charges through Bilt Checkout, then books with the merchant.", safety: "member-taps-pay" },
      { label: "Cancel", does: "Lets the seats go. Nothing charged." },
    ],
    never: ["Charging before Pay", "Hiding the total or the seat count", "Calling saved seats booked"],
    data: "core/Marketplace holds and orders; bilt/BiltCheckout session; member point balance",
    prototype: "chat/page.tsx OrderCard, SeatMenu",
  },
  confirmation: {
    name: "Confirmation",
    purpose: "Paid, booked with the merchant, confirmation code, View receipt. Follow-up chips sit under the card, not inside.",
    when: "Right after the merchant confirms.",
    actions: [{ label: "View receipt", does: "Opens the receipt beside the chat. No page change." }],
    never: ["Showing before the merchant confirms", "A dead end"],
    data: "core/Marketplace order; booker result",
    prototype: "chat/page.tsx OrderCard done stage",
  },
  receipt: {
    name: "Receipt panel",
    purpose: "The booking in full beside the chat: when, seats, paid, paid with, where, confirmation, what happened, Directions, Add to calendar.",
    when: "View receipt, or the member asks for their ticket.",
    actions: [{ label: "Directions", does: "Opens maps." }, { label: "Add to calendar", does: "Adds the event [?] not built." }],
    never: ["Leaving the chat to show it"],
    data: "core/Marketplace order",
    prototype: "chat/page.tsx ReceiptPanel",
  },
  watchOffer: {
    name: "Watch offer",
    purpose: "Ends a short-on-results reply: why (only N open tonight), the watch already filled in from the ask, Watch for this / Edit / No thanks.",
    when: "Two or fewer results, or two or fewer tonight when the member asked for tonight.",
    actions: [
      { label: "Watch for this", does: "Starts the watch as drafted.", safety: "watch-never-pays" },
      { label: "Edit", does: "Opens the watch form in place." },
      { label: "No thanks", does: "Dismisses it." },
    ],
    never: ["Showing when results are plentiful", "A refine chip that repeats it", "Starting a watch without a tap"],
    data: "core/Marketplace watches; draft from the model",
    prototype: "chat/page.tsx WatchOffer",
  },
  watchDraft: {
    name: "Watch form",
    purpose: "The step form for a watch the member asked for, fields from the message marked From your message, the rest Suggested.",
    when: "The member asks to be told when something opens.",
    actions: [{ label: "Start watching", does: "Creates the watch.", safety: "watch-never-pays" }, { label: "Not now", does: "Dismisses it." }],
    never: ["Starting before the member confirms", "A watch that pays; at most it saves seats for 10 minutes"],
    data: "core/Marketplace watches",
    prototype: "chat/page.tsx RuleAnswer (confirm stage)",
  },
  watchStatus: {
    name: "Watch status",
    purpose: "A running watch: what it looks for, Watching / Paused, Edit, Pause, Delete, All watches.",
    when: "Right after a watch starts, or the member asks about one.",
    actions: [{ label: "Pause / Resume", does: "Stops or restarts checks." }, { label: "Delete", does: "Ends it; past matches stay in Activity." }],
    never: ["Deleting without a confirm"],
    data: "core/Marketplace watches and scans",
    prototype: "chat/page.tsx RuleAnswer (active stage)",
  },
  starters: {
    name: "Starter prompts",
    purpose: "Up to four example asks.",
    when: "Only before a search has started: a hello, a typo, or something Open Seats can't do.",
    actions: [{ label: "Prompt", does: "Sends it as the member's message." }],
    never: ["Mid-search ('Or try' rows are gone)", "After thanks or a booking"],
    data: "static, per member later [?]",
    prototype: "chat/page.tsx fallback reply",
  },
};

/* ---------- 3. Which blocks a reply uses ---------- */

/* Checked top to bottom; the first match decides. The prototype's version lives in src/lib/concierge.ts (route,
   caseOf) and chat/page.tsx (FindAnswer); the model applies the same rules from the system prompt. */
export const RULES: { id: string; if: string; then: string; example: string }[] = [
  { id: "form-asked", if: "The member asks for a form or to be asked questions", then: "form", example: "Ask me some questions" },
  { id: "account", if: "A question about money, points, a booking, policy or trust", then: "text only (a straight answer), plus an order or receipt block when it changes one", example: "Am I charged when you save seats?" },
  { id: "outside", if: "Something Open Seats doesn't do (restaurant tables, rent, card freeze)", then: "text that hands off to the right Bilt feature; never act on it", example: "Book dinner for 2 at 8" },
  { id: "watch-asked", if: "The member asks to be told or to have seats saved when something opens", then: "watchDraft", example: "Watch for a pottery class Thursday night" },
  { id: "named-wins", if: "The ask names a thing (food, spa, archery, drinks)", then: "picks of that thing; a time word only filters them", example: "Any food spots tonight?" },
  { id: "place", if: "The ask is relative to a place we don't know", then: "setPlace, then picks with module map", example: "Something near my office in Midtown" },
  { id: "when", if: "Only a time is given", then: "picks with module timeline", example: "What's open Saturday afternoon?" },
  { id: "one-missing", if: "Exactly one fact is missing and it changes the picks", then: "question, then picks", example: "Any last-minute seats tonight near me?" },
  { id: "vague", if: "Nothing named and several things missing", then: "form (likely answers picked), or picks spread across kinds if the member seems in a hurry", example: "I'm bored" },
  { id: "thin", if: "Any picks reply with two or fewer results (or two or fewer tonight for a tonight ask)", then: "add watchOffer after the picks", example: "Find me an archery class tonight" },
  { id: "book", if: "The member taps Book or says book", then: "order", example: "Book 2 seats" },
  { id: "paid", if: "Pay succeeded and the merchant confirmed", then: "confirmation, chips under it", example: "(after Pay)" },
  { id: "hello", if: "A hello, a single unreadable word or a typo", then: "text + starters", example: "asdfgh" },
  { id: "thanks", if: "Thanks or ok", then: "text only, no prompts", example: "Thanks!" },
];

/* ---------- 4. What no block may do ---------- */

export type SafetyId = "hold-is-not-pay" | "member-taps-pay" | "watch-never-pays" | "account-tools-ask" | "no-invented-facts" | "dry-run-booker";
export const SAFETY: Record<SafetyId, string> = {
  "hold-is-not-pay": "Saving seats holds them for 10 minutes and charges nothing. A hold, a payment and a booking are three separate events, and the UI never blurs them.",
  "member-taps-pay": "Only the member's own tap on Pay charges anything. The model can prepare an order; it can't pay.",
  "watch-never-pays": "A watch can tell the member or save seats for 10 minutes. It never pays.",
  "account-tools-ask": "Bilt tools that change the account (make_reservation, cancel_dining_reservation, book_fitness_class, cancel_fitness_classes_booking, freeze_bilt_card, unfreeze_bilt_card) are never called without the member's explicit OK in the chat.",
  "no-invented-facts": "Facts come from listings. Anything a listing doesn't say (access, ages, refunds, end time) is said as unknown, never guessed.",
  "dry-run-booker": "The booker stops before the merchant's final submit unless booking mode is live; it never enters payment details or creates merchant accounts (see AGENTS.md).",
};

/* ---------- 5. Cases as the test set ---------- */

/* Each case's blocks, derived from its answer design in cases.ts. scripts/check-genui.ts checks that every case
   routes as designed and that every catalog block is exercised by at least one case. */
const OLD: Record<Case["block"], Block["type"][]> = {
  picks: ["picks"], one: ["listing"], order: ["order"], done: ["confirmation"], watch: ["watchDraft"], reply: [],
};
export function blocksFor(c: Case): Block["type"][] {
  const extra: Block["type"][] = [];
  if (c.id === "thin") extra.push("watchOffer");
  if (c.id === "where") extra.unshift("setPlace");
  if (c.id === "tonight") extra.unshift("question");
  if (c.id === "vague") extra.unshift("form");
  if (c.id === "hi" || c.id === "nonsense") extra.push("starters");
  if (c.id === "watchcat" || c.id === "auto") extra.push("watchStatus");
  if (c.setup === "paid") extra.push("receipt");
  return [...extra.filter((b) => b === "setPlace" || b === "question" || b === "form"), ...OLD[c.block], ...extra.filter((b) => b !== "setPlace" && b !== "question" && b !== "form")];
}
export const EVALS = CASES.map((c) => ({ id: c.id, ask: c.ask, kind: c.want, blocks: blocksFor(c), mustShow: c.clear, chips: c.next }));
