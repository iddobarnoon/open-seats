import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const studios = sqliteTable("studio", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(), // fitness | pottery | tufting | printmaking | cooking
  neighborhood: text("neighborhood").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  isBiltPartner: integer("is_bilt_partner", { mode: "boolean" }).notNull(),
  bookingTool: text("booking_tool").notNull(), // Mindbody | Acuity | Square
  minPointsPrice: integer("min_points_price").notNull(),
  maxDiscountSeatsPerClass: integer("max_discount_seats_per_class").notNull(),
  discountPct: real("discount_pct").notNull(), // merchant's Open Seats discount off cash price
  blackoutTimes: text("blackout_times").notNull(), // JSON: [{dow, startHour, endHour}]
  ownerPhone: text("owner_phone").notNull(), // simulated, for the SMS panel
  // Offering rules (set once by the owner). Floor = minPointsPrice, max seats = maxDiscountSeatsPerClass,
  // never-release times = blackoutTimes.
  releaseWindowHours: integer("release_window_hours").notNull(), // seats only go on sale this close to class
  slowSlotBonusPct: real("slow_slot_bonus_pct").notNull(), // Bilt Cash back on slow slots, 0..0.25
  // Seats are only released while a class is booked below this share of capacity, 0.3..1.
  releaseBelowPct: real("release_below_pct").notNull(),
  // Tier. isBiltPartner = on Open Seats at all. hasNeighborhoodOs = full Bilt partner: Bilt's member data,
  // CRM and marketing. Open Seats partners (on Open Seats, no Neighborhood OS) see only their seat data.
  hasNeighborhoodOs: integer("neighborhood_os", { mode: "boolean" }).notNull(),
  // Weekly classes the owner put on Open Seats: JSON array of slotKeys. NULL = not chosen yet,
  // which means the off-peak ones (see offeredSlots in lib/pricing.ts).
  offeredSlots: text("offered_slots"),
});

// Named rule sets beyond the studio's default ("Standard", which is the rule columns on studio).
export const ruleSets = sqliteTable("rule_set", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  name: text("name").notNull(),
  position: integer("position").notNull(),
  floorPoints: integer("floor_points").notNull(),
  releaseWindowHours: integer("release_window_hours").notNull(),
  maxSeats: integer("max_seats").notNull(),
  slowSlotBonusPct: real("slow_slot_bonus_pct").notNull(),
  releaseBelowPct: real("release_below_pct").notNull(),
});

// Which rule set a weekly class (slotKey) uses, plus tweaks for that class alone. No row = Standard.
export const slotRules = sqliteTable("slot_rule", {
  studioId: text("studio_id").notNull(),
  slotKey: text("slot_key").notNull(),
  ruleSetId: text("rule_set_id").notNull(), // "standard" or a rule_set.id
  overrides: text("overrides").notNull(), // JSON: Partial<SetRules>
});

export const classSessions = sqliteTable("class_session", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  startsAt: text("starts_at").notNull(), // ISO
  capacity: integer("capacity").notNull(),
  booked: integer("booked").notNull(),
  cashPrice: real("cash_price").notNull(),
  materialCostPerSeat: real("material_cost_per_seat").notNull(),
  slotKey: text("slot_key").notNull(), // studio|title|dow|hour, groups the weekly series
  description: text("description"),
  instructor: text("instructor"),
  durationMinutes: integer("duration_minutes"),
});

export const listings = sqliteTable("listing", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  seats: integer("seats").notNull(), // seats still available at the locked price
  seatsPosted: integer("seats_posted").notNull(),
  pointsPrice: integer("points_price").notNull(),
  lockedUntil: text("locked_until").notNull(),
  status: text("status").notNull(), // draft | approved | live | sold-out
  createdFromRecommendationId: text("created_from_recommendation_id"),
  createdAt: text("created_at").notNull(),
});

export const recommendations = sqliteTable("recommendation", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  type: text("type").notNull(), // fill | create | shift
  reasoning: text("reasoning").notNull(), // plain-language card text (Claude-phrased or template)
  topReason: text("top_reason").notNull(), // deterministic engine reason
  smsText: text("sms_text").notNull(),
  estimatedImpactUsd: real("estimated_impact_usd").notNull(),
  status: text("status").notNull(), // pending | approved | edited | skipped
  targetSessionId: text("target_session_id"),
  payload: text("payload").notNull(), // JSON: seats, pointsPrice, slot, etc.
  phrasedBy: text("phrased_by").notNull(), // claude | template
  createdAt: text("created_at").notNull(),
  decidedAt: text("decided_at"),
  decidedVia: text("decided_via"), // web | sms
});

export const demandSignals = sqliteTable("demand_signal", {
  id: text("id").primaryKey(),
  neighborhood: text("neighborhood").notNull(),
  category: text("category").notNull(),
  dayOfWeek: integer("day_of_week").notNull(), // 0 = Sunday
  hour: integer("hour").notNull(),
  memberCount: integer("member_count").notNull(),
  avgTravelMiles: real("avg_travel_miles").notNull(),
  expiringBiltCashUsd: real("expiring_bilt_cash_usd").notNull(),
});

export const bookings = sqliteTable("booking", {
  id: text("id").primaryKey(),
  listingId: text("listing_id").notNull(),
  studioId: text("studio_id").notNull(),
  memberRef: text("member_ref").notNull(), // hashed, never a raw member id
  pricePaid: real("price_paid").notNull(),
  paidWith: text("paid_with").notNull(), // points | biltCash | card
  pointsUsed: integer("points_used").notNull(),
  biltCashUsed: real("bilt_cash_used").notNull(),
  cardUsd: real("card_usd").notNull(),
  isNewCustomer: integer("is_new_customer", { mode: "boolean" }).notNull(),
  checkoutSessionId: text("checkout_session_id"),
  checkoutMode: text("checkout_mode").notNull(), // bilt-staging | simulated | seed
  createdAt: text("created_at").notNull(),
});

// Past visits at the studio (from the studio's booking tool). Used only to
// decide new vs returning; aggregated before it reaches the partner app.
export const visitHistory = sqliteTable("visit_history", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  memberRef: text("member_ref").notNull(),
  visitedAt: text("visited_at").notNull(),
});

// Card-spend aggregate for non-partner outreach (simulated).
export const merchantAggregates = sqliteTable("merchant_aggregate", {
  studioId: text("studio_id").primaryKey(),
  quarter: text("quarter").notNull(),
  memberCount: integer("member_count").notNull(),
  visitCount: integer("visit_count").notNull(),
  spendUsd: real("spend_usd").notNull(),
});

// A booking in progress: created before handing off to Bilt Checkout.
export const checkoutDrafts = sqliteTable("checkout_draft", {
  id: text("id").primaryKey(),
  listingId: text("listing_id").notNull(),
  memberRef: text("member_ref").notNull(),
  priceUsd: real("price_usd").notNull(),
  pointsUsed: integer("points_used").notNull(),
  biltCashUsed: real("bilt_cash_used").notNull(),
  cardUsd: real("card_usd").notNull(),
  checkoutSessionId: text("checkout_session_id"),
  mode: text("mode").notNull(), // bilt-staging | simulated
  status: text("status").notNull(), // open | completed | failed
  bookingId: text("booking_id"),
  createdAt: text("created_at").notNull(),
});

// Simulated SMS thread between Open Seats and studio owners.
export const smsMessages = sqliteTable("sms_message", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  direction: text("direction").notNull(), // out | in
  body: text("body").notNull(),
  recommendationId: text("recommendation_id"),
  createdAt: text("created_at").notNull(),
});

// Marketing automations a partner studio runs (simulated stats; edits persist).
export const automations = sqliteTable("automation", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  name: text("name").notNull(),
  channel: text("channel").notNull(), // sms | email | bilt
  trigger: text("trigger").notNull(),
  waitHours: integer("wait_hours").notNull(),
  message: text("message").notNull(),
  offerPoints: integer("offer_points"),
  audience: text("audience").notNull(),
  status: text("status").notNull(), // running | paused
  triggered: integer("triggered").notNull(),
  converted: integer("converted").notNull(),
  revenueUsd: real("revenue_usd").notNull(),
  updatedAt: text("updated_at").notNull(),
  // Owner-built flows (src/lib/flows.ts). NULL on rows made before flows: they read as one wait + one send.
  triggerKey: text("trigger_key"), // a key from the trigger catalog
  triggerParams: text("trigger_params"), // JSON: Record<string, number | string>
  steps: text("steps"), // JSON: Step[]
});

// Schedule changes the owner made from the partner app (add, move, pause a weekly class). `snapshot` holds what
// changed so Undo can put it back: inserted session ids, the rows as they were, and renamed slot keys.
export const scheduleChanges = sqliteTable("schedule_change", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  kind: text("kind").notNull(), // add | move | pause
  summary: text("summary").notNull(),
  suggestionId: text("suggestion_id"),
  snapshot: text("snapshot").notNull(), // JSON
  status: text("status").notNull(), // active | undone
  createdAt: text("created_at").notNull(),
  followUps: text("follow_ups"), // JSON: { id, text, done }[] — what the owner still has to do outside the app
});

// Class packs: N classes for one price, sold in the Bilt app (points or card) and the studio's booking tool.
export const classPacks = sqliteTable("class_pack", {
  id: text("id").primaryKey(),
  studioId: text("studio_id").notNull(),
  name: text("name").notNull(),
  classCount: integer("class_count").notNull(),
  priceUsd: real("price_usd").notNull(),
  pointsPrice: integer("points_price").notNull(),
  validDays: integer("valid_days").notNull(),
  slotKeys: text("slot_keys"), // JSON array of weekly classes it covers; NULL = any class
  audience: text("audience").notNull(), // occasional | new | lapsed | everyone
  sellIn: text("sell_in").notNull(), // JSON: ("bilt" | "booking")[]
  status: text("status").notNull(), // live | paused
  sold: integer("sold").notNull(),
  suggestionId: text("suggestion_id"),
  createdAt: text("created_at").notNull(),
});
