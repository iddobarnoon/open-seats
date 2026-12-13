# Open Seats: 2-minute demo

**The problem:** Bilt members sit on points and Bilt Cash they don't know how to use well, and some of it expires. A few blocks away, studios run classes at 40% full. Open Seats connects the two. It gives studios a weekly "fill these seats" plan they approve in the dashboard or by chatting with a concierge, and gives members an agent that spends their balance on those seats at a locked price.

## Before you start

```bash
npm run seed   # fresh simulated data; the demo class is always "tomorrow 7pm"
npm run dev    # Next.js on :3000 + OAuth callback listener on :45454
```

Open two windows: **Partner** at `localhost:3000/partner?studio=studio_kiln` and **Member** at `localhost:3000/member`. Connect your Bilt account on the member side beforehand (button in the top strip). Balances then show a green **Bilt** tag instead of "simulated".

## Script

| Time | Screen | Say / do |
|---|---|---|
| 0:00 | Partner home (Kiln & Co. Ceramics) | "This is a pottery studio in the East Village. Headline: $4,600 of Bilt Cash expires within a mile of them this month. That's aggregated, and no group under 10 members is ever shown." |
| 0:15 | The three cards | "Every Monday Open Seats forecasts the week. **Fill:** tomorrow's 7pm wheel class is forecast around 40%. Post 4 seats at 2,800 points, about $140. **Create:** 31 members nearby travel 2.6 miles for evening tufting and nobody close offers it. **Shift:** a class that's been under half full for 6 weeks, moved to when demand peaks. The logic is code; Claude only writes the wording." |
| 0:35 | Phone panel | "The owner is at the wheel, not at a laptop. They get the same card as a text." Type **YES**. "Seats are live, price locked until class time." |
| 0:50 | Member plan | Reload. "Here's a member. The top strip is their **real Bilt balance**, read through the Bilt MCP." Point at the green tags. "The agent wrote this plan from their balance and the live listings. The wheel class the studio just approved is in it." Open **Why these?** |
| 1:10 | Booking | Click **Book** on the wheel class. "2,800 points, locked. Pay with points, Bilt Cash or card." Click **Continue to Bilt Checkout**. |
| 1:20 | Bilt Checkout (staging) | Pay with the staging test card `4111 1111 1111 1111`, `03/30`, `737`. Bilt redirects back, and we confirm the session server-side before writing the booking. Show the confirmation. |
| 1:40 | Partner → Results | "Back at the studio: **1 seat filled, $35, new customer.** And here's that class, week over week: 40% every week until today." |
| 1:50 | Close | "Bilt would build it: it makes points worth more to members, brings merchants onto Bilt with demand data only Bilt has, and every booking runs through Bilt Checkout. MISSING.md lists the six APIs that would make this real." |

Backup beats if there's time: **Ask** tab ("Find me something creative Thursday under 3,000 points"), and switching the studio picker to **Avenue A Pilates** for the non-partner outreach preview ("23 Bilt members booked you this quarter").

## What's real and what's simulated

| Part | Status |
|---|---|
| Bilt Member MCP: OAuth (PKCE S256) and balance read | **Real.** Your production account, read only. Write tools are blocked in code, reads are cached 60 s, and tokens stay on the server. |
| Bilt Checkout | **Real, staging.** Server-side session creation, hosted page, session read to confirm. No money moves. Without staging credentials in `.env.local`, a clearly labeled simulated checkout stands in. |
| Recommendation logic (forecast, fill / create / shift, guardrails, privacy floor) | **Real code**, running on simulated data. |
| Claude (plan message, picks, chat, card wording) | **Real** when `ANTHROPIC_API_KEY` is set. Otherwise rule-based, and the UI says so. |
| Studios, classes, fill history, visit history | Simulated (seeded). |
| Demand signals, expiring Bilt Cash, non-partner card-spend aggregates | Simulated (seeded). |
| SMS approval | No longer shown in the app (approvals moved to Home and the Concierge). The handler a String or Twilio webhook would call still exists (`POST /api/sms/inbound`). |
| Open seats and pricing | Real: the studio's saved pricing limits drive every price (10% off at release, gliding to the floor by class time, Bilt Cash bonus on slow slots). Simulated: the ClassPass SmartRate range, until String web search is connected. |
| Partner concierge | Claude with tools when `ANTHROPIC_API_KEY` is set, otherwise a rule-based router over the same tools. Changes are proposed as cards and only happen when the owner confirms. |
| Member location, points earned, unused monthly credits (unless the MCP returns them) | Simulated, labeled in the UI. |

## Reset between runs

`npm run seed` rebuilds the database. Your Bilt connection is held in server memory, so it lasts until you restart `npm run dev`.
