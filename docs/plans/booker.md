# Merchant booking

## Starting point

String session, safety and browser tool helpers exist. The booker loop is missing.

## Work

Build the scoped String browser and bounded Claude loop, progress hooks and terminal outcomes. Close every session, block account creation and payment entry, stop dry runs before commitment.

## Verification

Use deterministic safety and lifecycle tests. All experiments run in dry-run mode.

## Checkpoint

The scoped booker is wired. Tests cover action boundaries and cleanup on interruption. A live Luma dry run stopped before Register with a screenshot and replay. The order view uses the booking outcome to distinguish practice runs from merchant confirmations.
