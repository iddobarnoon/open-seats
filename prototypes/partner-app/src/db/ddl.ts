// Plain DDL kept next to the Drizzle schema so the seed can rebuild the db
// without a migration step.
export const RULE_SET_DDL = `
CREATE TABLE IF NOT EXISTS rule_set (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
  floor_points INTEGER NOT NULL, release_window_hours INTEGER NOT NULL, max_seats INTEGER NOT NULL,
  slow_slot_bonus_pct REAL NOT NULL, release_below_pct REAL NOT NULL);
CREATE TABLE IF NOT EXISTS slot_rule (studio_id TEXT NOT NULL, slot_key TEXT NOT NULL, rule_set_id TEXT NOT NULL,
  overrides TEXT NOT NULL, PRIMARY KEY (studio_id, slot_key));
CREATE TABLE IF NOT EXISTS schedule_change (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, kind TEXT NOT NULL, summary TEXT NOT NULL,
  suggestion_id TEXT, snapshot TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, follow_ups TEXT);
CREATE TABLE IF NOT EXISTS class_pack (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, name TEXT NOT NULL, class_count INTEGER NOT NULL,
  price_usd REAL NOT NULL, points_price INTEGER NOT NULL, valid_days INTEGER NOT NULL, slot_keys TEXT, audience TEXT NOT NULL,
  sell_in TEXT NOT NULL, status TEXT NOT NULL, sold INTEGER NOT NULL, suggestion_id TEXT, created_at TEXT NOT NULL);`;

const RESET = `
DROP TABLE IF EXISTS studio; DROP TABLE IF EXISTS class_session; DROP TABLE IF EXISTS listing;
DROP TABLE IF EXISTS recommendation; DROP TABLE IF EXISTS demand_signal; DROP TABLE IF EXISTS booking;
DROP TABLE IF EXISTS visit_history; DROP TABLE IF EXISTS merchant_aggregate; DROP TABLE IF EXISTS checkout_draft;
DROP TABLE IF EXISTS sms_message; DROP TABLE IF EXISTS automation;
DROP TABLE IF EXISTS rule_set; DROP TABLE IF EXISTS slot_rule;
DROP TABLE IF EXISTS schedule_change; DROP TABLE IF EXISTS class_pack;
`;

export const PARTNER_TABLES = `
CREATE TABLE studio (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, neighborhood TEXT NOT NULL,
  lat REAL NOT NULL, lng REAL NOT NULL, is_bilt_partner INTEGER NOT NULL, booking_tool TEXT NOT NULL,
  min_points_price INTEGER NOT NULL, max_discount_seats_per_class INTEGER NOT NULL, discount_pct REAL NOT NULL,
  blackout_times TEXT NOT NULL, owner_phone TEXT NOT NULL, release_window_hours INTEGER NOT NULL,
  slow_slot_bonus_pct REAL NOT NULL, neighborhood_os INTEGER NOT NULL DEFAULT 1, offered_slots TEXT,
  release_below_pct REAL NOT NULL DEFAULT 0.7);
CREATE TABLE class_session (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL,
  starts_at TEXT NOT NULL, capacity INTEGER NOT NULL, booked INTEGER NOT NULL, cash_price REAL NOT NULL,
  material_cost_per_seat REAL NOT NULL, slot_key TEXT NOT NULL, description TEXT, instructor TEXT, duration_minutes INTEGER);
CREATE TABLE listing (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, seats INTEGER NOT NULL, seats_posted INTEGER NOT NULL,
  points_price INTEGER NOT NULL, locked_until TEXT NOT NULL, status TEXT NOT NULL, created_from_recommendation_id TEXT,
  created_at TEXT NOT NULL);
CREATE TABLE recommendation (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, type TEXT NOT NULL, reasoning TEXT NOT NULL,
  top_reason TEXT NOT NULL, sms_text TEXT NOT NULL, estimated_impact_usd REAL NOT NULL, status TEXT NOT NULL,
  target_session_id TEXT, payload TEXT NOT NULL, phrased_by TEXT NOT NULL, created_at TEXT NOT NULL, decided_at TEXT,
  decided_via TEXT);
CREATE TABLE demand_signal (id TEXT PRIMARY KEY, neighborhood TEXT NOT NULL, category TEXT NOT NULL,
  day_of_week INTEGER NOT NULL, hour INTEGER NOT NULL, member_count INTEGER NOT NULL, avg_travel_miles REAL NOT NULL,
  expiring_bilt_cash_usd REAL NOT NULL);
CREATE TABLE booking (id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, studio_id TEXT NOT NULL, member_ref TEXT NOT NULL,
  price_paid REAL NOT NULL, paid_with TEXT NOT NULL, points_used INTEGER NOT NULL, bilt_cash_used REAL NOT NULL,
  card_usd REAL NOT NULL, is_new_customer INTEGER NOT NULL, checkout_session_id TEXT, checkout_mode TEXT NOT NULL,
  created_at TEXT NOT NULL);
CREATE TABLE visit_history (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, member_ref TEXT NOT NULL, visited_at TEXT NOT NULL);
CREATE TABLE merchant_aggregate (studio_id TEXT PRIMARY KEY, quarter TEXT NOT NULL, member_count INTEGER NOT NULL,
  visit_count INTEGER NOT NULL, spend_usd REAL NOT NULL);
CREATE TABLE checkout_draft (id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, member_ref TEXT NOT NULL, price_usd REAL NOT NULL,
  points_used INTEGER NOT NULL, bilt_cash_used REAL NOT NULL, card_usd REAL NOT NULL, checkout_session_id TEXT,
  mode TEXT NOT NULL, status TEXT NOT NULL, booking_id TEXT, created_at TEXT NOT NULL);
CREATE TABLE sms_message (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, direction TEXT NOT NULL, body TEXT NOT NULL,
  recommendation_id TEXT, created_at TEXT NOT NULL);
CREATE TABLE automation (id TEXT PRIMARY KEY, studio_id TEXT NOT NULL, name TEXT NOT NULL, channel TEXT NOT NULL,
  trigger TEXT NOT NULL, wait_hours INTEGER NOT NULL, message TEXT NOT NULL, offer_points INTEGER, audience TEXT NOT NULL,
  status TEXT NOT NULL, triggered INTEGER NOT NULL, converted INTEGER NOT NULL, revenue_usd REAL NOT NULL, updated_at TEXT NOT NULL,
  trigger_key TEXT, trigger_params TEXT, steps TEXT);
${RULE_SET_DDL}
`;

export const DDL = RESET + PARTNER_TABLES;
