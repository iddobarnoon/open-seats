# Open Seats: working notes for agents

Open Seats is a marketplace of unsold seats at local experiences for Bilt members, with an
agent that books them. It is a hackathon project on two tracks: Bilt (Member MCP + Bilt
Checkout) and String (stealth browser + web access).

## Layout

```
packages/domain   Shared contracts: schemas, errors, the HttpApi definition, pricing. No I/O.
apps/server       Effect service. One folder per module under src/:
  AppConfig.ts ActivityFeed.ts KeyValue.ts Claude.ts   shared services (contracts + small impls)
  db/        SQLite client, migrations, SQL-backed KeyValue and ActivityFeed
  core/      Marketplace (listings, watches, holds, orders, matcher, scans)
  bilt/      BiltMember (Member MCP + OAuth) and BiltCheckout (staging checkout)
  string/    String Web Access client
  scout/     ScoutSources: real sessions found on the web with String
  booker/    Booker: books the seat on the merchant site with String Browser + Claude
  agent/     IntentParser and Concierge (Claude)
  http/      HttpApi handlers, SSE, OAuth callback, static files
  mcp/       The Open Seats MCP server
apps/web          Vite + React website
.reference/       Vendor docs saved locally (git-ignored): Bilt Checkout spec, String docs
```

Each service has a contract file (`Foo.ts`, a `Context.Service` with no implementation) and a
live layer in a sibling file (`FooLive.ts`, exporting `FooLive`). Depend on contracts, never on
another module's live file. Do not change a contract file or `packages/domain` without saying so
in your report: other modules compile against them.

## Effect

This project uses **Effect 4** (`effect@4.2.1`). Its API differs from Effect 3 and from most
of what is online, so read the docs that ship with the package before writing code:

- `node_modules/effect/AGENTS.md` (in `apps/server`): the style guide. Follow it.
- `node_modules/effect/ai-docs/src/**`: runnable examples (services, layers, schema, SQL,
  HttpApi server + tests, HttpClient, schedules, pubsub, streams, testing, AI).
- Type declarations in `node_modules/effect/dist/**/*.d.ts` are the source of truth for names.

Rules of the road:

- Errors are `Schema.TaggedError` classes and appear in the error channel; the shared ones are
  in `packages/domain/src/Errors.ts`. No thrown exceptions for expected failures, no `any`,
  no `as` casts to silence the compiler, no `// @ts-ignore`.
- Services are `Context.Service` classes; implementations are `Layer`s. Reusable effectful
  functions use `Effect.fn("Name.method")`.
- Parse everything that crosses a boundary (HTTP bodies, vendor JSON, model output) with
  `Schema`. Use `DateTime`, not `Date`, in domain code.
- Unexpected infrastructure failures inside a service (SQL errors, schema errors on our own
  rows) are defects: `Effect.orDie`. Keep service error types to domain errors.
- Secrets are `Redacted`; never log them, never write them to a file other than `.env`.
- TypeScript is strict with `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`.
  Relative imports end in `.ts`.

## Commands

```
pnpm install
pnpm typecheck                              # all packages
pnpm --filter @open-seats/server typecheck
pnpm --filter @open-seats/server test       # vitest (+ @effect/vitest)
pnpm dev                                    # server on :45454 and web on :5173
```

Must run on macOS, Windows and Linux: no shell-specific scripts, no native add-ons (SQLite is
Node's built-in `node:sqlite`), paths built with `node:path`.

## Things that are true about the vendors (checked 2026-12-12)

- **Bilt Checkout** is staging only, guest mode only, test cards only (Visa 4111 1111 1111 1111,
  03/30, 737). Hosted sessions with our own line items work. Headless payments and
  payment-method reads return `403 PARTNER_OPERATION_NOT_ENABLED`. No webhooks are registered:
  payment is confirmed by reading the session after the redirect back.
- **Bilt Member MCP** is production with the member's real account. OAuth public client
  `hackathon-connector`, PKCE S256, redirect fixed to `http://localhost:45454/callback`,
  scope `member:account:manage`. Access tokens 15 min, refresh tokens up to 5 days, 60 tool
  calls per minute per member. Six tools change the account (`make_reservation`,
  `cancel_dining_reservation`, `book_fitness_class`, `cancel_fitness_classes_booking`,
  `freeze_bilt_card`, `unfreeze_bilt_card`): never call those without the member's explicit OK.
- **String** key is on the Free plan: 3 browsers at once, 15 minute sessions, 10 new sessions
  a minute, and a finite credit balance. Be frugal: no loops that start sessions, close every
  session you open.
- **Claude**: use the official `@anthropic-ai/sdk` through the `Claude` service, model from
  config (default `claude-opus-5-5`), adaptive thinking, structured outputs via
  `output_config.format` / `messages.parse`, no forced `tool_choice`, no assistant prefill.

## Booking safety

The booker acts on real merchant sites. Default mode is `dry_run`: it must stop before the
final submit / register / place-order click. Never enter payment details anywhere. Never
create accounts on merchant sites. Tests and experiments use `dry_run` only.
