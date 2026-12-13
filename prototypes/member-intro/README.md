# Open Seats™ member intro (prototype)

The opener for the demo, on desktop. It's Rent Day, and lots of members are in the Bilt app:

1. **Paying rent**: a short animation that resolves to "Rent paid", then moves on by itself.
2. **Happy Rent Day**: "$2,189 rent paid. Today, everything else earns 2x points." The house rises
   up and the "2x points today" and "Rent paid" chips pop out around it.
3. **Introducing Open Seats™**: a "New" badge, "Your neighborhood, unlocked.", and four places
   nearby fanned out as cards. "Explore Open Seats™" will lead into the member's Open Seats onboarding.

Click the Bilt logo to restart the demo.

On Rent Day, Bilt doubles points on everything except rent (up to 1,000 bonus points), so the copy
says "everything else earns 2x", not that rent earned 2x.

## Run it

You need Node 22+ and pnpm. This folder is its own project, separate from the pnpm workspace at
the repo root.

```
cd prototypes/member-intro
pnpm install
pnpm dev
```

Then open http://localhost:3002. It uses port 3002 so it can run next to the merchant site (3000
or 3001) and the partner app.

## Where things are

- `src/components/IntroFlow.tsx`: the screens in order, the member's name and rent amount.
- `src/components/screens/`: one file per screen, each with its own GSAP timeline.
- `src/components/LineArt.tsx`: the line-style house, check and key.
- `src/components/Art.tsx`: the soft ground shadow and sparkles shared by all three screens.
- `public/places/`: the four place photos, copied from the merchant site.
- `src/app/globals.css`: Bilt colors, type and button styles, shared with
  `prototypes/merchant-onboarding`.
- Motion for small interactions, GSAP (`src/lib/gsap.ts`) for big animations.

## Notes before this goes anywhere public

- The place photos are other people's work, fine for a hackathon demo only.
- The serif is Canela, loaded from trial font files in `src/fonts`. Trial fonts are for evaluation
  only: buy a license or switch fonts before a public launch.
