# Bilt design system

> Extracted from https://www.bilt.com (homepage, desktop 1440px and mobile 390px) on 2026-12-12. Agents: read this before building or restyling any UI in this project, and match it instead of inventing new styles. Token names in `code` are Bilt's own CSS custom properties. Values marked *(inferred)* weren't defined anywhere and were read from the screenshots.
>
> Bilt's fonts (GT America) are licensed and the brand is Bilt's. For a product that isn't Bilt's, keep the system (scale, spacing, shapes) and swap in your own fonts, logo and colors.

## Brand in one line

Quiet, photo-led and premium: near-white paper, near-black ink, one regular-weight grotesk with tight tracking, huge rounded photo cards, and pill buttons. Color comes from photography, not from the UI.

## Color

| Token | Value | Use |
|-------|-------|-----|
| `surface` (background) | #FDFEFF | Page background (largest painted area; `body` itself is #FFFFFF) |
| `white` | #FFFFFF | Cards, nav pill, alternate bands |
| `ink` (`--color-neutral-950`) | #030303 | Headings |
| `ink-body` | #161616 | Nav links, card titles, strong UI text |
| `ink-muted` | #717171 | Body and subhead copy (most-used text color) |
| `ink-subtle` (`--color-neutral-500`) | ~#777 / lab 47.8% | Legal and footnote text (mono) |
| `divider` | #E2E4E6 | Dividers, hairline borders (#E4E4E4 also seen) |
| `action-primary` | #202223 | Primary button fill and border |
| `action-primary-hover` / `-active` | #323435 / #3F4142 | Primary button states |
| `on-primary` | #FDFEFF | Text on primary |
| `action-secondary` | #F0F2F4 | Secondary button fill |
| `action-secondary-hover` / `-active` | #DDDFE0 / #CED0D2 | Secondary button states |
| `on-secondary` | #0B0C0D | Text on secondary |
| `announcement` | #0C2235 bg, #A6D3FF text, #FFFFFF link | Top announcement bar only |
| `scrim` | rgba(0,0,0,.40) | Over photos behind white text |

The CSS also defines `--color-brand` #D8FF3E (lime), `--color-brand-primary` (blue) and `--color-gold`, but none of them appear on the homepage. Treat them as campaign colors, not UI colors.

**Where it's defined:** `:root` custom properties on bilt.com (Tailwind v4 build, ~300 variables).

## Typography

One family, GT America VF, at weight 400 for everything including headings. Medium weight is `--font-weight-emphasis: 460`, used on buttons. Tracking is always negative.

| Role | Font | Size / line-height | Weight | Letter-spacing |
|------|------|-------------------|--------|----------------|
| Display (H1) | GT America VF | 48px / 52.8px (1.1) | 400 | -0.96px (-0.02em) |
| H2 | GT America VF | 36px / 43.2px (1.2) | 400 | -0.72px |
| H3 / card title | GT America VF | 24px / 28.8px (1.2) | 400 | -0.48px |
| Body large (hero subhead) | GT America VF | 18px / 28px (1.56) | 400 | -0.32px |
| Body / nav | GT America VF | 16px / 24px (1.5) | 400 | -0.32px |
| Button | GT America VF | 13px / 16px (14px on large buttons) | 460 | -0.32px |
| Small / card meta | GT America VF | 14px / 20px *(inferred)* | 400 | — |
| Mono (stats, legal) | GT America Mono VF | 12px / 16px legal; ~48px for big stat numbers *(inferred)* | 400 | -0.32px |

Fallback stack: `system-ui, -apple-system, sans-serif`; mono `ui-monospace, monospace`.
Mobile: H1 drops to 30px / 33px, H2 to 24px / 28.8px.

## Spacing

Base unit 4px. Scale in use: 4, 8, 12, 16, 20, 24, 32, 48, 64, 80, 128.

- Inside components: 8px × 16px button padding; 16px and 24px card/group padding
- Between elements in a group: 16px gap (by far the most common), 4px for tight label stacks
- Between sections: 128px top and bottom on desktop; footer 64px / 48px
- Content max-width: 1152px for content, 1280px for nav/footer, 960px for narrow text blocks

## Radius

| Token | Value | Use |
|-------|-------|-----|
| `media` | 16px | Small media, logos |
| `inset` | 24px | Panels inside cards (price box, edit form) |
| `banner` | 28px | Inline promo banner, stat cards *(inferred)* |
| `tile` | 32px | Class photo tiles |
| `card-hero` | 56px | Hero carousel photo cards |
| `squircle` | 66px | Feature photos ("Earn on housing" etc.) |
| `max` | 9999px | Every button, nav pill, tags |

## Elevation

| Token | Value | Use |
|-------|-------|-----|
| `shadow-nav` | 0 2px 10px -3px rgba(0,0,0,.07) | Floating nav pill, small chips |
| `shadow-card` | 0 16px 56px rgba(0,0,0,.16) | Hero photo cards |
| `shadow-photo-lg` | 0 0 0 1px rgba(0,0,0,.1), 0 1px 2px rgba(0,0,0,.04), 0 12px 32px rgba(0,0,0,.1) | Large photos |

Borders vs shadows: photo cards get shadows, not borders. Flat UI (stat cards, banner) uses a 1px `divider` border and at most a very soft shadow.

## Components

### Buttons
| Variant | Background | Text | Border | Radius | Height / padding | Weight | Used for |
|---------|-----------|------|--------|--------|------------------|--------|----------|
| Primary | #202223 | #FDFEFF | 1px #202223 | 9999px | 34px / 8px 16px (42px in hero) | 460 | "Join now", "Get started", "Sign up / Log in" |
| Secondary | #F0F2F4 | #0B0C0D | none | 9999px | 42px | 460 | "Explore all rewards" |
| Chip | rgba(255,255,255,.25) on white | #161616 | none | 9999px | 24px | 460 | "For Business ↗" next to the logo |

States: hover and active darken one step (`-hover`, `-active` tokens above). No color buttons.

### Cards
- **Hero photo card:** full-bleed photo, 56px radius, `shadow-card`, a 40% black scrim at the bottom with white 14px caption left and a muted category right.
- **Feature card:** 66px-radius squircle photo with a small round arrow button at the bottom right; H3 title and `ink-muted` description below, no box around the text.
- **Stat card:** white, 1px `divider` border, large radius, big mono number (e.g. "700K+") over a two-line muted label.

### Inputs
None on the homepage. If needed *(inferred)*: 42px tall, 9999px radius, `action-secondary` fill, `ink-muted` placeholder.

### Badges / pills
Pills only (9999px). The top nav is a white pill with `shadow-nav` holding four 16px text links.

### Section patterns
- Every section is centered: H2 (36px, weight 400) with an optional one-line `ink-muted` subhead, then content, then at most one centered pill button.
- 128px vertical padding, no background bands; the page stays #FDFEFF from top to bottom.
- Hero: H1 + 18px muted subhead (max ~700px wide) + one primary pill, over a faint pale-blue map illustration, followed by a horizontal carousel of tall photo cards.
- Lists (partners) are simple icon + 14px label rows in 4 columns with small grey category labels.
- Proof row: grey press logos in one line under an "As seen in" caption.
- Footer: three columns of small links, wordmark at the bottom left, social icons at the right, mono legal text.

## Motion

From a second extraction (designlang, 2026-12-13). bilt.com moves a lot, but briefly and softly.

| Token | Value | Use |
|-------|-------|-----|
| `duration-instant` / `sm` / `md` / `lg` / `xl` | 70 / 200 / 300 / 500 / 800ms | Press feedback / button color / hover lift / entrances / long fades |
| `ease-out-expo` | cubic-bezier(0.22, 1, 0.36, 1) | Button press, slide-up entrances |
| `ease-out` | cubic-bezier(0, 0, 0.2, 1) | Card hover lift and shadow |
| `ease-standard` | cubic-bezier(0.4, 0, 0.2, 1) | Color and opacity changes |
| `ease-spring` | cubic-bezier(0.175, 0.885, 0.32, 1.275) | Round arrow buttons scaling on hover |

- Entrances slide up 16px and fade in over 500ms; siblings stagger by about 70ms.
- Hero cards land from 128px below, then drift ±0.6° forever.
- Interactive cards lift 4px on hover with a larger soft shadow.
- Everything turns off under `prefers-reduced-motion`.

## Gradients

Only on photos, never on UI chrome:
- `grad-scrim`: transparent until 54%, then to 62% black at the bottom, behind white captions on photos.
- `grad-sheen`: 21% white fading out by 64%, a soft highlight at the top of dark photo cards.
- `grad-fade-up`: white rising from the bottom, fading the hero map illustration into the page.

## Voice

Friendly, addresses the reader as "you", headings in sentence case and short. CTA verbs on bilt.com: join, explore, get, sign up.

## Do

- Use weight 400 for all headings and 460 only for buttons; never bold.
- Use negative tracking everywhere: -0.02em on headings, -0.32px on body.
- Body copy is `ink-muted` #717171 at 18/28 or 16/24; headings are `ink` #030303.
- Every button is a 9999px pill; primary is #202223 with #FDFEFF text.
- One primary button per section, centered under the content.
- Photos carry the color: large radius (56–66px) with a soft, large shadow.
- Sections are 128px apart on desktop, content within 1152px.

## Don't

- No colored UI accents: no brand-colored buttons, links or headings (the lime and blue tokens aren't used on the homepage).
- No gradients on UI, and no background bands between sections.
- No bold or semibold headings, and no all-caps headings.
- No square or small-radius cards. Radii come only from 16 / 24 / 28 / 32 / 56 / 66 / 9999px.
- No pure #000000 text; use #030303 for headings and #161616 for UI text.

## Source of truth

- Tokens: bilt.com `:root` custom properties (`--color-action-*`, `--color-surface`, `--color-divider`, `--font-weight-emphasis`, `--shadow-photo-*`); measured with headless Chrome, raw output in `.design-extract/tokens.json`.
- Components: no code access; described from screenshots in `.design-extract/`.
- A second extraction (designlang, in `design-extract-output/`) labels `#a6d3ff` as primary and `#0c2235` as secondary. Those are only the announcement bar's link and background; its own button cluster measures `lab(13 …)` = #202223, so this file keeps #202223. Its "body 48px" and "foreground #ffffff" are the H1 and the footer.
- When this file and the live site disagree, the site wins; re-run the extraction.
