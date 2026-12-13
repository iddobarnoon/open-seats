# Bilt member app design system

> Rebuilt on 2026-12-13 from five screenshots of Bilt's signed-in member interface: home with benefits and concierge panel, "Local favorites" list with map (all categories, then fitness), and the full-page AI concierge chat (empty and mid-conversation). Colors, fonts and weights are the ones measured on bilt.com (2026-12-12), which the screenshots match. Sizes marked *(s)* were read from the screenshots: they're at about 1.25× scale (calibrated on headings known to be 24px and 36px), so treat them as ±2px. Motion comes from the designlang extraction of bilt.com.
>
> Agents: read this before building or restyling any UI in this project. GT America is licensed and the brand is Bilt's; this file is for a Bilt prototype.

## Brand in one line

A calm, white workspace run by a concierge: an icon rail on the left, a curated feed in the middle, an always-there AI concierge on the right, and photography plus a muted map supplying all the color.

## Layout

| Region | Size *(s)* | Notes |
|--------|-----------|-------|
| Icon rail | ~72px wide, fixed | Bilt glyph at top; 5 solid icons (location, home, travel, rewards, wallet) ~22px, spaced ~55px; bottom: 3 grey circular buttons 50px (calendar, map, initials avatar) |
| Main feed | ~680px content column, left-aligned with generous left margin | Sections stack with ~40px between them |
| Concierge panel | ~350px wide, fixed right, full height | Map card on top (~160px tall, 32px radius), chat card below (32px radius, 1px border) |
| Search / map view | List ~736px left, map fills the rest | Close (×) button top left, search pill center, "Clear all" right |
| Full-page chat | Sidebar card ~345px (24px radius, 1px border) + centered conversation column ~810px | Input docked to the bottom of the column |

Page background is white; panels are white cards separated by 1px `divider` borders, not by shadows or background bands.

## Color

| Token | Value | Use |
|-------|-------|-----|
| `surface` | #FFFFFF (page #FDFEFF) | Page, cards, panels |
| `ink` | #161616 | Titles, list item names, chat text |
| `ink-muted` | #717171 | Subheads, descriptions, meta rows |
| `ink-subtle` | #999999 | "Powered by…", timestamps |
| `divider` | #E4E4E4 | Card borders, list row separators |
| `action-primary` | #202223 | Time-slot buttons, "View" on lists, active filter chip, user chat bubble |
| `on-primary` | #FDFEFF | Text on primary |
| `action-secondary` | #F0F2F4 | Filter chips, suggestion chips, "Try Text", "Clear all", carousel arrows, rail buttons |
| `selected` | #F3F4F5 *(s)* | Selected chat-history row |
| `pin-dining` | #A65B2A *(s)* | Map pins and icons for restaurants |
| `pin-fitness` | #6E7024 *(s)* | Map pins for fitness studios |
| `pin-health` | #C4475A *(s)* | Map pins for pharmacy / health |

Open Seats pin colors (same muted family, one per class type): fitness #6E7024, pottery #A65B2A, printmaking #3F6B8A, tufting #C4475A, cooking #8A6D1F.
| `map` | Light grey streets, pale green parks, pale blue water | Google Maps muted style; no colored roads |

Category color appears **only** on map pins. Everything else is greyscale.

## Typography

GT America VF for UI; weights 400 and 460 only. One new role compared with the marketing site: **an italic serif for editorial blurbs** on list items.

**In this project** GT America is licensed, so **Public Sans** stands in (variable weight, so 460 works; plain zero with no slash or dot; American-gothic shapes close to GT America). Numbers use the same font with tabular figures, never a monospace. **Source Serif 4 italic** stands in for the blurb serif. Don't use Geist or Geist Mono: Geist Mono's slashed zero is wrong for Bilt.

| Role | Font | Size / line-height *(s)* | Weight | Example |
|------|------|-------------------------|--------|---------|
| Page heading | GT America | 36px / 1.2 | 400 | "Members unlock exclusive benefits…" |
| Section heading | GT America | 24px / 1.2 | 400 | "Your benefits in Civic Center", "Concierge services" |
| Section subhead | GT America | 18px / 28px, `ink-muted` | 400 | "Curated by your concierge" |
| Card / list title | GT America | 20px / 1.3 | 460 | "Complete your profile", studio names |
| Body / description | GT America | 16px / 24px, `ink-muted` | 400 | Card copy, bullets |
| Editorial blurb | Serif italic (Georgia-like) | 19px / 1.4, `ink` | 400 | "Dance-inspired cardio and strength in TriBeCa…" |
| Meta row | GT America | 16px, `ink-muted` | 400 | 📍 "TriBeCa (0.42 mi)" · cuisine · $$$ |
| Button / chip | GT America | 14–16px | 460 | "Sun 9:30 PM", "Earn rewards" |
| Tile label | GT America | 14px / 1.3, centered, 2 lines | 460 | "Book your next class" |
| Chat message | GT America | 18px / 1.45 | 400 | Concierge replies, user bubble |
| Small / caption | GT America | 13px, `ink-subtle` | 400 | "Powered by Bilt's AI Concierge", "Now", "10h" |
| Points multiplier | GT America (tabular) | 16px "1X" over 12px "pts" | 400 | Badge on list photos |

Headings are sentence case, never all caps. Two-line titles truncate with an ellipsis ("Get more out of my membership with Rent…").

## Spacing

4px base. Card padding 24px; list rows 32px apart with a 1px divider between; chip gaps 8–12px; section gaps 40–56px *(s)*.

## Radius

| Token | Value *(s)* | Use |
|-------|------------|-----|
| `sm` | 12px | Points badge, selected history row |
| `md` | 16px | List photos, user chat bubble |
| `tile` | 22px | Square service tiles (squircle look) |
| `panel` | 24px | Chat sidebar, list map container |
| `card` | 32px | Benefit cards, concierge panel, map card |
| `full` | 9999px | Every button, chip, search field, input, avatar |

## Elevation

Flat. Cards use a 1px `divider` border and at most `0 2px 10px -3px rgba(0,0,0,.07)`. Real shadows only on things floating over content:
- Chat input and the white "View ↗" pill on photos: `0 4px 12px rgba(0,0,0,.18)` *(s, close to measured shadow-md)*
- Points badge and the close (×) button: `0 2px 8px rgba(0,0,0,.12)` *(s)*

## Components

### Buttons and chips (all pills)
| Variant | Look *(s)* | Used for |
|---------|-----------|----------|
| Primary | #202223 fill, white 16px/460 text, 42px tall, equal-width pairs | Time slots ("Sun 9:30 PM", "Sun 10:00 PM"), "View" on list rows |
| Photo pill | White fill, ink text, "View ↗", 34px, soft shadow, sits bottom-right on a photo | Benefit cards |
| Secondary | #F0F2F4 fill, ink text, optional leading icon, 34–42px | "Try Text", "Clear all", filter chips ("Earn rewards", "Today", "Class type") |
| Active chip | Primary fill, white text | Current filter ("Viewing studios") |
| Suggestion chip | #F0F2F4, icon + 16px text, 36px | "Explore local wine bars", "Plan my next vacation" |
| Icon circle | #F0F2F4 or white with shadow, 34–36px | Carousel arrows (disabled = lighter), close ×, panel controls |

### Benefit card
~296 × 344px, white, 1px border, 32px radius. Top: 24px solid icon, title 20px/460 (2 lines max), 16px muted body (3 lines max). Bottom ~40% is a full-bleed photo with a "View ↗" photo pill. Horizontal carousel; the last card is cut off by a white fade on the right edge; arrows top-right of the section.

### Service tile row
84px square photo tiles, 22px radius, label centered underneath in two lines. One row, scrolls horizontally, right edge fades out. Section header has a secondary pill action on the right ("Try Text").

### List row (search results)
Left photo ~346 × 230px, 16px radius, 1px border; a white points badge ("1X / pts", 12px radius, soft shadow) overlaps its top-left corner, and stacks when there are two ("2X" behind "1X"). Right column: title 20px/460, meta row with pin icon, italic serif blurb, optional muted bullets, then either one "View" button bottom-right or two equal time-slot buttons. Rows separated by a 1px divider.

### Search pill
Full-width pill, 1px border, two centered lines: 🔍 "Local favorites near {area}" (18px ink) over the active category (13px muted). Filter chips sit in one row underneath, the first one active.

### Map
Muted grey basemap, fills its panel edge to edge with 24px radius on the outer corners. Pins are colored teardrops with a white category glyph (fork-and-knife, dumbbell, medical cross); one color per category.

### Concierge panel and chat
- Empty state: grey service-bell illustration, "Welcome, {first name}" 22px/460, one muted line ("Your concierge handles payments, reservations, and trips around your home."), 13px subtle "Powered by Bilt's AI Concierge". Two suggestion chips stack above the input.
- Input: white pill ~58px tall, soft shadow, grey circular "+" on the left, "Ask anything…" placeholder, mic icon on the right.
- User message: right-aligned dark (#202223) bubble, 16px radius, white text, "Now" timestamp under it.
- Concierge message: no bubble, plain 18px text on white, thumbs up/down and timestamp underneath.
- Sidebar: Bilt wordmark, collapse icon, "New Chat" with pencil icon, muted "History" label, rows with truncated titles and right-aligned relative times ("10h"); selected row gets a light grey rounded background.

### Icons
Solid, filled glyphs at ~20–24px in #202223 (location pin, house, plane, card, calendar, bag, map). No outline icon sets mixed in.

## Motion

From the designlang extraction of bilt.com: 200ms for press and color (`cubic-bezier(0.22, 1, 0.36, 1)`), 300ms hover lift (`cubic-bezier(0, 0, 0.2, 1)`), 300ms spring for round icon buttons (`cubic-bezier(0.175, 0.885, 0.32, 1.275)`), 500ms slide-up entrances. Carousels scroll horizontally; nothing auto-plays in the member app. Respect `prefers-reduced-motion`.

## Voice

Concierge-first and personal: "Curated by your concierge", "Your concierge will book for you, and you'll be rewarded along the way." Greets by first name. Card titles are verbs ("Complete your profile", "Book your next class", "Find the perfect home"). Every listing says what you earn ("where Bilt Members earn 1X Points").

## Do

- Put an earn badge ("1X pts", "3X") on every bookable item's photo.
- Show bookable times as two equal dark pills under the item, not a dropdown.
- Pair every list with a map, and color map pins by category, never anything else.
- Keep the concierge input reachable on every screen (right panel, or full page).
- Use the italic serif only for the one-line editorial blurb on list items.
- Cards: white, 1px #E4E4E4 border, 32px radius, photo on the bottom part.

## Don't

- No colored buttons, badges or headings; color lives in photos and map pins.
- No shadows on resting cards; only floating things (input, photo pills, badges) get one.
- No square corners anywhere; every control is a pill.
- No bold: 460 is the heaviest weight.
- Don't put the concierge reply in a bubble; only the member's own messages get one.

## Source of truth

- Screenshots of the member app (5), 2026-12-13: layout, components, sizes *(s)*.
- bilt.com measurements, 2026-12-12: colors, fonts, weights, button colors (`--color-action-*`).
- designlang extraction (`design-extract-output/`): motion. Its "primary #a6d3ff" is the marketing site's announcement-bar link color and doesn't appear in the member app.
- Not seen in the screenshots, so not specified: forms, error states, checkout, dark mode.

## Partner app

Same frame as the member app: icon rail in two labelled groups, Open Seats (Home, Open seats, Reports) and Neighborhood OS (CRM, Marketing & automations), then Concierge; studio initials as the avatar. Open Seats screens show only seat metrics (posted, sold, sell-through, revenue); customer metrics belong to Neighborhood OS, which Home links to once, in a quiet grey card at the bottom and a feed with no right panel. The Concierge tab is a full-page chat styled like the member concierge: the owner's messages in dark bubbles, answers as plain text followed by small visual cards, the same input pill. Anything that changes data shows as a card with a 2px dark border and Confirm / Not now. Recommendations are white 32px cards with a type pill (Fill is the dark one), a 20px/460 title, the reason in the italic serif, and Approve / Edit / Skip pills. No dark hero panels: the member app has none.

## Stand-ins in Open Seats

- **Photos:** there are no class photos, so photo slots are colored tiles (`ClassTile`) with Bilt's sheen and scrim gradients. Swap in real photos when there are some.
- **Map:** a stylized sketch (grey land, white grid, pale parks and water) drawn in CSS/SVG, not Google Maps. Pins and home are placed from real studio coordinates.
- **Earn badge:** shows "1X pts" and is labelled simulated.

## Partner app: type, spacing, color (2026-12-13 audit)

Supersedes the sizes, colors and motion above for `/partner`.

- **Type:** eight sizes, two weights (400, 500), nothing under 12px, after Ramp's product type: label 12/16, small 14/20, body 15/22, card title 16/24, section title 20/28, page title 28/32, KPI figure 32/36, hero figure 48/52. Use the `t-*` classes in `globals.css` (they sit in `@layer components`, so utilities override them), not raw `text-[Npx]`.
- **Page header:** the product as a quiet 14px line, a 28px title, a 14px muted sub, actions right-aligned on the same row. Home's studio name is the same 28px.
- **KPI cards:** muted 14px label, the figure 8px under it, context pinned to the bottom so a row of cards lines up.
- **Spacing:** 4px grid. Cards pad 24px; 16px between cards in a grid; 24px between stacked sections; card title to content 16px.
- **Color:** one hue. Every color is a step of Bilt blue (`--blue-50` … `--blue-900`, sky `#99d5ff` is `--blue-300`) or a neutral grey. No greens, oranges, reds, yellows or pastels, including chart series, segments and status.
- **No AI tells:** no gradients (backgrounds, text, scrims, sheens, legends), no blurred glow blobs, no sparkle icons, no dashed "AI" outlines, no shimmering text, no staggered fade-up entrances, drifting cards, hover float-ups or count-up numbers. Suggestions are a flat `blue-50` box with a `blue-100` "Suggested" label.
