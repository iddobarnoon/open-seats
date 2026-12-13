# What's missing from Bilt

Everything Open Seats needed from Bilt but couldn't get during the hackathon, and what the prototype did instead. Each item names where the gap shows up in the code.

## 1. An aggregated merchant demand API

**Needed:** counts of nearby members by category, day and hour, how far they travel today, and how much Bilt Cash is about to expire near a merchant. Aggregated, with a minimum group size.
**Did instead:** seeded `DemandSignal` rows (`scripts/seed.ts`). The engine enforces a 10-member floor before any signal reaches the partner app (`PRIVACY_MIN_MEMBERS` in `src/lib/engine.ts`).
**Why it matters:** this feeds the partner headline ("$4,600 of Bilt Cash expires within a mile of you") and both the create and shift rules.

## 2. Merchant-set points pricing

**Needed:** a way for a merchant to publish "this seat costs 2,800 points" and have Bilt honor that price at checkout.
**Did instead:** Open Seats computes the locked points price (cash price minus the merchant's discount, never below the studio's floor). It sends the dollar equivalent as the Checkout line item, plus the requested split in `metadata`. Bilt's hosted page decides the actual tenders.
**Where:** `lockedPointsPrice()` in `src/lib/engine.ts`, `POST /api/checkout`.

## 3. Time-limited inventory in Checkout

**Needed:** a line item that carries "price locked until class start", with a seat count Bilt decrements, so two members can't buy the last seat.
**Did instead:** our own `Listing.lockedUntil` and seat counter, decremented after Bilt confirms the session. A real race between two members on the last seat isn't handled.
**Where:** `completeDraft()` in `src/lib/member.ts`.

## 4. Logged-in (non-guest) checkout and group split payment

**Needed:** checkout that knows the member is already signed in to Bilt, so they skip identity and one-time codes, and can apply points and Bilt Cash without re-entering them. A "Book all" for 2–3 classes in one payment, and splitting a class with a friend.
**Did instead:** guest-mode hosted checkout, one class per session. "Book all" runs the bookings one after another.
**Where:** `src/lib/bilt-checkout.ts`, `/member/booking/*`.

## 5. Member location in the MCP

**Needed:** home neighborhood, or at least a ZIP code, to rank classes by distance.
**Did instead:** a simulated home at E 7th St & Avenue B, labeled "Location simulated" in the UI.
**Where:** `SIMULATED_HOME` in `src/lib/member.ts`.

## 6. Read access to merchants' booking systems

**Needed:** live schedules, capacity and bookings from Mindbody, Acuity and Square, so forecasts run on real fill data and posted seats sync back.
**Did instead:** seeded `ClassSession` rows with realistic fill rates. Approving a recommendation writes only to our database, not to the studio's booking tool.

## 7. Partner CRM, campaign and competitor data

**Needed:** the studio's customer list from its booking tool, campaign delivery stats per channel, and category benchmarks for nearby merchants (aggregated, with a minimum group size).
**Did instead:** the partner app's CRM, Marketing & automations and competitor views use simulated data, labeled "simulated" in the UI. Contacts come from seeded visit history with simulated names; Open Seats guests stay hashed. The Bilt-app campaign and all revenue figures use real local bookings. Automation edits persist to the local `automation` table.
**Where:** `src/lib/insights.ts`, `scripts/seed.ts`.

## Found while integrating

7. **The MCP has no read-only scope.** The only scope is `member:account:manage`, and the same token can call `book_fitness_class`, `make_reservation` and `freeze_bilt_card`. Open Seats blocks those itself (`isWriteTool()` in `src/lib/bilt-mcp.ts`: the six documented action tools plus a name pattern). Bilt should offer a `member:account:read` scope so a partner app can't move anything even if it has a bug.

8. **No tool reference without signing in.** `https://mcp.bilt.com/docs` describes capabilities but doesn't list tool names or schemas. `tools/list` needs a member token. The balance reader picks tools by name and description, and falls back to Claude extraction when it doesn't recognize the result shape. After you connect, the tool list is saved to `data/bilt-mcp-tools.json`. A published, versioned tool schema would remove that guesswork.

9. **No stable, non-PII member identifier for partners.** We hash whatever id the MCP returns (or a demo key) to decide new vs returning. Bilt should issue a pairwise pseudonymous id per partner.

10. **Fitness classes overlap.** The MCP can browse partner-studio classes and book them with points or a fitness credit. That's the closest existing Bilt surface to Open Seats. It doesn't let a studio post discounted, time-limited seats or see aggregate demand, so we didn't build on it. We also never call `book_fitness_class`, since the prototype runs against a real account.

11. **Checkout webhooks need a public URL.** Locally the app confirms payment by reading the session after Bilt redirects back (the documented fallback). A production build would receive `checkout.session.completed` and verify its Ed25519 signature.

12. **"Monthly credits unused" isn't one field.** Credits are split across Bilt Cash, fitness credits, rent and travel credits. A single "credits expiring this month" value would power the member's credits tracker directly. Until the MCP returns it, that number is simulated.

13. **No points-earned preview.** Checkout doesn't say how many points a payment will earn, so the confirmation uses a simulated earn rate of 1 point per $1 on the card portion.

14. **ClassPass SmartRate comparison is simulated.** The Open seats tab and the concierge compare each class's Open Seats price with a ClassPass range. The plan is to run that as a web search through String, but String's search API isn't wired yet (`searchWithString` in `src/lib/market-rates.ts`, key `STRING_SEARCH_API_KEY`). Until it is, the range is an estimate (about 65–85% of drop-in, lower off-peak and on the day) and is labelled "simulated". The search should send only class type, area and time, never member data.

15. **The Bilt Cash bonus isn't paid out.** Slow-slot seats carry a bonus percentage in the recommendation and listing, but nothing credits Bilt Cash to the member yet. That needs a Bilt API for partner-funded Bilt Cash rewards; the MCP is read-only.

16. **Class packs in Checkout.** A pack is one purchase redeemed over many classes. Bilt Checkout takes one line item per session and has no notion of credits a member spends later, so packs are created, priced (dollars and points) and listed in the partner app, but nobody can buy one yet and "sold" stays at 0. Buyer counts are estimates from the studio's visit history (`quotePack()` in `src/lib/packs.ts`).

17. **Writing schedule changes back to the booking tool.** Adding, moving or pausing a class from the partner app writes `class_session` rows (with Undo), so the forecast, Open Seats and Reports follow it, but Mindbody, Acuity and Square never hear about it (see #6). Moved classes keep their booked guests; nobody tells them yet.
