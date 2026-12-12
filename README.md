# Open Seats

Open Seats lets a Bilt member find discounted seats at local experiences in New York. A member can ask for a pottery class on Thursday evening, save a watch and have the concierge hold a matching seat. The member opens the order to pay through hosted Bilt Checkout.

Partner listings represent demo inventory released through the merchant console. Scouted listings come from public event pages through String. Open Seats estimates their discount and points value. Bilt Checkout uses guest staging sessions and test cards. It does not spend the member’s points.

## Run locally

Install Node 24 LTS and pnpm 10.17.1. The server uses Node’s built-in SQLite driver. From PowerShell, Windows Command Prompt or a macOS or Linux terminal, run:

```bash
git clone --branch wip/first-build https://github.com/iddobarnoon/open-seats.git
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
