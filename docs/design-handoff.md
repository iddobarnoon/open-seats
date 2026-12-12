# Open Seats design handoff

Open Seats helps a Bilt member find a last-minute seat at a New York class, show or workshop. A member can browse and hold a seat directly, or tell the Seat agent when they are free and let it watch for a match. The merchant console lets a studio release unsold inventory. This handoff describes the working website on December 12, 2026.

**A hold, a payment and a booking are three separate events.** A hold reserves Open Seats inventory until a deadline. The member authorizes a paid order on Bilt’s hosted staging checkout. The order page then reports what happened at the merchant. A completed practice run means the browser stopped before registration. A member who sees that result does not have a merchant ticket.

## People and entry points

| Person | Entry point | What they control |
| --- | --- | --- |
| Member exploring without a linked Bilt account | Explore, Seat agent, My seats | Discovery, watches, holds, local member details and staging checkout |
| Member with a linked Bilt account | Account and the balance link | The same flows, plus read access to available Bilt profile and rewards information |
| Merchant or demo operator | For merchants in the footer | Partner inventory, seat releases, visibility and discovery scans |
| Member using an external AI assistant | Local Open Seats MCP connection | Search, watches, holds and order lookup through an assistant that can return a link to the website |

The demo has one local member. Member and merchant are use cases within the same app, with no separate merchant login or organization switcher.

## User stories and screen behavior

### Explore · `/`

- As a member, I want to browse upcoming experiences so that I can decide what to do nearby.
- As a member, I want to narrow the feed by time, category and neighborhood so that the results fit my plans.
- As a member, I want to compare time, source, availability and price so that I can decide which listing is worth opening.
- As a member with no suitable results, I want to set a watch so that I can hear about a later release.

**Controls.** Choose **Any time**, **Tonight**, **Tomorrow** or **This weekend**. Choose a category and a neighborhood, or reset either dropdown to All. Changing the time period clears the neighborhood selection and keeps the category. The neighborhood choices come from that period’s inventory. Categories are Pottery, Tufting, Art, Craft, Cooking, Fitness, Dance, Music, Comedy, Theater, Wellness, Social, Talks and Other. Select any experience card to open its listing. **Ask the seat agent** opens the agent page.

**What changes.** The result count reflects all selected filters. The feed includes future open sessions, soonest first. Tonight runs from now until the local 4 AM cutoff. Tomorrow is the following 4 AM–4 AM period. The weekend covers Saturday 4 AM through Monday 4 AM, excluding elapsed time. The city, local date and today/tonight greeting give the results context.

**Card content.** Category, discount when applicable, local start, time until start, neighborhood, title, merchant, points estimate or Free, and current versus regular dollar price when applicable. A partner release is demo merchant inventory. A String-scouted listing represents a public event, with a discount estimated by Open Seats. Remaining seats appear when the source supplies a count. An image can fall back to category artwork.

**States.** Initial load, populated list, and updated results. Previous rows can remain visible while a different period loads. A failed initial request offers **Try again**. An empty filter combination offers **Set a watch for the next release**, which opens the agent page.

### Listing and manual hold · `/listing/:id`

- As a member, I want to inspect the event, merchant, location, price and source so that I understand what I am holding.
- As a member attending with others, I want to choose a quantity so that the hold covers my party.
- As a member, I want to know whether the hold succeeded so that I can move to checkout or choose another session.

**Controls.** **Explore seats** returns to the feed. **Seats** starts at one and accepts a positive whole number up to the disclosed stock. **Hold my seat** creates the order and opens its detail page. The listing itself has no payment form.

**Information and states.** Show title, description, merchant, category, neighborhood, image, discovery source, start, time remaining, and address when available. The detail distinguishes a known quantity from **Seat count undisclosed**. A free listing displays Free. A priced listing shows its per-seat points estimate, discounted dollars and regular price. When a connected balance is known, a quantity whose estimated total exceeds it triggers an advisory. That advisory does not block a staging hold.

During submission the control reads **Holding…**. Hidden, sold-out, expired and already-started listings cannot be held. Stock may change after a member opens the page. A rejected hold leaves the member there with the error. A successful hold records the quantity and total at the held price and reduces known inventory. The normal manual hold is ten minutes by default, capped at the event start. Separate loading and retry states cover missing or unreadable listing data.

### Seat agent · `/agent`

- As a member, I want to describe a time window, interests, neighborhood, budget and party size in one sentence so that I can set up a search without building filters.
- As a member, I want to choose between being notified and asking the agent to hold so that I control what happens on a match.
- As a member, I want to read the interpreted rule and pause, resume or cancel it so that the agent follows my current plans.
- As a member, I want to ask follow-up questions, request a hold and open the results so that I can act from the conversation.
- As a member, I want to see what the agent actually did so that I know whether I still need to pay.

**Create a watch.** Enter a sentence in **Watch for a seat**. **Thursday pottery** and **Weekend music** fill the field with editable examples. They do not submit it. **Create watch** requires nonblank text and changes to **Creating…** while pending. The parser interprets local dates, interests and keywords, neighborhoods including “near home,” a per-seat points or dollar budget, and party size. The default party is one. A request without a time gets a seven-day window. An invalid request, past time, unavailable model or other failure leaves the text available for correction. Success clears the input and refreshes watches and orders.

**Matching.** “Let me know” produces a notify-only watch. “Hold it for me” permits an automatic hold. A candidate’s start must fall inside a requested window. Category or keyword can satisfy the topic, with neighborhood, per-seat budget and known stock also checked. The matcher runs immediately and again as inventory changes. Notify-only announces each matching listing once per watch. Auto-hold selects the highest discount, breaking ties by earliest start, and holds the party quantity. An agent hold normally lasts at least 30 minutes, capped at the event start. The member still owns the checkout decision.

**Manage watches.** Each card shows a summary, time windows, categories, notify-only or auto-hold mode, and status. Active offers **Pause** and **Cancel watch**. Paused offers **Resume** and **Cancel watch**. Fulfilled links to **View held seat** when an order exists. Cancelled and expired watches remain visible without management actions. Releasing an unpaid watch hold can reactivate its watch while time remains. The same watch skips a listing it already held. The list has loading, error/retry and **No watches yet** states.

**Concierge chat.** Type in **Your message** and select **Send message**. A blank message cannot be sent. During **Thinking…** the input and submit control are disabled. The concierge can search availability, create a watch, hold seats, look up watches and orders, and read an available Bilt profile. Replies can include listing links, **View watch** anchors and **Review held order** links. The last link uses the one-tap checkout route described below. A successful mutation returns a receipt. Tool or model errors can surface as a reply or an inline error. Chat history stays in this mounted screen. Saved watches and orders persist separately.

### My seats, order detail and checkout · `/orders`, `/orders/:id`, `/pay/:id`

- As a member, I want a wallet of upcoming and past orders so that I can find a seat I held earlier.
- As a member with a hold, I want to see its deadline, quantity and total so that I can decide whether to pay or release it.
- As a member, I want a direct checkout link for a paid seat and a confirmation action for a free seat so that I can finish the appropriate flow.
- As a returning payer, I want the app to verify Bilt’s result so that I can distinguish a payment from an abandoned or expired checkout.
- As a member, I want to follow merchant booking and see its actual outcome so that I know whether I have a reservation or another step.
- As a member whose booking failed, I want the reason, retry eligibility and refund status so that I know what can safely happen next.

**Wallet.** My seats groups future, non-cancelled, non-expired, non-refunded orders under **Upcoming**. Other orders fall under **Past**, even if a cancelled event is still ahead. Each selectable row gives the local date/time, title, quantity, total estimated points and status. The first-use state links to **Explore seats**. Loading and fetch errors use the shared retry behavior.

**Order detail.** **My seats** returns to the wallet. **Listing details** opens the underlying experience. The order shows merchant, local start, neighborhood, quantity, dollar amount, estimated points and the staging-payment notice. The progress sequence is **Held → Checkout → Paid → Booking → Result**. Expired, cancelled, refunded and needs-attention states show their own status. A deadline passing on the client is distinct from the server releasing inventory.

| Order or return state | Member action and feedback |
| --- | --- |
| Held, paid seat | Countdown updates every second. **Pay with Bilt Checkout** opens Bilt’s hosted guest checkout. **Cancel hold** releases an eligible unpaid hold. While a request runs, other order actions are disabled. |
| One-tap link | Opening `/pay/:id` for an active, paid-price hold automatically requests a hosted checkout link and navigates there. A free seat still requires **Confirm free seat**. Ordinary order detail waits for a button click. |
| Held, free seat | **Confirm free seat** starts fulfillment without a Bilt charge. It is disabled after the hold deadline. |
| Checkout open | A member can reopen eligible checkout while the hold is active. An open session that Bilt could still charge can prevent cancellation or seat release. The page reports the server’s decision. |
| Returned without paying | A cancel return explains that checkout was abandoned. An expired-link return explains that the link can be reopened during an active hold. Neither return proves the order was paid or that the hold was released. |
| Returned from apparent success | The page reads Bilt’s session to verify payment. **Checking…** appears while pending. If Bilt still reports unpaid, the app retries briefly. **Check payment again** allows another verification. No cancellation control appears on this return. |
| Deadline passed, cancelled or expired | The elapsed countdown becomes a deadline message. New checkout is disabled. The server checks any existing Bilt session before it returns stock. Cancelled and expired orders remain in My seats. |
| Paid or booking | Payment has been verified, or a free seat was confirmed. The detail updates automatically while fulfillment is underway. The member may see booking steps before a final result exists. |
| Needs attention or refunded | Show the recorded failure reason. **Retry booking** is available in needs-attention state, although the server rejects a retry during unresolved refund processing. A failed paid booking with a payment ID can trigger a full refund attempt. Show **Refunded** only after Bilt confirms it. |

**Merchant fulfillment.** A partner-direct seat is recorded in the local merchant console and receives an Open Seats confirmation code. A scouted seat uses the String browser. During an active session, the order can show a live view, time-stamped steps and summary. After the session ends it can display the final screenshot if one was captured. The current UI has no replay-link control.

| Result the member sees | Meaning |
| --- | --- |
| Practice run complete | The dry-run browser stopped before registration or purchase. It uses synthetic attendee details. |
| Merchant payment needed | The browser stopped at the merchant payment step. The app has no merchant-payment completion control. |
| Booking confirmation | Partner fulfillment produced a local confirmation, or a live free RSVP was confirmed on the merchant site. Display a confirmation code only when one exists. |
| Failed or interrupted | Display the recorded reason, available steps and recovery status. A login requirement, uncertain action, missing attendee email for a live booking or vendor failure can require attention. |

The service can mark the order workflow as finished for a practice run or a merchant-payment handoff. The member-facing status uses the booking outcome to avoid promising a ticket. Live mode permits eligible free RSVPs. The booker never enters payment details or creates a merchant account.

### Account and Bilt sign-in · `/account`

- As a member, I want to link my Bilt account so that I can see my available rewards information.
- As a member, I want an alternate way to finish a redirect so that I can complete a sign-in started on another device.
- As a linked member, I want to refresh or disconnect my account so that I control the connection.
- As a member, I want to maintain my name, contact details and preferences so that the agent can use the right neighborhood and attendee details.
- As a demo operator, I want to see which integrations are configured so that I can explain which flows are available.

**Disconnected.** **Connect Bilt** hands the member to Bilt for sign-in and consent. The registered callback returns to localhost on port 45454, then back to Account with a success or error message. **Finish sign-in on another device** expands a required URL field and **Complete sign-in**. This accepts the address returned by Bilt for that sign-in attempt. Treat the pasted address as sensitive and omit it from mockups and screenshots. Expired or already-consumed attempts require a fresh sign-in.

**Connected.** Show points balance, tier, Bilt Cash and home neighborhood. Reward fields can individually say **Unavailable**. Neighborhood falls back to the local member profile. **Refresh profile** fetches fresh data. **Disconnect** removes the connection. Connection actions disable during requests and show errors, including rate limits. The header links to Account through the points balance, **Bilt account** or **Connect Bilt**, depending on available data.

**Member details.** Edit required name and home neighborhood, optional RSVP email and phone, and comma-separated interests. **Save details** validates the form, disables while saving, then shows **Details saved** or an inline error. These are local Open Seats details. **About this demo** reports the configured hold length, practice/live booker mode, and configuration status of Claude, String and Bilt Checkout. These indicators are read-only.

### Merchant console · `/merchant`

- As a merchant, I want to release spare seats for a particular session so that members can find and hold them.
- As a merchant, I want to preview the discounted price before publishing so that I understand the member offer.
- As a merchant, I want to correct stock and hide or reopen a release so that members see current availability.
- As an operator, I want to scan one source or all sources and see what came back so that I can refresh the public-event inventory.

**Release unsold seats.** Enter experience title, merchant name, category, description, neighborhood, optional address, local start date/time, total capacity, seats to release and regular dollar price per seat. Start must be in the future. Capacity and release quantity must be positive integers, with quantity at most capacity. Price accepts zero or a nonnegative amount to the cent. The initial form suggests pottery, four hours ahead, capacity 12, four seats and $40. The price preview recalculates points, dollars and discount as inputs change. Time to start and the share of capacity still open affect the estimate.

**Release seats** shows **Releasing…**, then **Seats released** and **View released listing** on success. Submission stays disabled until the form changes. Errors appear with the form. A release enters partner inventory and can immediately match a watch.

**Your inventory.** Partner rows show title and status. Change **Seats left** and select **Save**, or use **Hide**/**Reopen**. Quantity accepts zero through known capacity. Operations disable while pending. Inventory states include open, sold out, hidden and expired. Reopening does not create seats or move an elapsed start into the future. An empty console says **No partner releases yet**.

**Scouted by String.** **Scan all sources**, **Scan Luma** and **Scan Eventbrite** request background discovery. Each source has a description, last scan time and count or **No scans yet**, plus its last error if present. All scan buttons disable while the request is being sent. **Scan requested** acknowledges the request. The source result and activity show completion. Concurrent requests for the same running source are coalesced. **No sources configured** is a separate empty state. Scouted rows are outside the merchant inventory editor.

### Activity, shared navigation and recovery

- As a member, I want to see matches, holds and booking updates as they happen so that I can act before a hold expires.
- As a merchant, I want to see scan and listing activity so that I can verify an operation finished.
- As a returning or keyboard user, I want consistent navigation and a recovery path from an empty or unavailable page so that I can continue my task.

The **Activity** panel appears on Seat agent and Merchant console. It loads recent history, receives live server events, deduplicates them and shows up to 12 entries newest first. Entries show event kind, relative time and message. Member activity includes watch matches, holds, checkout, payment, booking and errors as emitted. A hold with a payment link offers **Review checkout**. Another order-linked entry offers **View order**. A notify-only match can be a text announcement without a link. Merchant activity filters to scan and listing entries. Source-specific scan errors also appear on the source row.

The stream shows **connecting**, **live** or **reconnecting** and reloads recent history on reconnect. **Loading activity…** and **No activity yet** are distinct. There is no separate inbox, read/unread action or notification preferences screen.

Across the app, **Skip to content**, the Open Seats home link, **Explore**, **Seat agent**, **My seats** and the account link provide navigation. The footer repeats home and Account and adds **For merchants**. Unknown routes show **Page not found** and **Explore seats**. Data sections generally show **Loading…**, a populated or empty state, or an error with **Try again**. Forms show their own validation or service error and keep the relevant action available for recovery.

### External assistants and demo-only screens

- As a member using an external assistant, I want it to find and hold a seat or manage a watch so that I can continue in Open Seats when payment needs my approval.
- As a demo operator, I want to rehearse checkout and booking states with simulated data so that I can show the flow without a vendor payment.

The Open Seats MCP supports search, listing details, watch creation/list/cancellation, holds, order list and order lookup. A hold returns a member checkout link. The assistant has no payment tool. These capabilities have no separate assistant-settings screen on the site.

A fixture-only build includes a **Simulated checkout** showing the sample title, amount, **Simulate payment** and **Return without paying**. An unknown sample order reports unavailable. A second fixture page supplies a simulated browser view. Both are excluded from the normal app. The normal hosted checkout page belongs to Bilt.

## Product boundaries and verification

| Area | Current boundary |
| --- | --- |
| Money and points | Bilt Checkout is guest staging with test payments. Points show an estimated equivalent and linked accounts can show a real balance. Production charges, points redemption and unattended payment are outside the build. |
| Availability and fulfillment | Partner releases are demo inventory. Scouted events are real public listings with estimated Open Seats discounts. Holding one reserves local inventory. An upstream merchant can still be sold out or require a separate step. |
| Notifications | Delivery is in-app activity while browsing, with recent history on return. Email, SMS, push and calendar integration are unbuilt. |
| Member and merchant scope | One local member, shared merchant console and NYC discovery. Multi-user authentication, merchant-specific access, payouts, revenue analytics and roster management are unbuilt. |
| Discovery and editing | The feed has time/category/neighborhood filters. Keyword and budget searches are available through the agent or MCP. The feed has no map, favorites or free-text search box. Watch rules have no edit-in-place control. Merchant inventory editing covers stock and visibility. |
| Recovery | The app can verify a payment and attempt a refund after failed fulfillment. Member-initiated refunds, exchanges, cancellation of confirmed merchant tickets and manual takeover of a browser session have no user flow. |
| Live verification | Verified with real services: public event discovery, a natural-language watch that held a match, creation of a staging checkout session, rejection of an unpaid return, and a String practice run that stopped before Register. Real-member Bilt profile reads, a completed hosted test payment and a vendor-confirmed refund still await live verification. |

Implementation reference: [screen components](https://github.com/iddobarnoon/open-seats/tree/925b2a1/apps/web/src/screens), [marketplace and order rules](https://github.com/iddobarnoon/open-seats/tree/925b2a1/apps/server/src/core), [shared domain states](https://github.com/iddobarnoon/open-seats/tree/925b2a1/packages/domain/src).
