# Concierge chat: generative-UI handoff

How the Open Seats concierge builds its replies, for the engineers moving the prototype into `apps/web` and
`apps/server`. Prototype only: every listing, price and code in it is made up.

## The idea in one paragraph

The model never draws UI. Each reply is a sentence or two of text plus up to three **blocks** picked from a fixed
catalog of 12, each filled with real data the server looks up. The client has one component per block. The model
decides *which* blocks and *what to say*; the server decides the *facts*; only the member's own taps *change*
anything (save a seat, pay, start a watch).

## What's in the package

| Piece | Where | What it is |
|---|---|---|
| Reply contract | `src/lib/genui.ts` §1 | The shape the model returns: `text`, `blocks[]`, `chips[]`, and every block's fields. To become Effect Schema in `packages/domain` (a contract change: flag it). |
| Block catalog | `src/lib/genui.ts` §2 | All 12 blocks: purpose, when to use, actions, what it must never do, where its data comes from, and which prototype component shows it. |
| Rules | `src/lib/genui.ts` §3 | Which blocks a reply uses, top to bottom, first match wins. Goes into the concierge system prompt. |
| Safety | `src/lib/genui.ts` §4 | Six rules no block may break. Each action that touches money or the account names the rule it obeys. |
| Test set | `src/lib/cases.ts` + `genui.ts` §5 | 59 cases, one per kind of ask: the message, the blocks, what the reply must make clear, the follow-up chips. |
| Checker | `scripts/check-genui.ts` | Confirms every case routes as designed and every block is covered by a case. |
| Live review | `/desktop/cases` | Every case with its design and the real chat beside it; Components tab shows the catalog. |

Run the checker from `design/`:

```
npx tsx --tsconfig tsconfig.json scripts/check-genui.ts
```

## The 12 blocks

Picks · Listing panel · One question · Step form · Save a place · Order · Confirmation · Receipt panel ·
Watch offer · Watch form · Watch status · Starter prompts. Full specs in `genui.ts`.

## How engineering uses it

1. **Server:** define the reply contract as Schema; the concierge (`agent/Concierge`) asks Claude for structured
   output in that shape (`output_config.format`), validates it, fills each `listingId` with facts from
   `core/Marketplace`, and drops any block that fails.
2. **Prompt:** the Rules table and the block "when / never" lines go into the system prompt as written.
3. **Client:** one React component per block, ported from the prototype component named in the catalog.
4. **Tests:** turn the 59 cases into evals: send each ask, check the reply's block types match `EVALS`, and check
   the reply text covers each "must make clear" item. A new kind of ask means a new case first.

## Keeping it current

Every chat design change updates this package in the same step: a new or changed block goes in the catalog, a new
behaviour goes in the rules, a new kind of ask becomes a case, then the checker runs. Open questions are marked `[?]`.

## Open questions

- Watches started from the chat don't reach the Watches page in the prototype yet [?].
- How often a watch checks (prototype says every 15 minutes) [?].
- Refund timing and cancellation rules per merchant [?].
- Add to calendar is a button only [?].
