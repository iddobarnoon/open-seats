/* Watching: one list, two lanes (Kaya, Dec 12: "proactive, but ... also user-set tracking alerts").
   Modeled on ChatGPT, where proactive updates (Pulse) were folded back into user-set Scheduled Tasks.
   - "you": watches the member set. Only these can hold a seat (30 min, nothing charged, member approves).
   - "concierge": picks the concierge noticed. They only ever tell you, on your alert setting. "Watch this" moves one
     into your lane. A watch that's ignored 3 times in a row pauses and asks "Still want this?". Cap of 10. Sample data. */
export type Watch = {
  id: string;
  lane: "you" | "concierge";
  what: string;
  detail: string; // when · where · price · seats
  action: "hold" | "tell";
  status: "watching" | "paused";
  note: string; // last activity, or why the concierge picked it
};

export const WATCH_CAP = 10;

export const WATCHES: Watch[] = [
  { id: "w1", lane: "you", what: "Pottery or tufting", detail: "Thursdays 5 to 9 PM · near home · up to $70 · 1 seat", action: "hold", status: "watching", note: "Held a seat last Thursday · you booked it" },
  { id: "w2", lane: "you", what: "Kiln & Co.", detail: "Any open seat · 2 seats · up to $80", action: "tell", status: "watching", note: "No match yet this week" },
  { id: "w3", lane: "you", what: "Still Point Pilates", detail: "If a seat drops under $25 · any day", action: "tell", status: "watching", note: "Told you twice · last one Tuesday" },
  { id: "w4", lane: "you", what: "Comedy", detail: "Fridays after 8 · under $30", action: "tell", status: "paused", note: "Paused after 3 alerts you didn’t open" },
  { id: "p1", lane: "concierge", what: "Sauna nights in Williamsburg", detail: "Weeknights · under $40", action: "tell", status: "watching", note: "You picked sauna and held one last week" },
  { id: "p2", lane: "concierge", what: "Small live music", detail: "Weeknights after 8 · near home", action: "tell", status: "watching", note: "You liked two late sets" },
  { id: "p3", lane: "concierge", what: "Supper clubs", detail: "Weekends · 1 seat", action: "tell", status: "watching", note: "From your onboarding picks" },
];
