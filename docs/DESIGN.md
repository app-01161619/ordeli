# Ordelook design system

A short guide to how the look is built, so it stays consistent when you add things.

## The idea
Ordelook is for people who make things (mugs, shirts, invitations, cakes), so it should feel warm, a little playful and trustworthy, not like a gray spreadsheet. The default look is **Ube** (purple yam) with a **mango** highlight, both familiar Filipino flavors. Every shop can pick a different color theme.

## Color themes
Defined once, in `js/theme.js` (`PALETTES`). Each theme has a light and a dark version.

| Theme | Feel | Main color |
|---|---|---|
| Ube (default) | modern, friendly | violet |
| Mango | sweet and warm | orange |
| Calamansi | fresh | green |
| Dagat | deep sea, calm | blue |
| Rosas | soft and playful | rose |

How it works:
- `theme.js` is loaded in `<head>`, so the saved look is applied **before the first paint** (no flash).
- It sets CSS variables on `<html>`: `--primary`, `--primary-strong`, `--primary-text`, `--accent`, `--grad-a`, `--grad-b`, the neutral grays, and more. Everything else in the CSS just uses those variables.
- Dark mode uses neutral dark grays (never pure black); only the accent colors change with the theme.
- The customer tracking page loads the same file, so it follows the phone's light or dark setting.

**To add a theme:** copy one entry in `PALETTES`, change the colors, add its name to the picker in `index.html` (`#paletteSwatches` and the hidden `#settingAccent`), and add a swatch color in `css/style.css` (`.palette-swatch[data-palette="..."]`). Then run `npm test`. The readability tests tell you if any color pair is too faint.

## Rules that keep it readable
- Text on a colored surface must reach WCAG AA (4.5:1, or 3:1 for large text). `tests/e2e/design.e2e.mjs` checks every screen in light and dark, in every theme.
- Use `--primary-text` (not `--primary`) for colored text, and `--success-text`, `--warning-text`, `--danger-text` for status messages. The plain `--success` and `--warning` colors are too light to read as text.
- Primary buttons use `--on-primary` for their text (white in light mode, dark in dark mode).

## Shape and depth
- Radii: 10 / 14 / 18 / 24 px (`--radius-*`). Cards use `--shadow-card`; things that float use `--shadow-pop`. Shadows are tinted by the brand color (`--shadow-rgb`).
- The page background has two soft color glows (`body::before`).
- Hero cards (dashboard greeting, sign-in header, customer shop card) share one gradient from `--grad-a` to `--grad-b`.

## Illustrations and logo
- `js/illustrations.js` holds ten original vector scenes (parcel, mug, calendar, phone, reviews, checklist, team, steps, QR, search) and the logo. They are plain inline SVG that use the theme's colors, so they work offline and recolor with the theme.
- Empty screens have a slot: `<div class="empty-illustration" data-illo="products"></div>`.
- The app icon is drawn by `scripts/generate-icons.mjs`. Edit the three colors at the top and run it to rebrand every icon size.

## Motion
All motion lives at the end of `css/style.css` ("MOTION") and respects the phone's "reduce motion" setting.
- Screens fade and rise in; lists and cards enter one after another (only while a screen is opening, so refreshes do not flicker).
- Dashboard numbers roll up to their value. The final number is always exact.
- The bottom dock slides in; the active tab pops; the Scan button has a soft pulse.
- Dialogs and toasts spring in; illustrations float and twinkle.
- Good moments get a short confetti burst and a gentle vibration (`celebrate()` in `js/delight.js`): last stage finished, new order saved, balance fully paid, and a finished order opened by a customer (once per visit).

## Where things are
| What | File |
|---|---|
| Color themes, dark mode | `js/theme.js` |
| Illustrations, logo | `js/illustrations.js` |
| Count-up, confetti, vibration | `js/delight.js` |
| Seller app styles | `css/style.css` (design layer starts at "DESIGN REFRESH") |
| Customer page styles | `customer/customer.css` (design layer at the end) |
| App icons | `scripts/generate-icons.mjs` |
