# Open Seats design: handoff

Local design-iteration copy of **Open Seats** (Bilt members finding last-minute seats at NYC classes, shows and
workshops), built from the Dec 12, 2026 handoff doc: https://open-seats-design-handoff-jyiremt6ex2yczgw.blob.new/
The real app is `iddobarnoon/open-seats` (private, not on this laptop yet); screens here are mockups to move into
its `apps/web/src/screens` later. Sample data only (`src/lib/listings.ts`); names and places are made up.

Run: `npm run dev -- -p 3002`, then the app at http://localhost:3002 and the desk at http://localhost:3002/desk.

## The desk comes first

Every session starts at **/desk** (data in `.data/desk.json`, API `/api/desk`, local only, never in git).

1. Read the open notes, general and on screens, before anything else. Highest priority first.
2. The moment you start a note, mark it In progress (or push its screen). Keep one In progress task on Now.
3. Apply, then reply under the note in a sentence or two. "Done, word for word." when it's exactly what Kaya
   wrote; otherwise say where and why you departed. Then status Applied, `applied` = now.
4. Log as you go: Changes for every change; Decisions in Kaya's exact words with the date; Archive for cuts, with why.
5. Put drafts up in Review, don't describe them. The next version is a new round on the same screen
   (`PATCH screens {round: {src, ask}}`); flag it fresh.
6. Waiting on Kaya? Set the note back to Open with a reply saying exactly what's needed, and add a "Waiting on you" task.
7. During a push the desk is hers: don't edit desk code, restart the server or touch her tab. Check work in a headless browser and share proof.
8. Never invent a fact. Write `[?]` and ask.
9. Raise clashes with standing rules before making the change.
10. Kaya's notes are hers: never reword, reorder or delete them.
11. New standing direction ("from now on") goes in this file.

## Priority rule

5 the screens being iterated (now Explore, Listing, Seat agent) · 4.5 copy · 4 other app screens · 3 system and
process · 2 experiments · 1 someday.

## Areas

Explore, Listing, Seat agent, Design system, Process.

## Standing notes

- The handoff names no colors or type. The look is a quiet black-and-white default until Kaya picks a direction.
- Keep the doc's exact UI labels ("Hold my seat", "Watch for a seat", "Let me know", "Hold it for me", "Create watch", "Set a watch for the next release").
- A hold, a payment and a booking are three separate events; nothing on these screens should imply a hold charged anything.
- Concierge chat generative UI: `GENUI.md` is the engineering handoff (block catalog, rules, safety, test cases in
  `src/lib/genui.ts` and `src/lib/cases.ts`). From now on (Kaya, Dec 13), every chat design change updates it in the
  same step, and `npx tsx --tsconfig tsconfig.json scripts/check-genui.ts` must pass.
