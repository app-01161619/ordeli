# Ordelook

Orders, production tracking (with QR codes) and customer updates for made-to-order sellers.
Static app + one Cloudflare Worker + Supabase.

| Path | What it is |
|---|---|
| `index.html`, `js/`, `css/` | The seller app (installable PWA) |
| `customer/` | The page customers see after scanning a QR code |
| `worker.js`, `wrangler.jsonc`, `_headers` | Edge worker and security headers |
| `supabase/migrations/` | Database. Run `20261107_business_ready.sql` once |
| `privacy.html`, `terms.html`, `delete-account.html` | Legal pages for Google Play |
| `docs/` | `LAUNCH_CHECKLIST.md` (start here), `DESIGN.md`, `PLAY_STORE_LISTING.md`, `CHANGELOG.md` |
| `tests/`, `scripts/`, `store-assets/` | Not published. Tests, helper scripts, Play images |

## Commands
```
node --test tests/*.test.mjs            worker tests (no install needed)
npm i -D playwright && npx playwright install chromium
npm test                                all tests, including the browser ones
node scripts/bump-version.mjs           run before every deploy
node scripts/vendor-libs.mjs            host the libraries yourself (needs internet)
node store-assets/generate.mjs          regenerate the Play screenshots
node scripts/generate-icons.mjs         regenerate the app icons (edit the colors at the top)
```
Settings that are yours to change live in `js/config.js`.
