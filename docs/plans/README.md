# Open Seats recovery plan

Resume on `wip/first-build`. The scaffold is on main at `3298f2d`. The seven interrupted modules were saved together at `804a856`. Start with `git status -sb` and `git log -5 --oneline` to locate later checkpoints.

## Work order

Use at most two Codex helpers at once. The lead handles integration, fixes dependencies and reviews each batch.

| Owner | Plan | First checkpoint |
| --- | --- | --- |
| Marketplace | [Core](core.md) | SQLite holds, orders and watches |
| Website | [Web](web.md) | Live member and merchant screens |
| Discovery | [Scout](scout.md) | A registered NYC source |
| Booking | [Booker](booker.md) | Bounded, dry-run-safe merchant flow |
| Bilt | [Member and checkout](bilt.md) | Auth and read-only profile layer |
| Agent | [Concierge](brain.md) | Tested tool loop |
| Integration | [HTTP, MCP and runtime](api.md) | Start and exercise the integrated app |

First pair marketplace and website. Then pair discovery and booking. The lead can implement Bilt, concierge and runtime while the pairs work.

## Handoff

At each checkpoint record implemented files or features, exact checks and the next open dependency below. Commit and push the reviewed checkpoint to the working branch. Keep credentials, member data, and vendor responses containing tokens out of this file. Distinguish mocked, local and live checks. Keep hosted staging payment deferred.

## Checkpoints

- Recovery start, 2026-12-12. The first-build snapshot is on GitHub. The live marketplace, Bilt member, concierge, scout and booker layers, React entry and server entry are absent. The staged checkout password is deferred.
- Bilt member and concierge. Wired PKCE sign-in, serialized refresh, read-only MCP tool discovery and cached profile reads. The concierge now searches, creates watches and issues hold receipts via the marketplace. Ran server Vitest on `test/http test/agent test/bilt test/db` with 111 passes and 2 skips. OAuth, account reads and Claude tool use were checked with local test doubles. A real member sign-in is still unverified.
- Marketplace and discovery. SQLite tests cover last-seat contention, expiry, repeated payment callbacks, free partner reservations and refunds. A live read through String returned 22 Luma and 22 Eventbrite listings within 72 hours on December 12. Eventbrite reports ticket availability and price. Its remaining quantity stays unknown.
- Local app with live integrations. The production build served 20 seeded listings. A real Claude request produced a Saturday 5–9 PM rule and the marketplace held a matching seat. The held order opened a real Bilt staging session. Reading it back before payment returned HTTP 409 with status OPEN. A separate concierge chat found the seeded pottery class. The hosted pay step remains deferred.
- Member token storage. Credentials stay in memory unless a local encryption key is configured. With a key, SQLite receives only authenticated ciphertext. Verified against a fake account and with an encrypted store round trip.
- Website, runtime and booking. The built app serves the member feed, seat agent, orders, account and merchant console. Browser smoke tests used the real server and a fresh SQLite database. Holding and cancelling restored stock, the activity stream connected, and the screens fit a 390 px viewport. An SDK client listed MCP tools, searched inventory and obtained a hold link.
- Live merchant practice. The String browser opened a scouted Luma market in dry-run mode, found Register, stopped before clicking it, and returned a final screenshot and replay link. An earlier run against a mid-build server reached the control but recorded a failure. Restarting with the final booker produced the verified dry-run outcome. No RSVP or merchant payment was submitted.
- Linux verification. With Node 24 and pnpm 10.17.1, frozen install, workspace typecheck, tests (129 passed, two opt-in Claude cases skipped), web build and `node apps/server/scripts/smoke.mjs` passed. The smoke script starts the built app with a temporary database, holds and cancels a seat, and verifies inventory restoration.

- Windows and macOS verification. GitHub Actions tested commit `7f8b8a2` on both operating systems with Node 24. Frozen install, workspace typecheck, tests, production build and the real SQLite hold/cancel smoke test all passed. [CI run](https://github.com/iddobarnoon/open-seats/actions/runs/48960295701)

## Remaining vendor checks

1. With the member present, connect Bilt on the Account page and validate the real account fields. OAuth and profile behavior have local transport coverage.
2. When the organizer permits hosted staging access, complete a test payment, verify its callback and then verify a refund. No real money or points have moved.
