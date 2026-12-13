# Open Seats: product design brief

*Written Dec 12, 2026. A handoff for another agent picking up this work. Read it top to bottom before touching anything.*

---

## 0. Read this first

- **What this is:** a design brief for **Open Seats**, a feature that helps Bilt members find and hold last-minute seats at New York classes, shows and workshops. The work so far is local design exploration, not production code.
- **Who you're working with:** Kaya, a product designer. Quote Kaya's words exactly when recording decisions. Kaya steers by short messages and screenshots, and expects you to think like a **senior product designer**: frame the problem, moments, constraints, principles, tradeoffs and metrics *before* proposing UI (section 4). Kaya's own words, Dec 12: "we need to think as a senior product designer remember".
- **The current direction, in one line:** Open Seats should *not* add new destinations to an already crowded app. The concierge chat is the one real surface; everything else is a light, earned entry point into it (section 5).
- **What's decided vs. open:** sections 3 and 5 are decided or recommended. Section 9 lists what must be validated before designing further. The most useful next design work is in section 10.
- **Don't** rebuild the browse screens (Explore, Watches, My seats) as primary surfaces. They were built first, and Kaya moved away from them (section 7).

---

## 1. Sources

| Source | What it is | Status |
|---|---|---|
| Handoff doc | https://open-seats-design-handoff-jyiremt6ex2yczgw.blob.new/ describes the working website as of Dec 12, 2026: every route, flow, state and UI label. **No colors, type or visual design.** | Read in full. Summarized in section 2. |
| Real app repo | `iddobarnoon/open-seats` (GitHub, private) at commit `925b2a1`: `apps/web/src/screens` (screens), `apps/server/src/core` (marketplace and order rules), `packages/domain/src` (shared states). | **Not accessible.** Kaya's GitHub login can't see it, and it isn't on this laptop. |
| Local design project | `~/Desktop/open-seats-design`, a Next.js 16.5 app with mockups plus a local "desk" for design review (section 8). | Built Dec 12. |
| Host app | Bilt's member app (rent, rewards, dining, and its own concierge). Open Seats would live inside it. | **No screenshots yet.** Ask Kaya for them. |

---

## 2. The product (from the handoff doc)

### 2.1 What it does
A Bilt member can find a last-minute seat at an NYC class, show or workshop. They can browse and hold one directly, or tell the **Seat agent** when they're free and let it watch for a match. A merchant console lets studios release unsold inventory.

### 2.2 The core rule: three separate events
**A hold, a payment and a booking are three different things.**
1. **Hold:** reserves inventory until a deadline. A manual hold lasts 10 minutes; an agent hold lasts at least 30 minutes. Both are capped at the event start.
2. **Payment:** the member authorizes on **Bilt's hosted checkout** (currently staging/test only). The agent has no payment tool and never pays.
3. **Booking:** the order page reports the merchant outcome. "Practice run complete" means the browser automation stopped before registering, so **the member has no ticket**.

Nothing in the UI may imply that a hold charged anything.

### 2.3 Inventory sources
- **Partner release:** a merchant releases seats from the console. These come with seat counts and capacity.
- **String-scouted:** public events found by String (browser automation) on Luma and Eventbrite. The discount is *estimated* by Open Seats, and the seat count is often undisclosed.

### 2.4 Seat agent and watches
- Natural-language watch, e.g. "Thursday pottery", "Weekend music". The parser reads local dates, interests and keywords, neighborhoods (including "near home"), a per-seat points or dollar budget, and party size (default 1). With no time given, the window is 7 days.
- **Two modes:**
  - **"Let me know"** (notify only): one heads-up per matching listing per watch.
  - **"Hold it for me"** (auto-hold): picks the highest discount (ties go to the earliest start) and holds the party size. The member still makes the checkout decision.
- Matching runs immediately and again whenever inventory changes.
- Watch statuses are Active, Paused, Fulfilled, Cancelled and Expired. Actions are Pause, Resume, "Cancel watch" and "View held seat". Watch rules can't be edited in place.

### 2.5 Concierge (the doc's chat)
It can **search availability, create watches, hold seats, look up watches and orders, and read the Bilt profile**. Replies can include listing links, "View watch" anchors and "Review held order" links (a one-tap route to checkout). Anything it changes comes back as a receipt, and errors appear inline. Chat history lives only in the open screen; watches and orders persist separately. There is also an MCP connection, so external AI assistants can search, watch, hold and look up orders, with no payment tool.

### 2.6 Order lifecycle
**Held → Checkout → Paid → Booking → Result**, plus Expired, Cancelled, Refunded and Needs attention.
- **Results:**
  - "Practice run complete": stopped before registering, using synthetic details.
  - "Merchant payment needed": stopped at the merchant's own payment step.
  - "Booking confirmation": shows a code, but only when one exists.
  - "Failed or interrupted": e.g. the site needed a login, or the vendor failed.
- Live mode permits eligible **free** RSVPs only.

### 2.7 Explore (as the doc describes it)
- **Time filters:** Any time, Tonight, Tomorrow, This weekend. "Tonight" runs until a 4 AM local cutoff; "This weekend" runs Saturday 4 AM to Monday 4 AM.
- **Category list:** Pottery, Tufting, Art, Craft, Cooking, Fitness, Dance, Music, Comedy, Theater, Wellness, Social, Talks, Other.
- **Neighborhood filter:** choices come from that period's inventory. Changing the time clears the neighborhood but keeps the category.
- The empty state, "Set a watch for the next release", leads into the agent.

### 2.8 Out of scope or unbuilt
- **Money:** real payments, points redemption and unattended payment.
- **Notifications:** email, SMS, push and calendar.
- **Accounts:** multi-user auth and merchant-specific access.
- **Merchant business:** payouts and analytics.
- **Member actions:** refunds or exchanges started by the member.
- **Discovery:** a map, favorites, or free-text search in the feed.
- **Live verification pending:** real-member profile reads, a completed hosted test payment, and a vendor-confirmed refund.

---

## 3. Decisions so far (Dec 12, 2026, in Kaya's words)

| # | Decision | Kaya's words |
|---|---|---|
| 1 | Iterate on a local, project-specific desk | "I wanna build it on like a localhost type like desk situation. It could be like specifically for this project where I can just do design iteration" |
| 2 | First screens: Explore + listing, Seat agent | "Explore + listing, Seat agent" |
| 3 | Open Seats lives inside the concierge; design its response architecture | "I feel like this could be something that's directly integrated into Concierge. We just need to come up with UI for what the chat would respond to with, like the response architecture. Like, in addition to obviously like being able to find all these different things and stuff" |
| 4 | It's a mobile app | "this is a mobile app so please change UI to fit mobile app" |
| 5 | Focus on AI-in-chat UI; establish how the concierge works and what people ask | "i think we should establish like how concierge works and stuff like you can ask questions in natural language and like we should establish some of the questions they would ask and stuff this is all about like ai in xhat and stuff so lowk we only need to figure out ai ui specifically for chat ?" |
| 6 | Every listing must sell "last minute" | "each listing should really emphasize the last minute seats aspect of the whole concept thing... how do we do that" |
| 7 | Don't add a separate system; surface it subtly in the existing app | "the app already contains so many other things and pages... this system we have prototyped is like not really doable since the app is already juggling a bunch of other things right... so like i feel like how can we have these things surfaced in more subtle ways" |
| 8 | Think at senior product designer level | "we need to think as a senior product designer remember" |

---

## 4. Product framing

### 4.1 The real problem
Open Seats isn't a feature that needs a home. It's **perishable supply** (a seat is worth nothing once the class starts) meeting a **rare member moment** ("I'm free tonight", "I've always wanted to try pottery").

The design question is **not** "where does it go?" It is: **when does a member have intent, and how do we meet it with the least new surface?**

### 4.2 Constraints
1. **The host app is crowded.** Rent, rewards and dining are its core jobs. Every new surface takes attention from those and must earn its place.
2. **Supply is thin and uneven.** It's NYC only, with a handful of releases a day, and scouted events often have no seat count. A browse screen will often be empty or weak, and **an empty marketplace hurts trust more than no marketplace.**
3. **The value is timing.** A great seat found 20 minutes late is a miss. Speed of match beats breadth of browsing.
4. **Money and trust.** Hold, payment and booking are separate. Members must never feel the agent spent their money. Auto-hold has to feel helpful, not presumptuous.
5. **Platform unknowns.** We don't yet know whether the real concierge can render custom cards, or whether push actions and Live Activities are available (section 9).

### 4.3 Member moments, ranked by value
1. **Latent interest:** "Tell me when pottery opens up." Set and forget. This is where an agent is uniquely good, and **likely the core of the product.**
2. **Spontaneous intent:** "What's on tonight?" High intent but infrequent. Best served by asking, not by a feed.
3. **Points motivation:** "I have points, what can I do?" A natural Bilt hook, but secondary.

### 4.4 Principles
1. **Pull before push. Push only when it's earned.** Interrupt someone only for a match against something they asked for.
2. **One real surface, light entry points.** The concierge is the product; other surfaces only lead into it.
3. **Time is the hero.** Every seat leads with "starts in…", not with a catalog look.
4. **Never imply payment.** Holds always read "Held · not paid yet", and checkout is the member's tap.
5. **Design for empty first.** No results should turn into "I'll watch for it", never a dead end.
6. **Words first, cards when useful.** Every concierge turn opens with a sentence. A card follows only when there's something to look at or do.
7. **Don't invent scarcity.** Seat counts show only when the source gives one.

---

## 5. Recommendation

### 5.1 V1: concierge-native, no new navigation
- **Concierge (with the seat reply cards) is the only Open Seats UI.** No Explore, Watches or My seats tabs.
- **Watches deliver matches as push notifications**, with a Hold action on the notification itself where the platform allows it.
- **A hold lives in a Live Activity / Dynamic Island:** the countdown plus "Pay with Bilt", so the urgent part leaves the app.
- **Held and booked seats join the host app's existing activity or wallet feed**, not a new tab.
- **One quiet entry point in the concierge's empty state:** a single suggestion chip, e.g. "3 seats open tonight near you", shown only when there's a real match.

### 5.2 V2: only once supply density proves out
Contextual nudges inside moments the member is already in, each shown only on a strong match:
- a compact home-feed row ("Pottery in Greenpoint · starts in 3h · 40% off")
- after a Bilt Dining payment
- on the points screen ("Use points tonight")

### 5.3 Cut for now
The browse feed (Explore) and the separate watch-management screen. They were built first; that was the wrong order. Keep their code as reference (section 8.4).

### 5.4 Success metrics
- **Primary:** watch match → hold rate; hold → paid rate; time from release to hold.
- **Supply side:** sell-through of released seats (what keeps merchants releasing).
- **Guardrails:** push opt-out rate; expired holds per member; share of agent auto-holds the member cancels.

---

## 6. Design work done (local mockups)

All screens use sample data (`src/lib/listings.ts`); names and places are made up. The look is a deliberately quiet black-and-white default, since the handoff has no visual design and Kaya hasn't picked a direction. Sample photos in `public/img` come from Kaya's own collection.

### 6.1 Phone app frame
- Every app route renders inside a 390 × 844 phone frame on a laptop (status bar, Dynamic Island), and full screen at phone width.
- The tab bar was **removed** after the chat-only decision. `src/components/TabBar.tsx` still exists but isn't mounted.

### 6.2 Concierge chat (`/concierge`), the main artifact
- **Opening:** the chat starts empty with "What are you up for?" and four suggested questions.
- **Playing a question:** tap a suggestion, or type something close. The concierge "streams" its answer from the question bank: a thinking line, then a working line, then words, then the card.
- **Composer:** pinned to the bottom.
- **Match alert:** after a few turns, a proactive "A seat you were watching for just opened" appears.
- **Playing one question directly:** `?q=<id>` plays a question on load.
- **Verification:** not yet checked visually in a browser after the last change. A headless check was blocked by a safety filter. **Look at it first.**

### 6.3 Reply types (`src/components/concierge/Replies.tsx`, spec at `/spec/concierge`)
| # | Reply | When | What it shows | Actions |
|---|---|---|---|---|
| 1 | Answer | Every turn | A sentence or two | None |
| 2 | Working | While a tool runs | "Searching…" settling into "5 found" | None |
| 3 | Seat results | A search with more than one match | Swipeable cards (the next one peeks). Each shows a countdown on the photo, discount, neighborhood, release age, seats-left bar and last-minute price. | Hold; tap the title for the listing |
| 4 | Seat detail | One seat is the answer | Countdown, description, seats left or "Seat count undisclosed", price | Seat stepper; "Hold my seat" |
| 5 | Hold receipt | After any hold | "Held · not paid yet", the countdown, seats, total points | "Review held order" (one tap to Bilt Checkout); "Cancel hold" |
| 6 | Quick replies | One missing detail would change the answer | 2–4 chips | Tap one, or type |
| 7 | Watch receipt | After creating a watch | What it understood, as fields (when, what, where, budget, seats), so a wrong read is easy to spot; the mode | "View watch"; Pause |
| 8 | Match alert | The agent speaks first | Which watch it matched, and the seat | Hold; "Not this one" |
| 9 | Order status | Asked about an order, or after paying | The Held → Checkout → Paid → Booking → Result track | Updates on its own |
| 10 | Booking result | Booking finished | A code (only if one exists), or "Practice run complete", or "Needs attention" | "Retry booking"; "View order" |
| 11 | Bilt profile | Asked about points or tier, or a hold is over balance | Points, tier, Bilt Cash, home | None |
| 12 | Error | Something failed or changed | Plain words | The next step ("Show similar") |
| 13 | Watch list | "What am I watching for?" | Watches with mode and status | None |

**Open question for Kaya:** should Answer and Working be reply types at all, and should seat results be a sideways row or a short list?

### 6.4 Last-minute signals (on every seat card)
1. **Time leads.** A live countdown pill, "Starts in 3h 24m", over the photo. Under an hour it switches to minutes and seconds with a pulsing red dot.
2. **Scarcity as a bar**, "3 of 12 left", turning red at a quarter or less. Partner releases only, since they give capacity; nothing is shown when the count is undisclosed.
3. **Freshness:** "Released 14 min ago" (partner releases).
4. **The price framed as a last-minute price:** "$42 last-minute · was $70". The doc says the time to start affects the price estimate, so the discount reads as a reward for going now.

### 6.5 Question bank (`src/lib/questions.ts`, spec at `/spec/questions`)
Sixteen natural-language questions in seven groups. Each records what the concierge understood (the parsed fields) and the replies it sends, in order. Typed messages are routed to the closest question by keywords, with a polite fallback.

| Group | Example questions |
|---|---|
| Find | "anything fun to do tonight near me?" · "pottery or tufting this weekend, under $70?" · "something for 4 of us friday night" (asks where) · "is there anything free tonight" |
| Decide | "which one's the best deal?" · "tell me more about the sauna one" |
| Hold | "hold 2 seats at the pottery class" |
| Watch | "let me know if a thursday pottery class opens up" · "if anything opens up for tufting next week, just grab it for me" (asks how many seats) · "what am i watching for right now?" |
| Orders | "did my pottery booking go through?" · "where's my ticket for tonight" |
| Points | "how many points do i have" · "can i cover the sauna for 4 with points?" (says it's short, can still hold) |
| Limits | "hold the late set at third rail" (sold out → error) · "can you book me a flight to miami" (out of scope → says what it does) |

How the concierge works, as written on the spec page:
- Members ask in their own words.
- It reads when, what, where, budget and how many from the message.
- It fills gaps from the Bilt profile (home neighborhood), and asks only when one missing detail would change the answer.
- Every reply opens in words, and anything it changes comes back as a receipt.
- It never pays.

### 6.6 Parked screens (code kept, not in navigation)
- Explore (`/`): chip time filters, category and area pills, single-column seat cards, empty state that leads to a watch.
- Listing (`/listing/[id]`): edge-to-edge photo with a back button, details, and a sticky hold bar that turns into the held state (countdown, "Pay with Bilt Checkout", "Cancel hold").
- Watches (`/agent`): the watch form with chips and both modes, the watch list with actions, and live activity.
- My seats (`/orders`): a stub.
- Desktop versions of all of the above: `.backup/app-desktop-dec12`, `.backup/components-desktop-dec12`.

---

## 7. What was tried and moved away from (and why)

| Tried | Why it moved | Keep? |
|---|---|---|
| Desktop web app with header nav, Explore grid, side-by-side listing, desktop Seat agent with a chat sidebar | "this is a mobile app" | Backup only |
| Phone app with a 4-tab bar (Concierge, Explore, Watches, My seats) | "we only need to figure out ai ui specifically for chat", then "the app is already juggling a bunch of other things" | Code parked |
| Treating placement as a list of options (six surfaces) | Not senior-level: it lacked framing, constraints, prioritization and metrics. Section 4 replaces it. | Superseded by sections 4–5 |

---

## 8. The local project

### 8.1 Run it
```bash
cd ~/Desktop/open-seats-design
npx next dev -p 3002
```
- App: http://localhost:3002 (concierge at `/concierge`)
- Desk: http://localhost:3002/desk
- Specs: `/spec/concierge` (reply types) and `/spec/questions` (question bank)
- Port 3001 is the Hangin site and 3000 is Kaya's personal site. Don't use them.

### 8.2 File map
```
src/app/(app)/layout.tsx          phone frame (status bar, no tab bar)
src/app/(app)/concierge/page.tsx  the playable concierge
src/app/(app)/page.tsx            Explore (parked)
src/app/(app)/listing/[id]/       listing + Hold bar (parked)
src/app/(app)/agent/page.tsx      Watches (parked)
src/app/spec/concierge/page.tsx   reply-type spec, phone width (local only)
src/app/spec/questions/page.tsx   question bank (local only)
src/components/concierge/Replies.tsx  every reply component + last-minute signals
src/lib/listings.ts               sample inventory, price/points helpers, period logic
src/lib/questions.ts              question bank, routing, starters
src/lib/useNow.ts                 current time, read in the browser only
src/app/desk/, src/app/api/desk/, src/desk/   the desk (local only)
HANDOFF.md                        working agreement for every session
.data/desk.json                   desk data (git-ignored)
```

### 8.3 The desk (read `HANDOFF.md`)
A local-only review board. Every session starts there.
- **Now:** a task board with Waiting on you / In progress / Next / Done lately.
- **Review:** screens framed at phone or desktop size, where Kaya pins notes, plus rounds, Push and Approve.
- **Feedback:** notes on how we work together.
- **Logs:** decisions in Kaya's words, changes, and the archive.
- **API:** `GET /api/desk`; `POST {collection, entry}`; `PATCH {collection, id, patch}`. Screen patches: `{push:true}`, `{round:{src, ask}}`, `{fresh:true}`.

The working agreement:
- Start from the open notes, highest priority first.
- Mark a note In progress when you start it.
- Apply the change, then reply under the note.
- Log changes, and record decisions in Kaya's exact words.
- Put drafts up as new rounds rather than describing them.
- Never reword Kaya's notes.
- During a push, don't touch the desk code or Kaya's tab.

**Desk state to fix:** it still shows the older Explore, Listing and Seat agent screens and tasks from before the pivot. Archive those (with why) and put up the concierge and spec pages as the current screens. The Concierge reply types screen points at `/spec/concierge`.

### 8.4 Technical gotchas (Next.js 16.5, Cache Components on)
- No `new Date()` during prerender. Read the time in the browser (`useNow`), or pass it in.
- No `export const dynamic`; it's incompatible with cacheComponents. The listing route uses `export const instant = false`.
- Read `node_modules/next/dist/docs/` before relying on Next APIs. This version differs from older training data.
- A clipped `box-shadow` inside `overflow: hidden` parents shows as a grey block. Prefer a 1px border inside the card.

---

## 9. Open questions (validate before designing further)

1. **Supply density:** how many releases a day, and how many match a typical member's interests? This decides whether anything beyond concierge plus push is worth building.
2. **The real concierge:** does Bilt's app already have one? Can it render custom cards, or only text and links? What does it look like? (Ask Kaya for screenshots.)
3. **Platform:** are push actions (Hold from the notification) and Live Activities available?
4. **Auto-hold trust:** does "Hold it for me" feel helpful or presumptuous? Suggest a quick test with 5 members.
5. **Visual direction:** Bilt's real type, color and components should replace the quiet default once known.
6. **Repo access:** `iddobarnoon/open-seats` access is needed to move designs into `apps/web`.
7. **Points math:** the mockups use 100 points per discounted dollar as a stand-in. Get the real estimate formula.

---

## 10. Next steps (in order)

1. **Look at the current concierge** (`/concierge`, `/spec/questions`) in a browser, since it hasn't been checked visually since the last change. Fix anything broken.
2. **Clean up the desk** to match the pivot (section 8.3).
3. **Get the host app's look:** ask Kaya for screenshots of the real app's home, concierge and activity feed.
4. **Design three moments end to end** inside that look, each as a Review screen on the desk:
   - **Watch set → match push → hold:** the watch receipt, then the lock-screen push with its Hold action, then the hold.
   - **"What's on tonight?" in the concierge:** including the empty case ("Nothing open right now. Want me to watch for something tonight?").
   - **Hold Live Activity → Bilt Checkout:** the Dynamic Island and lock-screen countdown, through the hosted checkout handoff, back to the order status.
5. **Then** the single concierge empty-state chip, and how a held or booked seat appears in the host app's existing activity feed.
6. Keep the reply-type and question-bank specs current as the design changes. They're the contract for whoever builds this.

---

## 11. Working with Kaya

- Short, plain updates: what's done and checked, what isn't, and the one decision waiting on Kaya. No hype.
- Show work rather than describing it: screenshots, or a screen on the desk.
- When Kaya asks *how something should work*, lead with framing and a clear recommendation, not a survey of options or more mockups.
- Ask only when you're genuinely blocked; otherwise pick a sensible default and say so.
- Don't push, deploy or share externally without asking. This project is local only.
- Treat Kaya's notes as theirs: never reword them. Record decisions in their exact words, with the date.
