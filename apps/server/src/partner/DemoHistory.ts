import { DateTime, Schema } from "effect"
import type { DatabaseSync } from "node:sqlite"

const DemoClass = Schema.Struct({
  studio: Schema.String, title: Schema.String, start: Schema.DateTimeUtcFromString,
  key: Schema.String, capacity: Schema.Int, price: Schema.Finite
})

const tenders = ["points", "card", "points", "biltCash", "card", "points", "biltCash"] as const

// Called inside the onboarding or startup transaction. Only the sample pottery
// business gets historical sales. Closed drops never enter the member catalog.
export function seedGreenpointHistory(db: DatabaseSync, now: DateTime.Utc) {
  const demos = db.prepare(`
    SELECT s.id studio, c.title, c.starts_at start, c.slot_key key, c.capacity, c.cash_price price
    FROM partner_setup p JOIN studio s ON p.studio_id = s.id
    JOIN listing l ON l.id = p.listing_id JOIN class_session c ON c.id = l.session_id
    WHERE s.name = 'Greenpoint Clay Studio' AND s.category = 'pottery'
      AND NOT EXISTS (SELECT 1 FROM booking b WHERE b.studio_id = s.id AND b.checkout_mode = 'seed')
  `).all()
  if (!demos.length) return

  const session = db.prepare(`INSERT INTO class_session (id, studio_id, title, category, starts_at, capacity,
    booked, cash_price, material_cost_per_seat, slot_key) VALUES (?, ?, ?, 'pottery', ?, ?, ?, ?, 6, ?)`)
  const drop = db.prepare(`INSERT INTO listing (id, session_id, seats, seats_posted, points_price,
    locked_until, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'ended', ?)`)
  const sale = db.prepare(`INSERT INTO booking (id, listing_id, studio_id, member_ref, price_paid,
    paid_with, points_used, bilt_cash_used, card_usd, is_new_customer, checkout_mode, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed', ?)`)
  const zone = "America/New_York"
  const local = DateTime.setZoneNamedUnsafe(now, zone)
  const today = DateTime.toParts(local).weekDay
  for (const row of demos) {
    const demo = Schema.decodeUnknownSync(DemoClass)(row)
    const first = DateTime.toParts(DateTime.setZoneNamedUnsafe(demo.start, zone))
    // Sales in each of the six weeks, oldest first. Leave two baseline
    // dates for the before/after chart on the merchant's own class.
    const schedule = [
      { title: demo.title, day: first.weekDay, hour: first.hour, minute: first.minute, cap: demo.capacity,
        price: demo.price, fill: 0.44, sales: [0, 0, 2, 3, 2, 4], key: demo.key },
      { title: "Hand building", day: 1, hour: 18, cap: 12, price: 50, fill: 0.32, sales: [2, 0, 1, 0, 3, 0] },
      { title: "Glaze lab", day: 2, hour: 13, cap: 10, price: 45, fill: 0.39, sales: [0, 2, 0, 1, 0, 2] },
      { title: "Open studio", day: 3, hour: 17, cap: 16, price: 35, fill: 0.61, sales: [1, 2, 0, 3, 0, 2] },
      { title: "Mugs for two", day: 5, hour: 19, cap: 12, price: 65, fill: 0.76, sales: [0, 0, 2, 0, 1, 0] },
      { title: "Wheel basics", day: 6, hour: 11, cap: 10, price: 60, fill: 0.91, sales: [0, 0, 0, 0, 0, 0] }
    ]
    let count = 0
    for (const slot of schedule) {
      const key = slot.key ?? [demo.studio, slot.title, slot.day, slot.hour].join("|")
      const time = DateTime.setParts(local, { hour: slot.hour, minute: slot.minute ?? 0, second: 0, millisecond: 0 })
      const recent = DateTime.subtract(time, { days: (today - slot.day + 7) % 7 })
      const last = DateTime.isLessThan(recent, now) ? recent : DateTime.subtract(recent, { weeks: 1 })
      for (const [week, target] of slot.sales.entries()) {
        const start = DateTime.subtract(last, { weeks: 5 - week })
        const at = DateTime.formatIso(start)
        const own = Math.max(0, Math.min(slot.cap, Math.round(slot.cap * slot.fill) + week % 3 - 1))
        const posted = target ? Math.min(slot.cap - own, target + (week % 2 ? 1 : 2), 4) : 0
        const sold = Math.min(posted, target)
        const id = crypto.randomUUID()
        session.run(id, demo.studio, slot.title, at, slot.cap, own + sold, slot.price, key)
        if (!posted) continue
        const listing = crypto.randomUUID()
        const price = Math.round(slot.price * (week % 2 ? 0.75 : 0.8))
        drop.run(listing, id, posted - sold, posted, price * 80, at, DateTime.formatIso(DateTime.subtract(start, { hours: 4 })))
        for (let seat = 0; seat < sold; seat++) {
          const paid = tenders[count % tenders.length] ?? "points"
          sale.run(crypto.randomUUID(), listing, demo.studio, crypto.randomUUID().replaceAll("-", "").slice(0, 16),
            price, paid, paid === "points" ? price * 80 : 0, paid === "biltCash" ? price : 0, paid === "card" ? price : 0,
            1, DateTime.formatIso(DateTime.subtract(start, { minutes: 180 - seat * 35 })))
          count++
        }
      }
    }
  }
}
