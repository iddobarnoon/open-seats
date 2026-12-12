# Bilt member and hosted checkout

## Starting point

Member OAuth, MCP and profile extraction helpers and the hosted checkout client exist. The BiltMember live layer is missing.

## Work

Wire PKCE state and token storage, refresh, read-only tool discovery and short-lived profile caching. Handle unauthenticated status and failures. Inspect checkout session creation and confirmation.

## Verification

Use mocked transport for OAuth and checkout reads. Leave the staging site password deferred. Production actions and payment are outside this test.

## Checkpoint

A live staging session launched for a matched hold, and its unpaid OPEN state was rejected at confirmation. Fake OAuth and MCP transports exercised sign-in, refresh, read-only profile discovery and disconnect. Real account sign-in, hosted payment and a live refund remain open.
