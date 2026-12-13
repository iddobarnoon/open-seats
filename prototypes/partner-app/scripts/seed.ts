/* Seeds data/open-seats.db with simulated NYC studio data.
 * Everything here is SIMULATED: studios, classes, fill rates, demand signals,
 * visit history and card-spend aggregates. Times are relative to "now" so the
 * demo always has a class starting within 48 hours. Run: npm run seed */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DDL } from "../src/db/ddl";
import { nyDate, nyParts, POINT_VALUE_USD } from "../src/lib/time";

const DB_DIR = path.join(process.cwd(), "data");
fs.mkdirSync(DB_DIR, { recursive: true });
const db = new Database(path.join(DB_DIR, "open-seats.db"));
db.exec(DDL);

// deterministic RNG so every seed looks the same
let s = 42;
const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
let s2 = 7919;
const randExtra = () => ((s2 = (s2 * 1664525 + 1013904223) % 4294967296) / 4294967296);
const id = (p: string) => `${p}_${crypto.randomBytes(5).toString("hex")}`;
const ref = (x: string) => crypto.createHash("sha256").update(`member:${x}`).digest("hex").slice(0, 16);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

const now = new Date();
const today = nyParts(now);
const tomorrowDow = (today.dow + 1) % 7;

type Tpl = { title: string; dow: number; hour: number; cap: number; price: number; material: number; fill: number; noise?: number };
type StudioSeed = {
  key: string; name: string; category: string; neighborhood: string; lat: number; lng: number;
  partner: boolean; nos?: boolean; tool: string; minPts: number; maxSeats: number; discount: number; window?: number; bonus?: number;
  blackout: { dow: number; startHour: number; endHour: number }[]; templates: Tpl[];
  // More of the weekly timetable. Seeded from its own random stream, without visit history,
  // so adding classes here does not change any other seeded number.
  extra?: Tpl[];
};

const studios: StudioSeed[] = [
  {
    key: "kiln", name: "Kiln & Co. Ceramics", category: "pottery", neighborhood: "East Village",
    lat: 40.7265, lng: -73.9815, partner: true, tool: "Square", minPts: 2400, maxSeats: 4, discount: 0.22,
    blackout: [{ dow: 6, startHour: 10, endHour: 14 }],
    templates: [
      // The demo class: tomorrow evening wheel class, chronically ~40% full.
      { title: "Wheel Throwing Basics", dow: tomorrowDow, hour: 19, cap: 10, price: 45, material: 6, fill: 0.4, noise: 0.06 },
      { title: "Hand-Building Night", dow: 2, hour: 18, cap: 8, price: 55, material: 9, fill: 0.88 },
      { title: "Saturday Wheel Intensive", dow: 6, hour: 11, cap: 10, price: 65, material: 9, fill: 0.97 },
    ],
    extra: [
      { title: "Open Studio", dow: 1, hour: 11, cap: 12, price: 35, material: 4, fill: 0.3 },
      { title: "Wheel Throwing Basics", dow: 1, hour: 18, cap: 10, price: 45, material: 6, fill: 0.74 },
      { title: "Glazing Workshop", dow: 2, hour: 11, cap: 8, price: 50, material: 8, fill: 0.36 },
      { title: "Open Studio", dow: 3, hour: 14, cap: 12, price: 35, material: 4, fill: 0.26 },
      { title: "Wheel Throwing Basics", dow: 3, hour: 18, cap: 10, price: 45, material: 6, fill: 0.7 },
      { title: "Midday Hand-Building", dow: 4, hour: 13, cap: 8, price: 50, material: 9, fill: 0.32 },
      { title: "Date Night Wheel", dow: 4, hour: 19, cap: 10, price: 70, material: 9, fill: 0.96 },
      { title: "Wheel Throwing Basics", dow: 5, hour: 18, cap: 10, price: 45, material: 6, fill: 0.9 },
      { title: "Family Clay", dow: 6, hour: 15, cap: 12, price: 40, material: 5, fill: 0.86 },
      { title: "Open Studio", dow: 0, hour: 14, cap: 12, price: 35, material: 4, fill: 0.55 },
    ],
  },
  {
    key: "forge", name: "Forge Strength Club", category: "fitness", neighborhood: "Lower East Side",
    lat: 40.7189, lng: -73.9884, partner: true, tool: "Mindbody", minPts: 1600, maxSeats: 5, discount: 0.25, window: 24, bonus: 0.05,
    blackout: [],
    templates: [
      // Chronically under half full: the "shift" candidate.
      { title: "Midday Strength 45", dow: 1, hour: 11, cap: 16, price: 32, material: 0, fill: 0.34 },
      { title: "Sunrise HIIT", dow: 3, hour: 7, cap: 16, price: 32, material: 0, fill: 0.81 },
      { title: "Friday Barbell Club", dow: 5, hour: 18, cap: 14, price: 35, material: 0, fill: 0.9 },
      { title: "Sunday Mobility", dow: 0, hour: 12, cap: 16, price: 30, material: 0, fill: 0.62 },
    ],
    extra: [
      { title: "Sunrise HIIT", dow: 1, hour: 7, cap: 16, price: 32, material: 0, fill: 0.8 },
      { title: "Barbell Club", dow: 1, hour: 18, cap: 14, price: 35, material: 0, fill: 0.92 },
      { title: "Sunrise HIIT", dow: 2, hour: 7, cap: 16, price: 32, material: 0, fill: 0.78 },
      { title: "Midday Strength 45", dow: 2, hour: 12, cap: 16, price: 32, material: 0, fill: 0.3 },
      { title: "Conditioning", dow: 2, hour: 18, cap: 16, price: 32, material: 0, fill: 0.88 },
      { title: "Midday Strength 45", dow: 3, hour: 12, cap: 16, price: 32, material: 0, fill: 0.32 },
      { title: "Barbell Club", dow: 3, hour: 18, cap: 14, price: 35, material: 0, fill: 0.9 },
      { title: "Sunrise HIIT", dow: 4, hour: 7, cap: 16, price: 32, material: 0, fill: 0.8 },
      { title: "Midday Strength 45", dow: 4, hour: 12, cap: 16, price: 32, material: 0, fill: 0.36 },
      { title: "Conditioning", dow: 4, hour: 18, cap: 16, price: 32, material: 0, fill: 0.85 },
      { title: "Sunrise HIIT", dow: 5, hour: 7, cap: 16, price: 32, material: 0, fill: 0.7 },
      { title: "Saturday Strength", dow: 6, hour: 9, cap: 16, price: 34, material: 0, fill: 0.95 },
      { title: "Mobility & Stretch", dow: 6, hour: 11, cap: 16, price: 30, material: 0, fill: 0.5 },
      { title: "Sunday Strength", dow: 0, hour: 10, cap: 16, price: 34, material: 0, fill: 0.7 },
    ],
  },
  {
    key: "inkpress", name: "Ink & Press Print Shop", category: "printmaking", neighborhood: "Lower East Side",
    lat: 40.7203, lng: -73.9902, partner: true, nos: false, tool: "Acuity", minPts: 2800, maxSeats: 3, discount: 0.2, window: 72, bonus: 0.15,
    blackout: [],
    templates: [
      { title: "Intro to Screen Printing", dow: 4, hour: 19, cap: 8, price: 70, material: 12, fill: 0.55 },
      { title: "Linocut Sunday", dow: 0, hour: 14, cap: 8, price: 60, material: 8, fill: 0.92 },
      { title: "Risograph Zines", dow: (today.dow + 2) % 7, hour: 18, cap: 6, price: 50, material: 7, fill: 0.48 },
    ],
  },
  {
    key: "tompkins", name: "Tompkins Ride", category: "fitness", neighborhood: "East Village",
    lat: 40.7268, lng: -73.9835, partner: true, tool: "Mindbody", minPts: 1800, maxSeats: 4, discount: 0.2,
    blackout: [],
    templates: [
      // Reliably full: the engine must never discount these.
      { title: "Rhythm Ride 45", dow: tomorrowDow, hour: 18, cap: 24, price: 36, material: 0, fill: 0.97 },
      { title: "Climb & Sprint", dow: 2, hour: 7, cap: 24, price: 36, material: 0, fill: 0.93 },
      { title: "Weekend Endurance", dow: 6, hour: 9, cap: 24, price: 38, material: 0, fill: 0.99 },
    ],
  },
  {
    key: "pilates", name: "Avenue A Pilates", category: "fitness", neighborhood: "East Village",
    lat: 40.7247, lng: -73.9822, partner: false, tool: "Mindbody", minPts: 2000, maxSeats: 3, discount: 0.2,
    blackout: [],
    templates: [
      { title: "Reformer Flow", dow: 1, hour: 18, cap: 10, price: 42, material: 0, fill: 0.86 },
      { title: "Reformer Basics", dow: 4, hour: 12, cap: 10, price: 42, material: 0, fill: 0.58 },
    ],
  },
  {
    key: "kitchen", name: "Orchard Street Kitchen", category: "cooking", neighborhood: "Lower East Side",
    lat: 40.7195, lng: -73.9897, partner: false, tool: "Acuity", minPts: 3600, maxSeats: 4, discount: 0.18,
    blackout: [],
    templates: [
      { title: "Hand-Pulled Noodles", dow: 3, hour: 19, cap: 12, price: 85, material: 18, fill: 0.74 },
      { title: "Dumpling Workshop", dow: 6, hour: 13, cap: 12, price: 80, material: 15, fill: 0.95 },
    ],
  },
  {
    key: "rugroom", name: "Rug Room Tufting", category: "tufting", neighborhood: "Lower East Side",
    lat: 40.7152, lng: -73.9868, partner: false, tool: "Square", minPts: 6000, maxSeats: 2, discount: 0.15,
    blackout: [],
    // Weekend daytime only: no evening tufting anywhere nearby.
    templates: [
      { title: "Tufted Mirror Workshop", dow: 6, hour: 12, cap: 8, price: 120, material: 35, fill: 0.9 },
      { title: "Rug Tufting 101", dow: 0, hour: 11, cap: 8, price: 135, material: 40, fill: 0.85 },
    ],
  },
];

const insStudio = db.prepare(`INSERT INTO studio VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,0.7)`);
const insSession = db.prepare(`INSERT INTO class_session (id, studio_id, title, category, starts_at, capacity, booked, cash_price, material_cost_per_seat, slot_key) VALUES (?,?,?,?,?,?,?,?,?,?)`);
const insListing = db.prepare(`INSERT INTO listing VALUES (?,?,?,?,?,?,?,?,?)`);
const insBooking = db.prepare(`INSERT INTO booking VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const insVisit = db.prepare(`INSERT INTO visit_history VALUES (?,?,?,?)`);
const insSignal = db.prepare(`INSERT INTO demand_signal VALUES (?,?,?,?,?,?,?,?)`);
const insAgg = db.prepare(`INSERT INTO merchant_aggregate VALUES (?,?,?,?,?)`);

// Share of final bookings already in by N days before class.
const curve = (days: number) => (days <= 0.25 ? 0.95 : days <= 1 ? 0.8 : days <= 2 ? 0.7 : days <= 4 ? 0.55 : days <= 7 ? 0.4 : 0.25);

const WEEKS_BACK = 6;
const WEEKS_AHEAD = 2;
let phoneN = 10;

db.transaction(() => {
  for (const st of studios) {
    const studioId = `studio_${st.key}`;
    insStudio.run(studioId, st.name, st.category, st.neighborhood, st.lat, st.lng, st.partner ? 1 : 0, st.tool,
      st.minPts, st.maxSeats, st.discount, JSON.stringify(st.blackout), `(917) 555-01${phoneN++}`, st.window ?? 48, st.bonus ?? 0.1, st.partner && st.nos !== false ? 1 : 0);

    const extra = new Set(st.extra ?? []);
    for (const t of [...st.templates, ...extra]) {
      const rnd = extra.has(t) ? randExtra : rand;
      const slotKey = `${studioId}|${t.title}|${t.dow}|${t.hour}`;
      // find this week's occurrence (may be in the past)
      const deltaToDow = (t.dow - today.dow + 7) % 7;
      for (let w = -WEEKS_BACK; w <= WEEKS_AHEAD; w++) {
        const day = new Date(Date.UTC(today.y, today.m, today.d + deltaToDow + 7 * w));
        const startsAt = nyDate(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), t.hour);
        const days = (startsAt.getTime() - now.getTime()) / 86400000;
        if (days > WEEKS_AHEAD * 7) continue;
        const finalFill = clamp(t.fill + (rnd() - 0.5) * (t.noise ?? 0.14), 0.1, 1);
        const finalBooked = Math.round(t.cap * finalFill);
        const booked = days < 0 ? finalBooked : Math.min(t.cap, Math.round(finalBooked * curve(days)));
        const sessionId = id("cls");
        insSession.run(sessionId, studioId, t.title, st.category, startsAt.toISOString(), t.cap, booked, t.price,
          t.material, slotKey);

        // past attendees -> visit history (hashed refs, used for new vs returning)
        if (days < 0 && !extra.has(t)) {
          for (let i = 0; i < booked; i++) {
            insVisit.run(id("v"), studioId, ref(`${st.key}-regular-${Math.floor(rand() * 40)}`), startsAt.toISOString());
          }
        }
      }
    }
  }

  // Classes the owners already put on Open Seats (the rest of their off-peak classes are still open to pick).
  const picks: [string, [string, number, number][]][] = [
    ["studio_kiln", [["Wheel Throwing Basics", tomorrowDow, 19], ["Open Studio", 1, 11], ["Glazing Workshop", 2, 11]]],
    ["studio_forge", [["Midday Strength 45", 1, 11], ["Midday Strength 45", 2, 12], ["Midday Strength 45", 3, 12]]],
  ];
  for (const [sid, list] of picks) {
    db.prepare(`UPDATE studio SET offered_slots = ? WHERE id = ?`).run(JSON.stringify(list.map(([t, d, h]) => `${sid}|${t}|${d}|${h}`)), sid);
  }

  // One prior Open Seats drop at Ink & Press last week, so results have history.
  const ip = db.prepare(`SELECT id, starts_at, cash_price FROM class_session WHERE studio_id='studio_inkpress'
    AND starts_at < ? ORDER BY starts_at DESC LIMIT 1`).get(now.toISOString()) as { id: string; starts_at: string; cash_price: number };
  if (ip) {
    const pts = 4400;
    const lid = id("lst");
    insListing.run(lid, ip.id, 0, 3, pts, ip.starts_at, "sold-out", null, new Date(now.getTime() - 9 * 86400000).toISOString());
    db.prepare(`UPDATE class_session SET booked = MIN(capacity, booked + 3) WHERE id = ?`).run(ip.id);
    for (let i = 0; i < 3; i++) {
      insBooking.run(id("bk"), lid, "studio_inkpress", ref(`seed-openseats-${i}`), pts * POINT_VALUE_USD, "points", pts, 0, 0,
        i < 2 ? 1 : 0, null, "seed", new Date(now.getTime() - 8 * 86400000).toISOString());
    }
  }

  // Listings other partner studios approved earlier this week, so the member
  // agent has a few options before the demo approval adds Kiln's seats.
  const preApproved: [string, string, number, number][] = [
    ["studio_forge", "Sunday Mobility", 3, 1800],
    ["studio_inkpress", "Intro to Screen Printing", 3, 4500],
  ];
  for (const [sid, title, seats, price] of preApproved) {
    const cs = db.prepare(`SELECT id, starts_at FROM class_session WHERE studio_id=? AND title=? AND starts_at > ?
      ORDER BY starts_at LIMIT 1`).get(sid, title, now.toISOString()) as { id: string; starts_at: string } | undefined;
    if (cs) insListing.run(id("lst"), cs.id, seats, seats, price, cs.starts_at, "live", null, new Date(now.getTime() - 2 * 86400000).toISOString());
  }

  // Past Open Seats drops over the last 30 days at every partner studio, so the
  // partner home has a 30-day revenue history. Simulated.
  const insAuto = db.prepare(`INSERT INTO automation (id, studio_id, name, channel, trigger, wait_hours, message, offer_points, audience,
    status, triggered, converted, revenue_usd, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const partners = studios.filter((st) => st.partner);
  const tenders = ["points", "points", "biltCash", "card"] as const;
  for (const st of partners) {
    const sid = `studio_${st.key}`;
    const past = db.prepare(`SELECT id, starts_at, cash_price, capacity, booked FROM class_session WHERE studio_id=?
      AND starts_at < ? AND starts_at > ? ORDER BY booked * 1.0 / capacity LIMIT 6`)
      .all(sid, new Date(now.getTime() - 86400000).toISOString(), new Date(now.getTime() - 29 * 86400000).toISOString()) as
      { id: string; starts_at: string; cash_price: number; capacity: number; booked: number }[];
    for (const cs of past) {
      const p = Math.max(st.minPts, Math.round((cs.cash_price * (1 - st.discount)) / POINT_VALUE_USD / 100) * 100);
      const posted = Math.min(st.maxSeats, 2 + Math.floor(rand() * 2));
      const sold = Math.max(1, posted - Math.floor(rand() * 2));
      const start = new Date(cs.starts_at).getTime();
      const lid = id("lst");
      insListing.run(lid, cs.id, posted - sold, posted, p, cs.starts_at, sold === posted ? "sold-out" : "ended", null,
        new Date(start - 40 * 3600000).toISOString());
      // A seat sold on Open Seats is a filled seat: count it in the class's bookings, as a live booking does.
      db.prepare(`UPDATE class_session SET booked = MIN(capacity, booked + ?) WHERE id = ?`).run(sold, cs.id);
      for (let i = 0; i < sold; i++) {
        const paid = tenders[Math.floor(rand() * tenders.length)];
        const usdAmt = Math.round(p * POINT_VALUE_USD * 100) / 100;
        const who = rand() < 0.3 ? `os-${st.key}-repeat-${Math.floor(rand() * 4)}` : `os-${st.key}-${Math.floor(rand() * 1e6)}`;
        insBooking.run(id("bk"), lid, sid, ref(who), usdAmt, paid, paid === "points" ? p : 0, paid === "biltCash" ? usdAmt : 0,
          paid === "card" ? usdAmt : 0, rand() < 0.6 ? 1 : 0, null, "seed",
          new Date(start - (4 + rand() * 30) * 3600000).toISOString());
        // Some Open Seats guests come back at full price: later visits in the studio's own booking tool.
        if (rand() < 0.4) {
          for (let k = 1 + Math.floor(rand() * 3); k > 0; k--) {
            const t = start + (3 + rand() * 20) * 86400000;
            if (t < now.getTime()) insVisit.run(id("v"), sid, ref(who), new Date(t).toISOString());
          }
        }
      }
    }
    // Running automations (simulated stats).
    const autos: [string, string, string, number, string, number | null, string, string][] = [
      ["Fill a slow class", "sms", "A class is forecast under 60% full, 48 hours out", 0,
        "Open Seats: {seats} seats open in {class}, {when}. Book for {points} pts on Bilt.", null, "Bilt members within 1 mi", "running"],
      ["Welcome back", "email", "A first-time Open Seats guest attends a class", 24,
        "Thanks for coming to {studio}! Your second class is {points} pts if you book this week.", Math.round(st.minPts * 0.9 / 100) * 100, "New members", "running"],
      ["Win back regulars", "bilt", "A regular hasn't booked in 21 days", 0,
        "We miss you at {studio}. Here's a seat at your usual time for {points} pts.", Math.round(st.minPts * 0.85 / 100) * 100, "At risk of churning", "running"],
      ["Class reminder", "sms", "A member books a seat", 20, "Reminder: {class} at {studio} starts {when}. Reply C to cancel.", null, "Everyone booked", "paused"],
    ];
    for (const [name, ch, trig, wait, msg, offer, aud, status] of autos) {
      const t = Math.round(20 + rand() * 120);
      const c = Math.round(t * (0.06 + rand() * 0.18));
      insAuto.run(id("auto"), sid, name, ch, trig, wait, msg, offer, aud, status, t, c, Math.round(c * (25 + rand() * 30)),
        new Date(now.getTime() - 5 * 86400000).toISOString());
    }
  }

  // Aggregated demand signals (simulated). Each row is a count of nearby
  // members, never an individual. A few rows are under 10 members on purpose:
  // the privacy filter must drop them.
  const hoods = ["East Village", "Lower East Side"];
  const cats = ["fitness", "pottery", "tufting", "printmaking", "cooking"];
  for (const h of hoods) {
    for (const c of cats) {
      for (const [dow, hour] of [[1, 18], [2, 19], [4, 18], [6, 11], [0, 14]] as const) {
        const members = Math.round(6 + rand() * 18);
        insSignal.run(id("sig"), h, c, dow, hour, members, Math.round((0.4 + rand() * 1.2) * 10) / 10,
          Math.round(members * (2 + rand() * 4)));
      }
    }
  }
  // The obvious "create" gap: evening tufting in the East Village.
  insSignal.run(id("sig"), "East Village", "tufting", 3, 19, 31, 2.6, 620);
  insSignal.run(id("sig"), "East Village", "tufting", 4, 19, 18, 2.3, 310);
  // Weekend-morning fitness peak in the LES: where Forge's Monday 11am should go.
  insSignal.run(id("sig"), "Lower East Side", "fitness", 0, 10, 46, 1.1, 540);
  insSignal.run(id("sig"), "Lower East Side", "fitness", 1, 11, 7, 0.9, 140); // under 10: filtered
  // Weeknight pottery demand near Kiln.
  insSignal.run(id("sig"), "East Village", "pottery", tomorrowDow, 19, 22, 1.4, 380);

  // Card-spend aggregates for non-partner outreach (simulated).
  insAgg.run("studio_pilates", "Q4 2026", 23, 61, 2562);
  insAgg.run("studio_kitchen", "Q4 2026", 17, 19, 1530);
  insAgg.run("studio_rugroom", "Q4 2026", 12, 12, 1590);
})();

const counts = db.prepare(`SELECT
  (SELECT count(*) FROM studio) studios, (SELECT count(*) FROM class_session) sessions,
  (SELECT count(*) FROM demand_signal) signals, (SELECT count(*) FROM visit_history) visits`).get();
console.log("Seeded (simulated data):", counts);
