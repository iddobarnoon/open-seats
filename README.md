# Open Seats

Open Seats lets a Bilt member find discounted seats at local experiences in New York. A member can ask for a pottery class on Thursday evening, save a watch and have the concierge hold a matching seat. The member opens the order to pay through hosted Bilt Checkout.

Partner listings represent demo inventory released through the merchant console. Scouted listings come from public event pages through String. Open Seats estimates their discount and points value. Bilt Checkout uses guest staging sessions and test cards. It does not spend the member’s points.

## Consumer app

The pnpm web app uses the desktop designs from PR #2. New members at `/` start with PR #3’s Rent Day demo. Open `/onboarding` or `/member-intro` to replay it directly. The rent amount and payment animation are illustrative. No payment is initiated. **Continue** and **Explore Open Seats™** lead into the existing launch intro and questions. **Edit your preferences** goes straight to the form. Choose **Start exploring** to save interests, availability, party size, budget and alert preference to the local Open Seats member. On later visits the dashboard opens directly. Skip leaves the profile unchanged.

- `/desktop` opens Neighborhood directly. The bell carries a card into chat. The location filter estimates distances from neighborhood centers.
- `/desktop/chat` uses the concierge API. Watches can notify or automatically hold a matching seat. Payment always requires a separate checkout. Chat history lives in the current browser session.
- `/desktop/concierge` edits preferences and manages watches. Watch activity is real-time in the app. Alert frequency is saved, with no scheduled notification delivery.
- `/merchant` opens Neighborhood OS. Class releases and **Manage inventory** use the API. Guest, campaign, analytics, merchant chat and demand examples are demo content. Hearts and pledge selections persist, but pledge counts are examples and do not schedule classes.

The merged `design/` directory remains the reference for the original screens and variants. It is outside the runtime workspace.

## Merchant onboarding

Open [the merchant landing page](http://localhost:5173/merchant-onboarding) on the same site as the member app. **Get Started** opens `/merchant-onboarding/setup`. The merchant draft lives in this browser, and **Done** opens the existing `/merchant` demo dashboard. The setup flow simulates its first release. Use **Manage inventory** in the dashboard to publish to the member feed.

The web build uses the photos and trial fonts in `prototypes/merchant-onboarding` directly. The [prototype notes](prototypes/merchant-onboarding/README.md) cover demo data and licensing before public use.

## Run locally

Install Node 24 LTS and pnpm 10.17.1. The server uses Node’s built-in SQLite driver. From PowerShell, Windows Command Prompt or a macOS or Linux terminal, run:

```bash
git clone https://github.com/iddobarnoon/open-seats.git
cd open-seats
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:5173>. The API and Bilt callback use port 45454. The local marketplace runs with sample inventory and no vendor credentials. To enable integrations, copy `.env.example` to `.env` in the repository root with your editor, add the relevant keys and restart the server.

| Feature | Setup |
| --- | --- |
| Parse watches and chat | `ANTHROPIC_API_KEY` |
| Discover public sessions | `STRING_API_KEY` |
| Merchant browser | String and Anthropic keys. The default `BOOKER_MODE=dry-run` stops before submission. |
| Hosted Bilt Checkout | `BILT_CHECKOUT_CLIENT_SECRET` and access to the staging hosted page |
| Member balance and tier | Connect your account from Account. Open the app on the same machine as the server for the localhost OAuth callback. |

`pnpm start` builds the site and serves it with the API on <http://localhost:45454>. `pnpm typecheck`, `pnpm test` and `pnpm build` run the local checks. Bilt member credentials stay in memory by default. To keep a sign-in across restarts, set `BILT_MEMBER_STORAGE_KEY` in the local environment to a random 32-byte key in hex. SQLite stores the encrypted credentials.

The API reference is at <http://localhost:45454/api/docs> and the local Streamable HTTP MCP endpoint is <http://localhost:45454/mcp>.

See [the recovery plan](docs/plans/README.md) for verified flows, pending vendor checks and the per-module plans.
