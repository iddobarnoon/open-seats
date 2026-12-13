import { seedGreenpointHistory } from "./DemoHistory.ts"
import { PartnerSetup } from "@open-seats/domain"
import { DateTime, Option, Schema } from "effect"
import type { DatabaseSync } from "node:sqlite"

const windows = {
  "Friday nights": [{ dow: 5, startHour: 17, endHour: 24 }],
  "Saturday nights": [{ dow: 6, startHour: 17, endHour: 24 }],
  "Weekend mornings": [0, 6].map(dow => ({ dow, startHour: 0, endHour: 12 })),
  "Holidays": [{ dow: 0, startHour: 0, endHour: 24, holiday: true }]
}

const invalid = () => Response.json({ error: "Check the business, seat limits and future start time." }, { status: 422 })

export function onboard(db: DatabaseSync, body: unknown, now: DateTime.Utc) {
  const input = Schema.decodeUnknownOption(PartnerSetup)(body)
  if (Option.isNone(input)) return invalid()
  const { requestId, business, rules, release, lat, lng } = input.value
  const existing = db.prepare("SELECT studio_id, listing_id, setup FROM partner_setup WHERE request_id = ?").get(requestId)
  const setup = JSON.stringify(input.value)
  if (existing) {
    if (existing.setup !== setup) return Response.json({ error: "This setup was already published." }, { status: 409 })
    return Response.json({ studioId: existing.studio_id, listingId: existing.listing_id })
  }

  const start = DateTime.makeZoned(release.startsAt + ":00Z", {
    timeZone: "America/New_York", adjustForTimeZone: true, disambiguation: "reject"
  })
  if (Option.isNone(start) || DateTime.isLessThanOrEqualTo(start.value, now) ||
    DateTime.formatIsoZoned(start.value).slice(0, 16) !== release.startsAt || release.seats > release.capacity) return invalid()
  const startsAt = DateTime.formatIso(start.value)
  const { weekDay, hour } = DateTime.toParts(start.value)
  const studioId = "studio_" + crypto.randomUUID()
  const sessionId = "cls_" + crypto.randomUUID()
  const listingId = crypto.randomUUID()
  const title = release.title.trim()
  const slot = [studioId, title, weekDay, hour].join("|")
  const seats = Math.min(release.seats, rules.maxSeatsPerSession)
  const points = Math.round(release.price * rules.floor) * 80
  const blackout = rules.neverRelease.flatMap(day => windows[day])

  // This is an explicit first release. The window and blackouts govern
  // subsequent suggestions, not the session the merchant just approved.
  db.exec("BEGIN IMMEDIATE")
  try {
    db.prepare(`INSERT INTO studio (id, name, category, neighborhood, lat, lng, is_bilt_partner, booking_tool,
      min_points_price, max_discount_seats_per_class, discount_pct, blackout_times, owner_phone,
      release_window_hours, slow_slot_bonus_pct, neighborhood_os, offered_slots)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, '', ?, 0, 1, ?)`).run(
      studioId, business.name.trim(), business.typeId, business.neighborhood, lat, lng, business.bookingSystem,
      points, rules.maxSeatsPerSession, 1 - rules.floor, JSON.stringify(blackout), rules.releaseWindowHours, JSON.stringify([slot]))
    db.prepare(`INSERT INTO partner_setup(studio_id, request_id, address, max_per_booking, setup, listing_id)
      VALUES (?, ?, ?, ?, ?, ?)`).run(studioId, requestId, business.address, rules.maxPerBooking, setup, listingId)
    db.prepare(`INSERT INTO class_session(id, studio_id, title, category, starts_at, capacity, booked, cash_price,
      material_cost_per_seat, slot_key) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0, ?)`).run(
      sessionId, studioId, title, business.typeId, startsAt, release.capacity, release.price, slot)
    db.prepare(`INSERT INTO listing(id, session_id, seats, seats_posted, points_price, locked_until, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'live', ?)`).run(listingId, sessionId, seats, seats, points, startsAt, DateTime.formatIso(now))
    seedGreenpointHistory(db, now)
    db.exec("COMMIT")
    return Response.json({ studioId, listingId }, { status: 201 })
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
}
