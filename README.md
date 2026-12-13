# Open Seats

Open Seats lets a Bilt member find discounted seats at local experiences in New York. A member can ask for a pottery class on Thursday evening, save a watch and have the concierge hold a matching seat. The member opens the order to pay through hosted Bilt Checkout.

Partner listings represent demo inventory released through the merchant console. Scouted listings come from public event pages through String. Open Seats estimates their discount and points value. Bilt Checkout uses guest staging sessions and test cards. It does not spend the member’s points.

## Consumer app

The pnpm web app uses the desktop designs from PR #2. New members at `/` start with PR #3’s Rent Day demo. Open `/onboarding` or `/member-intro` to replay it directly. The rent amount and payment animation are illustrative. No payment is initiated. **Continue** and **Explore Open Seats™** lead into the existing launch intro and questions. **Edit your preferences** goes straight to the form. Choose **Start exploring** to save interests, availability, party size, budget and alert preference to the local Open Seats member. On later visits the dashboard opens directly. Skip leaves the profile unchanged.

- `/desktop` opens Neighborhood directly. The bell carries a card into chat. The location filter estimates distances from neighborhood centers.
- `/desktop/chat` uses the concierge API. Watches can notify or automatically hold a matching seat. Payment always requires a separate checkout. Chat history lives in the current browser session.
- `/desktop/concierge` edits preferences and manages watches. Watch activity is real-time in the app. Alert frequency is saved, with no scheduled notification delivery.
- `/merchant` and `/desktop/merchant` open the partner dashboard. The last onboarded studio in this browser is selected by default. With no saved studio the dashboard opens the Kiln demo.

The merged `design/` directory remains the reference for the original screens and variants. It is outside the runtime workspace.

## Merchant onboarding

Open [the merchant landing page](http://localhost:5173/merchant-onboarding) on the same site as the member app. **Get Started** opens `/merchant-onboarding/setup`. The draft stays in this browser. **Finish setup** saves the studio, rules and first release in the marketplace database. **Done** opens `/partner?studio=…` for that studio. Times are New York local time. A manual first release is immediate, with the seat count capped at the session limit. Subsequent recommendations follow the saved rules.

The workspace reuses the merged partner UI and request handlers from `prototypes/partner-app/src`. Run the normal pnpm commands below. The Effect server serves `/api/partner/*` and initializes partner tables alongside marketplace inventory on first launch. No separate Next server or seed command is needed. Approved seats have a locked price of 1.25¢ per point. Holds reserve inventory, and confirmed orders update class occupancy, guests and sales. The business concierge uses the configured Claude client and falls back to rules when unavailable. Public web signals use String where supported.

This is a shared local demo with a studio picker and no merchant authentication. The sample pottery business Greenpoint Clay Studio includes six weeks of simulated sales for Reports. Other newly onboarded businesses start with an empty sales history. Demo histories, nearby demand, campaign delivery and outside booking-system connections are simulated. Schedule changes, bundles and automation definitions persist locally. Only individual seat releases go through the marketplace checkout.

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

To connect Grok Bot or try another cloud assistant, use the [private agent connector](docs/agent-connectors.md). It exposes search, listing details and holds on a dedicated, authenticated port.

See [the recovery plan](docs/plans/README.md) for verified flows, pending vendor checks and the per-module plans.

## Private Netlify demo

Use a private Netlify project with team login on every deploy. The app shares one demo member and a studio picker. Do not make it public or enter personal account data. Bilt Member sign-in stays local. Hosted checkout uses staging, and the browser booker is restricted to dry runs.

The web build runs on the CDN. Netlify Server runs the Effect API, partner routes and live activity stream in one Node 24 instance. Keep the scale limit at one. The server restores SQLite from Netlify Blobs at startup, checkpoints writes with revision checks, and saves background changes every 15 seconds and at shutdown. Preview deploys have separate snapshots. Background matching and expiration resume when the instance wakes. Automatic external scans are disabled to limit demo usage.

Netlify AI Gateway supplies Claude by default. Configure BILT_CHECKOUT_CLIENT_SECRET and STRING_API_KEY as secret production environment variables in the Netlify project to enable their integrations. No credentials belong in the frontend or git.

Run `pnpm install --frozen-lockfile` and `pnpm build:netlify` at the repository root. For a manual deploy with Netlify CLI 27.17 or newer, run this from the parent of the checkout using the intended private project name. The explicit working directory selects the monorepo root. Omit `--prod` for an isolated preview.

```
netlify deploy --cwd ./open-seats --site open-seats-nyu --no-build --prod
```

Verify the private site with Netlify login. Check `/api/config`, `/chat` and `/partner?studio=studio_kiln` on the main site URL. Check that a signed-out browser sees the Netlify login screen.
