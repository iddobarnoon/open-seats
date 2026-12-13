# Open Seats

Bilt hackathon prototype with two apps on one backend.

- **Member app** (`/member`): an agent that spends a member's points and Bilt Cash on local classes at a locked price, and books through Bilt Checkout.
- **Partner app** (`/partner`): forecasts which classes will under-fill, recommends weekly fill / create / shift actions, and reports results. The rail is split in two. **Open Seats**, the product we pitch: Home (seats sold, sell-through and revenue from seats that would have sat empty), Open seats (the empty seats in the next classes, what members pay for each, and a ClassPass SmartRate comparison) and Reports. **Neighborhood OS**, the marketing layer on top: CRM and Marketing & automations, where first-time and repeat customers live. Then a Concierge the owner can chat with (it can approve, skip and edit too, after the owner confirms).

Studios come in three tiers (studio picker in the partner app):

| Tier | Sees | Seeded example |
|---|---|---|
| **Bilt partner** | Open Seats plus Neighborhood OS (Bilt's member data, CRM, marketing and automations) | Kiln & Co. Ceramics |
| **Open Seats partner** | Only their Open Seats data. CRM and Marketing show counts only, as the case for becoming a Bilt partner; the APIs and the Concierge refuse that data | Ink & Press Print Shop |
| **Not on Open Seats** | The outreach preview Bilt would send to sign them up | Avenue A Pilates |

See [DEMO.md](DEMO.md) for the 2-minute script and the real-vs-simulated table, and [MISSING.md](MISSING.md) for what we needed from Bilt.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in keys (all optional; see below)
npm run seed                 # simulated NYC data in data/open-seats.db
npm run dev                  # http://localhost:3000 + OAuth listener on :45454
```

| Key | Without it |
|---|---|
| `ANTHROPIC_API_KEY` | Plan, chat and card wording fall back to rules and templates |
| `BILT_CHECKOUT_CLIENT_ID` / `_SECRET` (staging) | A labeled simulated checkout page stands in |
| Bilt MCP | Nothing to set: public PKCE client `hackathon-connector`. Click **Connect Bilt account** |

## Safety rules the code enforces

- Secrets live only in `.env.local` (git-ignored) and are read in server modules marked `server-only`. The Checkout client secret is used in `src/lib/bilt-checkout.ts` and nowhere else.
- Bilt MCP is **read only**. `callReadTool()` in `src/lib/bilt-mcp.ts` is the only path to `tools/call`, and it refuses the six documented action tools plus anything whose name looks like a write.
- MCP tokens are kept in server memory, keyed by an httpOnly session cookie, and refreshed with the refresh token. Balance reads are cached 60 s, and the app stops itself at 50 calls per minute (Bilt's limit is 60).
- Partners only ever see aggregates with at least 10 members, and hashed member references.

## Layout

```
src/app/member/*        member screens (plan, chat, booking, confirmation)
src/app/partner/*       partner screens (home, reports, CRM, marketing & automations, open seats, concierge chat, non-partner preview)
src/app/api/*           route handlers (everything touching credentials)
src/lib/engine.ts       forecast + fill/create/shift rules (logic in code)
src/lib/claude.ts       Claude: wording, plan, chat (with rule fallbacks)
src/lib/bilt-mcp.ts     Bilt MCP OAuth + read-only client
src/lib/bilt-checkout.ts Bilt Checkout SDK (staging) client
scripts/seed.ts         simulated data
scripts/oauth-callback.mjs  :45454/callback -> Next route
```
