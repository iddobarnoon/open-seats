# Marketplace and database

## Starting point

The schema, storage queries, seed listings, matcher predicates and scheduled jobs exist. The Marketplace live service is missing.

## Work

Implement member, merchant, watch and listing operations using Store. Make holds and release/expiry transactional. Orchestrate hosted checkout, payment verification, booking, scans and activity. Preserve stock and order consistency across retries.

## Verification

Exercise last-seat contention, expired holds, watch deduplication and repeated checkout callbacks with SQLite and fake vendors.

## Checkpoint

The SQLite marketplace handles partner releases, scan upserts, stock, watches, matching, holds, Bilt order transitions and booking. Tests cover last-seat contention, repeated callbacks, hold expiry and refund reconciliation. The integrated hold and cancel check restored stock to its original value.
