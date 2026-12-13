/* Merchant sample data for Kiln & Co. Not real studio numbers. Demand from members' watches is totals only. */

export type Cls = { id: string; time: string; name: string; booked: number; cap: number; release: boolean; price: number; usual: number };
export const START: Cls[] = [
  { id: "c1", time: "5:30 PM", name: "Hand-building basics", booked: 11, cap: 12, release: false, price: 70, usual: 11 },
  { id: "c2", time: "7:30 PM", name: "Wheel throwing for beginners", booked: 7, cap: 12, release: true, price: 70, usual: 10 },
  { id: "c3", time: "9:00 PM", name: "Glaze night", booked: 3, cap: 10, release: false, price: 55, usual: 7 },
];

export type Guest = { n: string; tier: string; visits: number; spend: number; via: string; note: string; cls: string | null; last: string };
export const GUESTS: Guest[] = [
  { n: "Maya R.", tier: "Gold", visits: 1, spend: 42, via: "Open Seats · tonight's release", note: "First time at the wheel", cls: "c2", last: "Tonight" },
  { n: "Jordan K.", tier: "Silver", visits: 3, spend: 186, via: "Concierge", note: "Prefers a wheel by the window", cls: "c2", last: "Tonight" },
  { n: "Priya S.", tier: "Platinum", visits: 1, spend: 84, via: "Open Seats · tonight's release", note: "Booking for 2", cls: "c2", last: "Tonight" },
  { n: "Sam T.", tier: "Blue", visits: 6, spend: 402, via: "Direct", note: "Regular, Tuesday glaze nights", cls: "c3", last: "Tonight" },
  { n: "Lena W.", tier: "Gold", visits: 2, spend: 97, via: "Open Seats · watch match", note: "Gluten free (snack table)", cls: "c3", last: "Tonight" },
  { n: "Diego M.", tier: "Silver", visits: 4, spend: 251, via: "Direct", note: "Bought a 5-class pack", cls: null, last: "Dec 3" },
  { n: "Hana O.", tier: "Gold", visits: 1, spend: 49, via: "Open Seats · tonight's release", note: "Came with a friend from Alder & Pine", cls: null, last: "Dec 10" },
  { n: "Ravi P.", tier: "Blue", visits: 9, spend: 640, via: "Direct", note: "Open studio member", cls: null, last: "Dec 9" },
];

export const BUILDINGS = [
  { name: "Alder & Pine Lofts", mi: "0.3 mi", res: 186, rent: "$3.6k", visits: 41, spend: 2870, fresh: 42 },
  { name: "Marlowe Court", mi: "0.5 mi", res: 545, rent: "$3.4k", visits: 63, spend: 4410, fresh: 34 },
  { name: "The Franklin", mi: "0.7 mi", res: 312, rent: "$3.9k", visits: 18, spend: 1260, fresh: 61 },
];

export const DEMAND = [
  { what: "Pottery, Thursday evenings", n: 38, note: "most under $70" },
  { what: "Wheel throwing, weekend mornings", n: 24, note: "half want 2 seats" },
  { what: "Classes for 2", n: 17, note: "date nights, mostly Fri" },
];

/* Watching members within a mile, by day and time of day. Totals only. */
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const SLOTS = ["Morning", "Afternoon", "Evening"];
export const HEAT = [
  [2, 1, 6], [1, 2, 9], [3, 2, 11], [2, 4, 38], [1, 3, 21], [24, 12, 8], [19, 9, 4],
];

export const SALES = [
  { when: "Thu Dec 10 · 7:30 PM", cls: "Wheel throwing", seats: 3, price: 49, why: "Released 3h before. 2 were watch matches." },
  { when: "Thu Dec 10 · 9:00 PM", cls: "Glaze night", seats: 2, price: 39, why: "Bilt Cash bonus on a slow slot." },
  { when: "Tue Dec 8 · 7:30 PM", cls: "Wheel throwing", seats: 4, price: 49, why: "Boosted to Marlowe Court." },
  { when: "Sat Dec 5 · 10 AM", cls: "Open studio", seats: 0, price: 0, why: "Never released. Your rule." },
];

export const osPrice = (c: Cls, floor: number) => Math.max(floor, Math.round(c.price * 0.7));
export const initials = (n: string) => n.split(" ").map((x) => x[0]).join("");

/* Front desk roster for tonight. Source is what the studio's booking system already records. */
export type Seat = { id: string; n: string; cls: string; via: "Open Seats" | "Direct" | "Class pack" | "ClassPass"; first?: boolean; status: "booked" | "in" | "noshow" | "cancelled" };
export const ROSTER: Seat[] = [
  { id: "r1", n: "Ana L.", cls: "c1", via: "Class pack", status: "in" },
  { id: "r2", n: "Ben C.", cls: "c1", via: "Direct", status: "in" },
  { id: "r3", n: "Chloe P.", cls: "c1", via: "ClassPass", status: "booked" },
  { id: "r4", n: "Maya R.", cls: "c2", via: "Open Seats", first: true, status: "booked" },
  { id: "r5", n: "Jordan K.", cls: "c2", via: "Direct", status: "booked" },
  { id: "r6", n: "Priya S.", cls: "c2", via: "Open Seats", first: true, status: "booked" },
  { id: "r7", n: "Theo W.", cls: "c2", via: "ClassPass", status: "booked" },
  { id: "r8", n: "Sam T.", cls: "c3", via: "Class pack", status: "booked" },
  { id: "r9", n: "Lena W.", cls: "c3", via: "Open Seats", status: "booked" },
  { id: "r10", n: "Omar F.", cls: "c3", via: "Direct", status: "booked" },
];

/* Nearby businesses that share guests with the studio. Fictional names; counts are totals only. */
export const PARTNERS = [
  { name: "Steam & Stone", kind: "Sauna and cold plunge", shared: 23, idea: "Class + plunge perk on slow weeknights" },
  { name: "Halfmoon Café", kind: "Coffee, two doors down", shared: 18, idea: "Coffee after class for first-timers" },
];

/* Members whose watches or hold rules fit each class tonight (totals only), and how many of them accept at or above
   the studio's floor. This is the "who's waiting" view a studio sees before releasing. Sample numbers. */
export const WAITING: Record<string, { n: number; atFloor: number }> = { c1: { n: 3, atFloor: 2 }, c2: { n: 9, atFloor: 7 }, c3: { n: 12, atFloor: 9 } };
export const PLEDGE_GOAL = 8;
