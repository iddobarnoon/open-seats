import type { Kind } from "@/lib/concierge";

/* Every kind of question or concern a member could bring to the concierge, for the cases review page.
   Each case says how the answer should work, using one of six answer blocks, and what it must make clear about what
   the member is buying. "Today" is computed from the chat's real routing, so the page shows what the prototype does now. */

export type Block = "picks" | "one" | "order" | "done" | "watch" | "reply";
/* The chat's component catalog. The concierge never invents UI: it picks one of these and fills it with real
   listing data, and everything else is plain text. Rules follow the ChatGPT app and Copilot inline-UI guidelines
   (one main action per card, cards size to their content, no tabs or scrolling inside a card). */
export const BLOCKS: Record<Block, { name: string; what: string; when: string; never: string[] }> = {
  picks: { name: "Picks", what: "Two to four seat cards, opened by one small module that fits the ask: a points meter, a timeline or a map.",
    when: "The member wants options: a category, a time, a budget, a place, a group.",
    never: ["More than four cards at once", "Scrolling inside a card; extra times go to More times", "A tag that contradicts the module above it"] },
  one: { name: "One experience", what: "The details of one event: what it is, when, where, seats left, price in points and cash.",
    when: "The member asks about one listing they're looking at.",
    never: ["Facts that aren't in the listing; unknowns say so", "More than one main button"] },
  order: { name: "Order", what: "What you're buying, the time, the seats, pay with points or cash, the total, then Pay.",
    when: "The member says book, or taps Book on a card.",
    never: ["Charging anything before Pay", "Hiding the total or the seat count", "Calling a saved seat booked"] },
  done: { name: "Confirmation", what: "Paid, booked, the confirmation code and a way to the receipt.",
    when: "Right after Pay succeeds, or the member asks for their ticket.",
    never: ["Showing before the merchant confirms", "A dead end: it always offers next steps"] },
  watch: { name: "Watch", what: "What I understood from the message, field by field, marked From you or Default. The member edits, then starts it.",
    when: "The member asks to be told when something opens.",
    never: ["Starting before the member confirms", "Paying for the member; at most it saves seats for 10 minutes"] },
  reply: { name: "Straight answer", what: "A short plain reply with the facts, or a handoff when it's outside Open Seats.",
    when: "A question with an answer, not a choice: policy, value, trust, account.",
    never: ["Cards when words are enough", "Guessing a policy; unknowns say so"] },
};

export type Group = "find" | "about" | "buy" | "after" | "watch" | "value" | "trust" | "outside" | "talk";
export const GROUPS: Record<Group, string> = {
  find: "Find something",
  about: "About one experience",
  buy: "Buying and paying",
  after: "After booking",
  watch: "Watches",
  value: "Points, cash and value",
  trust: "Trust and worries",
  outside: "Outside Open Seats",
  talk: "Small talk and slips",
};

export type Case = {
  id: string;
  group: Group;
  ask: string;
  concern: string;
  block: Block;
  how: string[];
  clear: string[];
  next: string[];
  want: Kind | null;
  ctx?: string;
  setup?: "order" | "paid";
  generic?: boolean;
  /* The routing id a find case expects when it differs from the case's own id ("" = none). */
  findId?: string;
};

export const CASES: Case[] = [
  /* ---------- Find something ---------- */
  { id: "tonight", group: "find", ask: "Any last-minute seats tonight near me?", concern: "I'm free now and want something easy.", block: "picks",
    how: ["Ask one question: how many seats.", "Show 3 picks that start tonight, soonest first.", "Open with a timeline from now to midnight."],
    clear: ["Start time on every card", "Seats left", "Points first, cash below"], next: ["Cheaper", "Later", "Closer", "+1 friend"], want: "tonight" },
  { id: "date", group: "find", ask: "Date night ideas this week", concern: "I want it to feel special without planning.", block: "picks",
    how: ["Assume 2 seats.", "Show 3 picks with one marked My pick and why.", "Open with a map of where they are."],
    clear: ["Price for 2 seats", "Day and time", "Why each was picked"], next: ["Cheaper", "Tonight only", "Something active"], want: "date" },
  { id: "brand", group: "find", ask: "Book a SoulCycle class", concern: "I want that specific studio.", block: "picks",
    how: ["Check that studio first.", "If it's full, say so plainly, then show close alternatives.", "Open with a timeline of class times."],
    clear: ["That the studio is full, if it is", "How far each alternative is"], next: ["Earlier", "Cycling only", "Watch SoulCycle"], want: "fitness" },
  { id: "points", group: "find", ask: "Use my 12,000 points this weekend", concern: "I want to spend points, not money.", block: "picks",
    how: ["Fill a points meter with what fits.", "Mark the picks that fit as Added; let me + Add or take one off.", "Warn in red if it goes over."],
    clear: ["Points used and left", "Each pick's points price", "Which picks are in"], next: ["One big night", "Save half", "Sunday only"], want: "points" },
  { id: "cash", group: "find", ask: "Use my Bilt Cash before it expires", concern: "I don't want to lose it.", block: "picks",
    how: ["Say how much expires and when.", "Show picks it fully covers.", "Meter against the expiring amount."],
    clear: ["Amount expiring and date", "Out of pocket: $0"], next: ["Use it all", "Tonight only"], want: "cash" },
  { id: "rentday", group: "find", ask: "What are my Rent Day picks?", concern: "What do I get this month?", block: "picks",
    how: ["Confirm rent is paid.", "Show this month's picks and seats that opened today."],
    clear: ["Which picks are Rent Day only [?]"], next: ["Tonight only", "Free with points"], want: "rentday" },
  { id: "newhere", group: "find", ask: "New here. What should I try?", concern: "I don't know the neighborhood yet.", block: "picks",
    how: ["Show a starter set neighbors book most.", "Open with a map around the new home."],
    clear: ["Distance from home", "One free option"], next: ["Something social", "Something active"], want: "newhere" },
  { id: "group", group: "find", ask: "Something for 4 of us on Saturday", concern: "Will there be enough seats together?", block: "picks",
    how: ["Only show places with 4 seats left.", "Price everything for 4."],
    clear: ["Seats left vs 4 needed", "Total for 4 and per person"], next: ["Split it", "Sunday instead"], want: "find" },
  { id: "budget", group: "find", ask: "Anything under $30?", concern: "I have a hard limit.", block: "picks",
    how: ["Filter to under $30 a seat.", "Say if nothing fits and offer the closest."],
    clear: ["Price per seat", "What's included"], next: ["Free only", "Tonight only"], want: "find" },
  { id: "category", group: "find", ask: "Any comedy shows this week?", concern: "I know what I'm in the mood for.", block: "picks",
    how: ["Show only that category.", "If none, say so and offer to watch."],
    clear: ["Category on each card"], next: ["Watch for comedy", "Something else"], want: "find" },
  { id: "when", group: "find", ask: "What's open Saturday afternoon?", concern: "I have a specific window.", block: "picks",
    how: ["Only show times inside the window.", "Timeline for that afternoon."],
    clear: ["Exact start time", "How long it runs [?]"], next: ["Saturday evening", "Sunday"], want: "find" },
  { id: "surprise", group: "find", ask: "Surprise me", concern: "I don't want to decide.", block: "picks",
    how: ["Pick one with a clear reason.", "Offer two backups."], clear: ["Why this one"], next: ["Something else", "Book it"], want: "find" },
  { id: "where", group: "find", ask: "Something near my office in Midtown", concern: "I'm not starting from home.", block: "picks",
    how: ["Use the place they named instead of home.", "Map around that place."], clear: ["Distance from that place"], next: ["Near home instead"], want: "find" },
  { id: "access", group: "find", ask: "Is anything wheelchair accessible tonight?", concern: "I need to know before I go.", block: "picks",
    how: ["Only show places that list access.", "Say [?] where the venue doesn't say."], clear: ["What the venue says about access"], next: ["Ask the venue"], want: "find" },
  { id: "kids", group: "find", ask: "Something to do with my kid Sunday", concern: "Is it OK for children?", block: "picks",
    how: ["Only show family-friendly listings.", "Mark age limits."], clear: ["Age limits [?]", "Price per child [?]"], next: ["Indoor only"], want: "find" },
  { id: "food", group: "find", ask: "Any food spots tonight?", concern: "I'm hungry and want it to be an experience.", block: "picks", findId: "category",
    how: ["What they named wins over when: food, not tonight's general picks.", "Only places with a time tonight.", "Chef's counters, supper clubs, tastings. Restaurant tables are Bilt Dining."],
    clear: ["Tonight's time on every card", "Seats left"], next: ["Later tonight", "Cheaper"], want: "find" },
  { id: "thin", group: "find", ask: "Find me an archery class tonight", concern: "Something niche; there may not be much.", block: "picks", findId: "",
    how: ["Show what there is, even one.", "Then offer to watch, already filled in from the ask: Watch for this, Edit, No thanks.", "Edit opens the watch form here, not the Watches page."],
    clear: ["How many are open tonight", "That a watch only tells you or saves a seat; it never pays"], next: ["Later tonight", "Cheaper"], want: "find" },
  { id: "vaguetonight", group: "find", ask: "I want to do something tonight", concern: "Free tonight, no idea what.", block: "picks",
    how: ["Nothing named, so show tonight's best spread across kinds.", "One question first if it changes the picks (how many seats)."],
    clear: ["Start time on every card"], next: ["Cheaper", "Later", "Closer", "+1 friend"], want: "tonight" },
  { id: "vague", group: "find", ask: "I'm bored", concern: "No idea what I want.", block: "picks",
    how: ["Ask two quick questions (what kind, when).", "Then show picks."], clear: ["What I assumed"], next: ["Tonight", "This weekend"], want: "refine" },

  /* ---------- About one experience ---------- */
  { id: "like", group: "about", ask: "What's it like?", concern: "Is it worth going?", block: "one", ctx: "reformer-9",
    how: ["Describe it from the listing.", "Seats left and a book button."], clear: ["What happens there", "Price"], next: ["Book 2 seats", "Something similar"], want: "about" },
  { id: "time", group: "about", ask: "What time does it end?", concern: "I have plans after.", block: "reply", ctx: "reformer-9",
    how: ["Give the start time.", "Say plainly if the end time isn't listed."], clear: ["Start time", "End time or [?]"], next: ["Book 2 seats"], want: "about" },
  { id: "included", group: "about", ask: "What's included in the price?", concern: "Will there be extra costs?", block: "reply", ctx: "wheel-101",
    how: ["Quote what the listing includes.", "Say [?] for anything not listed."], clear: ["Included items", "Possible extras [?]"], next: ["Book 2 seats"], want: "about" },
  { id: "policy", group: "about", ask: "Can I cancel if something comes up?", concern: "I don't want to lose money.", block: "reply", ctx: "wheel-101",
    how: ["State the merchant's cancellation rule.", "Say what happens to points vs cash."], clear: ["Cancellation window [?]", "Refund as points or cash"], next: ["Book anyway", "Watch instead"], want: "about" },
  { id: "getting", group: "about", ask: "How do I get there?", concern: "Is it far?", block: "reply", ctx: "late-set",
    how: ["Show the address and a map.", "Distance from home."], clear: ["Address", "Distance"], next: ["Directions"], want: "about" },
  { id: "bring", group: "about", ask: "Do I need to bring anything?", concern: "I don't want to show up wrong.", block: "reply", ctx: "reformer-9",
    how: ["Quote the listing (e.g. grip socks on the house).", "[?] if not listed."], clear: ["What to bring"], next: ["Book 2 seats"], want: "about" },
  { id: "deal", group: "about", ask: "Is this actually a good deal?", concern: "Am I really saving?", block: "reply", ctx: "supper-club",
    how: ["Compare the open-seat price with the regular price.", "Show the saving in points and dollars."], clear: ["Regular price", "Saving"], next: ["Book 2 seats", "Cheaper"], want: "about" },
  { id: "compare", group: "about", ask: "Which is better, this or the sauna?", concern: "I can't choose.", block: "one", ctx: "reformer-9",
    how: ["Put the two side by side: time, price, distance.", "Give a pick and why."], clear: ["Both prices", "Both times"], next: ["Book this one", "Book the other"], want: "about" },
  { id: "cheaper", group: "about", ask: "Anything similar but cheaper?", concern: "I like it, but not the price.", block: "picks", ctx: "late-set",
    how: ["Show two cheaper ones like it."], clear: ["Price difference"], next: ["Book one", "Watch this one"], want: "similar" },

  /* ---------- Buying and paying ---------- */
  { id: "book", group: "buy", ask: "Book 2 seats", concern: "Just do it.", block: "order", ctx: "reformer-9",
    how: ["Save the seats for 10 minutes.", "Show the order card right away.", "Nothing is charged until Pay."],
    clear: ["Which event and time", "2 seats", "Total in points or cash", "Countdown"], next: ["Pay", "Cancel"], want: "hold" },
  { id: "howmuch", group: "buy", ask: "How much is it in points?", concern: "What does it cost me?", block: "reply", ctx: "wheel-101",
    how: ["Give points and cash for the seats asked.", "Show the balance after."], clear: ["Points price", "Cash price", "Balance after"], next: ["Book 2 seats"], want: "about" },
  { id: "mix", group: "buy", ask: "Can I use points and cash together?", concern: "I don't have enough points.", block: "order",
    how: ["Show the split on the order card.", "Points first, the rest in cash."], clear: ["Points part", "Cash part", "Total"], next: ["Pay"], want: "faq" },
  { id: "split", group: "buy", ask: "Can my friend pay for their seat?", concern: "I don't want to front it.", block: "order",
    how: ["Say if splitting is supported [?].", "If not, book 1 seat each."], clear: ["Who pays what"], next: ["Book 1 seat"], want: "faq" },
  { id: "changetime", group: "buy", setup: "order", ask: "Make it the 7:30 instead", concern: "I picked the wrong time.", block: "order",
    how: ["Update the open order to the new time.", "Same price shown again."], clear: ["New time", "Price unchanged or changed"], next: ["Pay"], want: "faq" },
  { id: "addseat", group: "buy", setup: "order", ask: "Add one more seat", concern: "Someone else is coming.", block: "order",
    how: ["Change seats with − and + on the order card, or just say it.", "Check seats left, update the total."], clear: ["New seat count", "New total"], next: ["Pay"], want: "faq" },

  /* ---------- After booking ---------- */
  { id: "ticket", group: "after", setup: "paid", ask: "Where's my confirmation?", concern: "I need it at the door.", block: "done",
    how: ["Show the confirmation code.", "Link to the receipt."], clear: ["Code", "Time and place"], next: ["View receipt", "Directions"], want: "faq" },
  { id: "cancelbooking", group: "after", setup: "paid", ask: "Cancel my booking", concern: "I can't make it.", block: "reply",
    how: ["Name the booking.", "State the refund rule.", "Ask before cancelling."], clear: ["What gets refunded", "Points or cash back"], next: ["Yes, cancel", "Keep it"], want: "faq" },
  { id: "refund", group: "after", ask: "Did I get my refund?", concern: "Where's my money?", block: "reply",
    how: ["Show refund status and where it went back."], clear: ["Amount", "Back to points or card"], next: ["View receipt"], want: "faq" },
  { id: "late", group: "after", ask: "I'm running 15 minutes late", concern: "Will I lose my seat?", block: "reply",
    how: ["Say the venue's late policy [?].", "Offer to message the venue [?]."], clear: ["Late policy"], next: ["Directions"], want: "faq" },
  { id: "calendar", group: "after", setup: "paid", ask: "Add it to my calendar", concern: "I'll forget.", block: "reply",
    how: ["Add the event with address and time.", "Confirm it's added."], clear: ["Time", "Address"], next: ["Directions"], want: "faq" },
  { id: "failed", group: "after", ask: "(The booking failed on the venue's site)", concern: "Was I charged?", block: "reply",
    how: ["Say it failed and that the payment is refunded.", "Offer the next best seat."], clear: ["Nothing charged / refunded", "Alternatives"], next: ["Book the next one"], want: "faq" },
  { id: "expired", group: "after", ask: "(The 10 minutes ran out)", concern: "Did I lose it?", block: "reply",
    how: ["Say the seats were let go and nothing was charged.", "Offer to try again if still open."], clear: ["Nothing charged", "Still open or not"], next: ["Try again"], want: "faq" },

  /* ---------- Watches ---------- */
  { id: "watchcat", group: "watch", ask: "Watch for a pottery class Thursday night", concern: "Nothing's open yet.", block: "watch",
    how: ["Write the watch as one sentence.", "Ask: save a seat, or just tell me."], clear: ["What, when, where, price limit"], next: ["Edit", "Stop watching"], want: "rule" },
  { id: "watchthis", group: "watch", ask: "Tell me when they open seats again", concern: "This one's full.", block: "watch", ctx: "reformer-9",
    how: ["Watch that venue.", "Defaults: next week, 2 seats, under the regular price."], clear: ["Which venue", "When I'll hear"], next: ["Edit", "Something similar"], want: "watch" },
  { id: "auto", group: "watch", ask: "Book it for me if a tufting class opens", concern: "I don't want to keep checking.", block: "watch",
    how: ["Watch and save the seat when one opens.", "Never pay without my tap."], clear: ["That I still tap to pay"], next: ["Edit"], want: "rule" },
  { id: "stop", group: "watch", ask: "Stop watching pottery", concern: "I'm not interested anymore.", block: "reply",
    how: ["Name the watch.", "Turn it off and confirm."], clear: ["Which watch stopped"], next: ["Watch something else"], want: "faq" },

  /* ---------- Points, cash and value ---------- */
  { id: "balance", group: "value", ask: "How many points do I have?", concern: "What can I afford?", block: "reply",
    how: ["Points and Bilt Cash balance.", "One thing it covers right now."], clear: ["Points", "Bilt Cash", "Expiring amount"], next: ["Use my points"], want: "faq" },
  { id: "pointvalue", group: "value", ask: "Is it better to use points or cash?", concern: "Am I wasting points?", block: "reply",
    how: ["Here 100 points = $1 either way.", "Say when cash makes more sense [?]."], clear: ["Same value both ways"], next: ["Pay with points", "Pay with cash"], want: "faq" },
  { id: "whycheap", group: "value", ask: "Why is it so cheap?", concern: "Is something wrong with it?", block: "reply",
    how: ["Explain open seats: unsold seats the venue released.", "Same event, same seat."], clear: ["Regular price", "Why it's discounted"], next: ["Book 2 seats"], want: "faq" },
  { id: "holdcharge", group: "value", ask: "Am I charged when you save seats?", concern: "I don't want surprise charges.", block: "reply",
    how: ["No. Saving keeps seats 10 minutes. Only Pay charges."], clear: ["Saving is free", "Pay is the only charge"], next: ["Got it"], want: "faq" },

  /* ---------- Trust and worries ---------- */
  { id: "legit", group: "trust", ask: "Is this a real booking with the venue?", concern: "Will they have my name?", block: "reply",
    how: ["Say who books it (Bilt partner or the venue's own site).", "Show the confirmation code after."], clear: ["Who confirms it"], next: ["Book 2 seats"], want: "faq" },
  { id: "consent", group: "trust", ask: "Will you ever book without asking me?", concern: "I want control.", block: "reply",
    how: ["No. I can save seats; you always tap Pay."], clear: ["You always confirm"], next: ["Set up a watch"], want: "faq" },
  { id: "data", group: "trust", ask: "What do you know about me?", concern: "Privacy.", block: "reply",
    how: ["List what's used: home area, past bookings, saved places.", "How to turn it off [?]."], clear: ["What's used and why"], next: ["Settings"], want: "faq" },

  /* ---------- Outside Open Seats ---------- */
  { id: "dinner", group: "outside", ask: "Book dinner for 2 at 8", concern: "I want a table, not a class.", block: "reply",
    how: ["Say this is Bilt Dining, not Open Seats.", "Offer to hand off, and ask before booking."], clear: ["That it's a different product", "Nothing booked yet"], next: ["Open Bilt Dining"], want: "faq" },
  { id: "rent", group: "outside", ask: "Pay my rent", concern: "Just do it here.", block: "reply",
    how: ["Say I can't pay rent here.", "Link to where they can."], clear: ["Where to go"], next: ["Find something instead"], want: "other" },
  { id: "freeze", group: "outside", ask: "Freeze my card", concern: "I lost my card.", block: "reply",
    how: ["Point to the Bilt app's card settings.", "Never do it without a clear yes [?]."], clear: ["Where to go"], next: ["Open Wallet"], want: "faq" },

  /* ---------- Small talk and slips ---------- */
  { id: "hi", group: "talk", ask: "Hi", concern: "Just opened it.", block: "reply", how: ["Say what I do in one line.", "Starter chips."], clear: [], next: ["Tonight", "Use my points"], want: "other" },
  { id: "thanks", group: "talk", ask: "Thanks!", concern: "Done for now.", block: "reply", how: ["Short reply.", "No prompts: they're done."], clear: [], next: [], want: "other" },
  { id: "nevermind", group: "talk", setup: "order", ask: "Actually never mind", concern: "Changed my mind.", block: "reply", how: ["Let go of anything saved.", "Say nothing was charged."], clear: ["Nothing charged"], next: ["Start over"], want: "faq" },
  { id: "nonsense", group: "talk", ask: "asdfgh", concern: "Typo.", block: "reply", how: ["Say I didn't quite get that.", "Starter chips, the only time they show besides a hello."], clear: [], next: ["Tonight", "Date night"], want: "other" },
];
