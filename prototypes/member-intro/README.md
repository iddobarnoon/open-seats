# Open Seats™ member intro (prototype)

The member side of the story, in the Bilt app: right after a member pays rent, they see a
"Congrats, you paid your rent" moment, and then Open Seats™ is introduced to them as something
made from their interests.

The screens render inside an iPhone-sized frame on a laptop, and full screen on a phone.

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

- `src/components/IntroFlow.tsx`: the screens, in order. Each is a placeholder for now.
- `src/components/PhoneFrame.tsx`: the phone frame.
- `src/app/globals.css`: Bilt colors, type and button styles, shared with
  `prototypes/merchant-onboarding`.
- Motion for small interactions, GSAP (`src/lib/gsap.ts`) for big animations.

## Notes before this goes anywhere public

- The serif is Canela, loaded from trial font files in `src/fonts`. Trial fonts are for evaluation
  only: buy a license or switch fonts before a public launch.
