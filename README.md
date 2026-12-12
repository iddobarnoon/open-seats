# Open Seats

Too Good To Go for local experiences, for Bilt members: when a class or event still has empty
seats close to its start time, the seats show up on Open Seats at a steep discount, priced in
Bilt points. Tell the agent when you are free and what you like, and it finds a match, holds
the seat and sends you a one-tap Bilt Checkout link. After you pay, a stealth browser books
the seat on the merchant's own site while you watch.

Built for the Bilt hackathon on two tracks:

- **Bilt**: the Bilt Member MCP (the member's real points, tier and neighbourhood) and Bilt
  Checkout (the payment).
- **String**: the Web Access API finds real sessions with open seats on the public web, and
  the String stealth browser completes the booking on the merchant site.

## Run it

You need Node 22.13 or newer and pnpm (`corepack enable` gives you pnpm).

```
git clone https://github.com/iddobarnoon/open-seats.git
cd open-seats
pnpm install
cp .env.example .env      # Windows: copy .env.example .env
# fill in ANTHROPIC_API_KEY, STRING_API_KEY and BILT_CHECKOUT_CLIENT_SECRET in .env
pnpm dev
```

Then open http://localhost:5173. The API runs on http://localhost:45454, the port Bilt's
sign-in redirects to, so keep it free.

## How it is built

TypeScript end to end with [Effect](https://effect.website): typed errors, services and
layers, schema-validated boundaries, SQLite through Node's built-in driver. See `AGENTS.md`
for the layout and conventions.
