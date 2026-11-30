# Business-ready upgrade (2026-11-07)

## Bugs found in the original code and fixed
1. **Finished orders never counted as "ready for pickup".** The check that decides whether production is complete looked for a field the stage helper never returned, so every order stayed "in production" on the dashboard and queue. Fixed at the source and covered by a test.
2. **Dashboard counts only saw the 40 newest orders** (the orders list capped at 200). A busy shop would get wrong "needs attention" numbers. All open orders are now loaded, payments in chunks of 100.
3. **A fake "A new version of Ordeli is ready" banner** appeared on every first visit.
4. **Settings, Update password never worked.** The sign-in wrapper did not provide the function it called.
5. **The "Waiting to sync" pill could not be tapped**, so the retry panel was unreachable. Settings now also has "View sync problems".
6. **The map picker opened at 0,0** (the ocean) when the fields were empty, and its pin image was blocked by the site's own security policy. It now opens at Manila with a pin drawn in CSS.
7. **Customers saw a broken "Open location in Maps" link** when the shop had no coordinates.
8. **Payment form errors were silent** (for example paying more than the balance). They are now shown on the form.
9. **Logging out left customer names and phone numbers cached on the phone.** They are now cleared on logout (the unsent offline queue is kept).
10. **Signup demanded GPS coordinates**, which stalls new shops. Location is now optional.
11. **The empty shop-logo box showed a broken-image caption** because elements marked `hidden` were still being displayed by their CSS. One global rule fixes this everywhere.

## Added
- **Bottom navigation** (Home, Orders, Scan, Events, More). Orders and Events were reachable only through dashboard cards before.
- **SVG icons** replace text symbols that render differently across Android phones.
- **Stage templates** in the production-stage editor (custom print, invitations, acrylic, stickers, apparel, food, simple) so a new shop is ready in two taps.
- **Payments work offline**, are saved on the device, and sync once with no risk of double entry (`seller_record_payment_idempotent`). Failed ones explain why and can be discarded.
- **In-app dialogs and toasts** replace the browser's alert, confirm and prompt boxes (seller app and customer page).
- **Privacy Policy, Terms and Delete Account pages**, linked from sign-in, registration and Settings.
- **Delete my account** (Settings, Privacy & account). It runs through a server endpoint that is off until you switch it on, and removes data in the one order the database allows.
- **GCash / Maya wording** for the e-wallet payment method.
- **Softer dark theme** (neutral gray instead of near-black blue), reduced-motion support, and a connection pill that only appears when it has something to say.
- **Web manifest** with an id, language, categories and home-screen shortcuts (Scan, Orders, Events).
- **`js/config.js`**: one place for your public address, support email and business name. QR cards now use `publicOrigin`.
- **Android link verification** (`/.well-known/assetlinks.json`) served from worker variables.
- **Host-it-yourself libraries**: the app looks in `/vendor` first and falls back to the CDN. Run `node scripts/vendor-libs.mjs`. Leaflet now loads only when the map is opened.
- **Release helper**: `node scripts/bump-version.mjs`.
- **Tests**: 27 automated tests (10 for the worker, 17 in a real browser against a stand-in backend that sends your real security headers). The tests for the fixes above were also run against the original code and fail there, which shows they catch the problems. The one-off password check showed the original error: "supabase.auth.updateUser is not a function".
- **Store assets**: six screenshots and a feature graphic, plus ready-to-paste listing text.

## Changed
- Deployment ignores `tests`, `docs`, `scripts`, `store-assets` and Markdown files so they are never published.
- Service worker pre-caches the app icons and, when present, the hosted libraries.

## Not done / still on your list
- **The SQL upgrade has not been run on your real database.** It is written against the names in your repository.
- **32 of the 35 database functions are not in the repository**, so I could not review their security. See checklist step 6.
- Real-phone testing (camera, low-end Android) is still needed.
- Filipino/Taglish language option, sales reports, and stock tracking are not included.
- The legal pages are drafts that match the app's behaviour. A lawyer should read them.
- The library download script could not be run here (no internet in my environment).
- Your domain, Play account, signing key and testers are yours to set up (see `LAUNCH_CHECKLIST.md`).
