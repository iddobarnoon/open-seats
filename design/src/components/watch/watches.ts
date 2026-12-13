/* Watching (Kaya, Dec 13, after reading how ChatGPT's Scheduled tasks work). Four separate things:
   - Watch: what the member asked for. Edited, paused, deleted. Lives on its own, not inside a chat.
   - Check: one look for seats. Most find nothing and never alert anyone.
   - Match: a seat that fits a watch. It runs out: open → saved for you → booked, passed or gone.
   - Alert: a push or email pointing at a match. Dismissing it never deletes the match.
   Two lanes: "you" (watches the member set; only these can save a seat, 10 minutes, nothing charged) and
   "concierge" (suggested watches, always labeled with why, they only tell). Sample data, all made up. */
export type WatchStatus = "watching" | "paused" | "attention" | "done";
export type Watch = {
  id: string;
  lane: "you" | "concierge";
  what: string;
  detail: string; // when · where · price · seats
  action: "hold" | "tell";
  status: WatchStatus;
  note: string; // last activity, or why the concierge suggested it
  answers?: [string, string][]; // the setup answers, as the form sent them
  checked?: string; // when it last looked
  checks?: number; // looks since it started
  matches?: number;
  started?: string;
  problem?: string; // why it needs attention
};

export const WATCH_CAP = 10;

export const WATCHES: Watch[] = [
  { id: "w1", lane: "you", what: "Pottery or tufting", detail: "Thursdays 5 to 9 PM · near home · up to $70 · 1 seat", action: "hold", status: "watching", note: "Saved a seat last Thursday · you booked it", checked: "4 min ago", checks: 412, matches: 3, started: "Nov 20",
    answers: [["Looking for", "Pottery or tufting"], ["Day", "Thursday"], ["Time", "5–9 PM"], ["Where", "Near home"], ["Seats", "1 seat"], ["Price", "Up to $70 a seat"], ["When one opens", "Save seats for 10 min, then I pay"], ["Ends", "Until I stop it"]] },
  { id: "w2", lane: "you", what: "Kiln & Co.", detail: "Any open seat · 2 seats · up to $80", action: "tell", status: "watching", note: "No match yet this week", checked: "4 min ago", checks: 188, matches: 1, started: "Dec 2",
    answers: [["Looking for", "Kiln & Co."], ["Day", "Any day"], ["Time", "Any time"], ["Where", "Greenpoint"], ["Seats", "2 seats"], ["Price", "Up to $80 a seat"], ["When one opens", "Just tell me"], ["Ends", "Once I book one"]] },
  { id: "w3", lane: "you", what: "Still Point Pilates", detail: "If a seat drops under $25 · any day", action: "tell", status: "attention", note: "Stopped checking 2 hours ago", problem: "Your Bilt sign-in expired, so I can't check prices against your points. Sign in again to keep watching.", checked: "2 hours ago", checks: 96, matches: 2, started: "Dec 6",
    answers: [["Looking for", "Still Point Pilates"], ["Day", "Any day"], ["Time", "Any time"], ["Where", "Fort Greene"], ["Seats", "1 seat"], ["Price", "Up to $25 a seat"], ["When one opens", "Just tell me"], ["Ends", "Until I stop it"]] },
  { id: "w4", lane: "you", what: "Comedy", detail: "Fridays after 8 · under $30", action: "tell", status: "paused", note: "Paused after 3 alerts you didn’t open", checked: "Dec 6", checks: 140, matches: 3, started: "Nov 28",
    answers: [["Looking for", "Comedy"], ["Day", "Friday"], ["Time", "After 8 PM"], ["Where", "Near home"], ["Seats", "2 seats"], ["Price", "Up to $30 a seat"], ["When one opens", "Just tell me"], ["Ends", "Until I stop it"]] },
  { id: "w5", lane: "you", what: "Ramen class for 2", detail: "This weekend · up to $45 · 2 seats", action: "hold", status: "done", note: "Booked Dec 7 · watch ended like you asked", checked: "Dec 7", checks: 61, matches: 1, started: "Dec 4",
    answers: [["Looking for", "Cooking"], ["Day", "This weekend"], ["Time", "Any time"], ["Where", "Near home"], ["Seats", "2 seats"], ["Price", "Up to $45 a seat"], ["When one opens", "Save seats for 10 min, then I pay"], ["Ends", "Once I book one"]] },
  { id: "p1", lane: "concierge", what: "Sauna nights in Williamsburg", detail: "Weeknights · under $40", action: "tell", status: "watching", note: "You picked sauna and saved one last week" },
  { id: "p2", lane: "concierge", what: "Small live music", detail: "Weeknights after 8 · near home", action: "tell", status: "watching", note: "You liked two late sets" },
  { id: "p3", lane: "concierge", what: "Supper clubs", detail: "Weekends · 1 seat", action: "tell", status: "watching", note: "From your onboarding picks" },
];

/* Activity: every match, reminder and suggestion, newest first. Quiet checks are rolled into one line per day. */
export type MatchState = "open" | "saved" | "booked" | "passed" | "gone";
export type Activity =
  | { id: string; kind: "match"; day: "Today" | "Yesterday" | "Earlier"; at: string; watch: string; listing: string; slot: string; seats: number; state: MatchState; unread?: boolean; why: string }
  | { id: string; kind: "reminder"; day: "Today" | "Yesterday" | "Earlier"; at: string; title: string; body: string; unread?: boolean }
  | { id: string; kind: "pick"; day: "Today" | "Yesterday" | "Earlier"; at: string; title: string; body: string; because: string; unread?: boolean }
  | { id: string; kind: "quiet"; day: "Today" | "Yesterday" | "Earlier"; at: string; checks: number; watches: number }
  | { id: string; kind: "problem"; day: "Today" | "Yesterday" | "Earlier"; at: string; watch: string; body: string; unread?: boolean };

export const ACTIVITY: Activity[] = [
  { id: "a1", kind: "match", day: "Today", at: "6:12 PM", watch: "w1", listing: "wheel-101", slot: "Thu 7:30 PM", seats: 1, state: "saved", unread: true, why: "Pottery · Thursday 7:30 · near home · $42, under $70" },
  { id: "a2", kind: "problem", day: "Today", at: "4:05 PM", watch: "w3", body: "Still Point Pilates stopped: your Bilt sign-in expired.", unread: true },
  { id: "a3", kind: "match", day: "Today", at: "2:40 PM", watch: "w2", listing: "wheel-101", slot: "Sat 11:00 AM", seats: 2, state: "open", unread: true, why: "Kiln & Co. · 2 seats · $42, under $80" },
  { id: "a4", kind: "quiet", day: "Today", at: "All day", checks: 96, watches: 3 },
  { id: "a5", kind: "pick", day: "Today", at: "9:00 AM", title: "3 sauna nights this week", body: "Bathhouse Row has open seats Tuesday and Thursday.", because: "you saved a sauna seat last week" },
  { id: "a6", kind: "match", day: "Yesterday", at: "8:20 PM", watch: "w3", listing: "reformer-9", slot: "Fri 7:00 AM", seats: 1, state: "gone", why: "Still Point Pilates · $22, under $25" },
  { id: "a7", kind: "reminder", day: "Yesterday", at: "5:30 PM", title: "Late set starts in 2 hours", body: "Third Rail, 9:30 PM · 2 seats · your ticket is in Receipts." },
  { id: "a8", kind: "match", day: "Yesterday", at: "11:02 AM", watch: "w4", listing: "open-mic", slot: "Fri 8:30 PM", seats: 2, state: "passed", why: "Comedy · Friday after 8 · under $30" },
  { id: "a9", kind: "quiet", day: "Yesterday", at: "All day", checks: 288, watches: 4 },
  { id: "a10", kind: "match", day: "Earlier", at: "Dec 7", watch: "w5", listing: "ramen-class", slot: "Sat 2:00 PM", seats: 2, state: "booked", why: "Cooking · this weekend · 2 seats · under $45" },
  { id: "a11", kind: "match", day: "Yesterday", at: "7:05 PM", watch: "w1", listing: "tuft-rug", slot: "Thu 6:00 PM", seats: 1, state: "gone", why: "Tufting · Thursday 6:00 · near home · $48, under $70" },
  { id: "a12", kind: "match", day: "Earlier", at: "Dec 5", watch: "w1", listing: "wheel-101", slot: "Thu 7:30 PM", seats: 1, state: "booked", why: "Pottery · Thursday 7:30 · near home · $42, under $70" },
  { id: "a13", kind: "reminder", day: "Today", at: "6:14 PM", title: "Saved seat running out", body: "Kiln & Co., Thu 7:30 PM", unread: true },
  { id: "a14", kind: "match", day: "Yesterday", at: "1:15 PM", watch: "w2", listing: "wheel-101", slot: "Fri 7:30 PM", seats: 2, state: "gone", why: "Kiln & Co. · 2 seats · $42, under $80" },
  { id: "a15", kind: "pick", day: "Yesterday", at: "9:00 AM", title: "Late sets this week", body: "Third Rail has a trio Thursday and a quartet Saturday.", because: "you liked two late sets" },
];
