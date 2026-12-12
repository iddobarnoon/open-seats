# String discovery

## Starting point

The web access client, Luma source, classifier and NYC helpers exist. Source wiring is missing.

## Work

Register functioning NYC sources and implement horizon/limit enforcement, available-seat evidence, stable keys and actionable failures. Keep discovery explicit and control calls.

## Verification

Use offline source fixtures. Record which sources were exercised with String separately from fixture results.

## Checkpoint

Luma and Eventbrite are registered. Each returned 22 real sessions within the 72-hour window in the December 12 live check. Luma supplied remaining capacity where available. Eventbrite supplied on-sale status and price. Rerun one source with `node --env-file=../../.env --import=tsx scripts/scout-run.ts luma` from `apps/server`, substituting `eventbrite` for the other source.
