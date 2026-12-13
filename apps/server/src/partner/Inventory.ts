import { DateTime } from "effect"
import { seedGreenpointHistory } from "./DemoHistory.ts"
import { createPartnerTables } from "@open-seats/partner/server"
import { DatabaseSync } from "node:sqlite"
import { join } from "node:path"
import { databaseFile } from "../db/Sql.ts"

// The partner routes use synchronous Drizzle transactions. A second connection
// to the marketplace database lets those transactions publish atomically, even
// when a release comes from a recommendation or a schedule undo.
export function openPartnerDatabase(dataDir: string) {
  const db = new DatabaseSync(join(dataDir, databaseFile))
  try {
    db.exec("BEGIN IMMEDIATE")
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'partner_setup'").get()) {
      createPartnerTables(db, inventory)
    }
    seedGreenpointHistory(db, DateTime.nowUnsafe())
    db.exec("COMMIT")
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

const inventory = `
CREATE TABLE partner_setup (
  studio_id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, address TEXT NOT NULL,
  max_per_booking INTEGER NOT NULL, setup TEXT NOT NULL, listing_id TEXT NOT NULL
);

-- The partner's "listing" is a release at a locked points price. The member
-- catalog "listings" owns availability (including unpaid holds) and checkout.
CREATE VIEW partner_catalog AS SELECT l.id, s.name, c.title, coalesce(c.description, c.title) AS description,
  CASE c.category
    WHEN 'restaurant' THEN 'social' WHEN 'supper-club' THEN 'social'
    WHEN 'bathhouse' THEN 'wellness' WHEN 'sauna' THEN 'wellness'
    WHEN 'fashion' THEN 'art' WHEN 'printmaking' THEN 'art'
    ELSE c.category END AS category,
  s.neighborhood, p.address, c.starts_at, c.capacity, l.seats, l.seats_posted,
  round(c.cash_price * 100) AS full_cents, round(l.points_price * 1.25) AS cents,
  l.points_price, l.created_at
FROM listing l JOIN class_session c ON c.id = l.session_id
JOIN studio s ON s.id = c.studio_id LEFT JOIN partner_setup p ON p.studio_id = s.id
WHERE s.is_bilt_partner AND l.status = 'live';

CREATE TRIGGER partner_release AFTER INSERT ON listing WHEN NEW.status = 'live' BEGIN
  INSERT INTO listings (id, source, sourceName, sourceKey, bookingKind, merchantName, title, description,
    category, tags, neighborhood, address, startsAt, capacity, seatsLeft, listPriceCents, openSeatPriceCents,
    pointsPrice, discountPct, status, lastSeenAt, createdAt, updatedAt)
  SELECT id, 'partner', 'partner-app', id, 'partner_direct', name, title, description, category, '[]',
    neighborhood, address, starts_at, capacity, seats, full_cents, cents, points_price,
    coalesce(round(100 - 100.0 * cents / full_cents), 0), 'open', created_at, created_at, created_at
  FROM partner_catalog WHERE id = NEW.id
  ON CONFLICT(sourceName, sourceKey) DO UPDATE SET status = 'open', startsAt = excluded.startsAt;
  INSERT OR IGNORE INTO listing_supply(listingId, seats)
    SELECT id, seats_posted FROM partner_catalog WHERE id = NEW.id;
END;

CREATE TRIGGER partner_pause BEFORE DELETE ON listing BEGIN
  SELECT RAISE(ABORT, 'This class has active holds or bookings')
    WHERE EXISTS (SELECT 1 FROM orders WHERE listingId = OLD.id
      AND status IN ('held', 'checkout_open', 'paid', 'booking', 'needs_attention', 'confirmed'));
  UPDATE listings SET status = 'hidden' WHERE sourceName = 'partner-app' AND sourceKey = OLD.id;
END;

CREATE TRIGGER partner_move AFTER UPDATE OF starts_at, title ON class_session BEGIN
  UPDATE listing SET locked_until = NEW.starts_at WHERE session_id = NEW.id;
  UPDATE listings SET startsAt = NEW.starts_at, title = NEW.title
    WHERE sourceName = 'partner-app' AND sourceKey IN (SELECT id FROM listing WHERE session_id = NEW.id);
END;

CREATE TRIGGER partner_offering AFTER UPDATE OF offered_slots ON studio WHEN NEW.offered_slots IS NOT NULL BEGIN
  UPDATE listings SET status = CASE
    WHEN sourceKey NOT IN (SELECT l.id FROM listing l JOIN class_session c ON l.session_id = c.id
      WHERE c.studio_id = NEW.id AND c.slot_key IN (SELECT value FROM json_each(NEW.offered_slots))) THEN 'hidden'
    WHEN seatsLeft = 0 THEN 'sold_out' ELSE 'open' END
  WHERE sourceName = 'partner-app' AND status != 'expired' AND sourceKey IN
    (SELECT l.id FROM listing l JOIN class_session c ON l.session_id = c.id WHERE c.studio_id = NEW.id);
END;
`
