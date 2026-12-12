# Member experience and merchant console

## Starting point

The typed HTTP client, hooks, fixtures, Vite config and HTML exist. The React entry point and screens are missing.

## Work

Build the member feed, filters, hold and checkout flow, checkout return, watches, orders and agent chat. Give merchants a release form and scan controls. Use the existing live client by default. Distinguish point estimates, staging payments, partner listings and discovered events.

## Verification

Run the web tests, typecheck and production build. Open the live site and check the main flows and mobile layout.

## Checkpoint

All member and merchant routes ship in the production build. The real-server browser check covered a hold, cancellation, inventory restoration and mobile layout. The fixture build also exercised checkout return screens. Hosted Bilt payment still needs a staging session the member can complete.
