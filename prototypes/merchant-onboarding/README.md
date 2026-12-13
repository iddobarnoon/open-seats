# Open Seats™ merchant onboarding (prototype)

The merchant-facing side of Open Seats™: a landing page that explains the product to local
businesses, and an onboarding flow that sets up a merchant and puts their first release live.

- **Landing page** (`/`): hero with a rotating business type, how it works (the Concierge text
  approval), who it's for (a pinned row of 12 merchant types), footer.
- **Onboarding** (`/onboarding`): goals → estimate (what empty spots could earn, with a typical
  week and a map of nearby members) → how full a typical session is → rules (release window,
  floor price, limits, blackout times) → first release → "You're live".

Everything is simulated: merchant profiles, member counts and estimates are made up, and drafts
are saved in the browser's localStorage only. There is no server and nothing here needs a key.

## Run it

You need Node 22+ and pnpm. This folder is its own project, separate from the pnpm workspace at
the repo root.

```
cd prototypes/merchant-onboarding
pnpm install
pnpm dev
```

Then open http://localhost:3000. If the partner app is already using port 3000, run
`pnpm dev --port 3001`.

## Built with

- Next.js 16 (App Router), React 19, Tailwind 4, TypeScript
- Motion for small interactions (screen transitions, card taps, counting numbers)
- GSAP for the big moments (the go-live sequence, the pinned merchant row)
- Map tiles from Esri's World Light Gray basemap, so the map needs an internet connection

## Notes before this goes anywhere public

- Some photos are other people's work (Cosmos and Pinterest finds). Fine for a hackathon demo;
  replace them before a public launch. The supper club photo shows "Le Supper Club" boxes and the
  comedy photo shows a "Comedy UO" sign, both real venues.
- The serif is Canela, loaded from trial font files in `src/fonts`. Trial fonts are for
  evaluation only: buy a license or switch fonts before a public launch, and keep this repo
  private until then.
- Brand logos (Square, Mindbody, Resy and others) are shown next to booking systems. Check each
  brand's guidelines before shipping.
- "Done" on the last screen goes to the home page for now. It should open the partner dashboard
  (`prototypes/partner-app`) once the two are joined up.
