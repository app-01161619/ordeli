# Ordelook launch checklist

Work through this top to bottom. Part 1 makes the website ready for real shops. Part 2 puts it on Google Play.
Everything marked **(you)** needs your accounts or a decision. The code changes are already done.

> **Why the order matters:** QR cards keep the web address they were printed with. Finish steps 3 and 4
> **before** you print cards for real customers.

---

## Part 1: get the website ready

### 1. Run the database upgrade (about 2 minutes) **(you)**
1. Supabase Dashboard, open your project, **SQL Editor**, **New query**.
2. Paste the whole file `supabase/migrations/20261107_business_ready.sql` and press **Run**.
3. It is safe to run twice. It adds: optional shop location, safe offline payments, and the account-deletion function.

The app keeps working if you skip this (it falls back to the old behaviour), but offline payments and
in-app account deletion will not work until it has been run.

> This file was written against the table and function names in your repository, but I could not run it
> on your live database. If Supabase shows an error, copy the message to me and I will fix it. Nothing is
> changed when a statement fails.

### 2. Fill in `js/config.js` **(you)**
```js
publicOrigin: "https://ordelook.app",     // your final web address, no trailing slash
supportEmail: "support@ordelook.com",     // shown on the legal pages and in Settings
businessName: "Ordelook"                  // shown on the legal pages
```
Only fill in `publicOrigin` once `ordelook.app` really opens your app (step 3). A printed QR card keeps the address it was printed with.
`supportEmail` is required by Google Play (the privacy policy and deletion page must show a way to reach you).

### 3. Buy the domains and connect them **(you)**
You plan to buy **ordelook.app** and **ordelook.com**. A good way to use both:
- **ordelook.app is the app and the QR cards.** It is short, so printed links stay tidy (`ordelook.app/t/...`). `.app` addresses only work over HTTPS, which Cloudflare provides.
- **ordelook.com is email and the front door.** Use `support@ordelook.com` as your contact address and send `ordelook.com` visitors to `ordelook.app` (or put a simple landing page there).

Steps:
1. Register both names at any registrar, then add them to Cloudflare (it shows the two nameservers to set at your registrar).
2. Cloudflare Dashboard, **Workers & Pages**, your worker, **Settings**, **Domains & Routes**, **Add**, **Custom domain**: add `ordelook.app`.
3. In Cloudflare, redirect `ordelook.com` to `https://ordelook.app` (**Rules**, **Redirect Rules**). If you like, forward `support@ordelook.com` to your own inbox (**Email**, **Email Routing**).
4. Supabase Dashboard, **Authentication**, **URL Configuration**: add `https://ordelook.app` to **Site URL** and **Redirect URLs** so sign-in keeps working.
5. **Keep the old `workers.dev` address enabled.** Anything printed earlier still points to it.

### 3a. Places outside the code that may still say the old name **(you)**
1. **Google sign-in.** Google Cloud Console, **APIs & Services**, **OAuth consent screen**: set the app name to **Ordelook** and add `ordelook.app` as an authorized domain. People see this name on "Continue with Google".
2. **Supabase emails.** If you customized the sign-up or password-reset emails (**Authentication**, **Email Templates**), change the name there.
3. **Database text.** Customer SMS drafts and notification titles are built by database functions that are not in this repository. Find any that still say the old name by running this in the SQL Editor:
   ```sql
   select f.proname as function_name
   from (select p.oid, p.proname
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.prokind = 'f' offset 0) f
   where pg_get_functiondef(f.oid) ilike '%ordeli%'
   order by 1;
   ```
   If it returns rows, send me their names (or the export from step 6) and I will write the replacements.
4. **The Cloudflare worker name.** `wrangler.jsonc` still names the worker `ordeli`. That is fine and invisible to users. Renaming it would create a *new* worker, and you would have to copy every variable and secret across, so only do it if you want the `workers.dev` address to match.
5. **Anything already printed or shared** with the old name.

### 4. Set the worker variables **(you)**
Cloudflare, your worker, **Settings**, **Variables and Secrets**. Existing variables (Supabase keys, push keys) stay as they are. Add:

| Name | Value | Needed for |
|---|---|---|
| `ENABLE_ACCOUNT_DELETION` | `true` (only after step 7) | In-app "Delete my account" |
| `ANDROID_PACKAGE_NAME` | the package id you choose in Part 2 | Opening the app without a browser bar |
| `ANDROID_SHA256_FINGERPRINTS` | one or more fingerprints, comma separated | Same |
| `VAPID_SUBJECT` | `mailto:support@ordelook.com` (this is the default) | The contact address push services get with notifications |

### 5. Deploy and check **(you)**
Run `node scripts/bump-version.mjs` first (it changes the cache version so installed apps update), then deploy the way you normally do. Open each of these:

- `/` loads, you can sign in, and no "new version" banner appears on the first visit
- `/privacy.html`, `/terms.html`, `/delete-account.html` show your business name and email
- `/.well-known/assetlinks.json` returns JSON (it returns "Not configured" until Part 2 is done, which is correct)

### 6. Back up the whole backend into the repository **(you)**
Only 3 of the 35 database functions your app calls are stored in this repository, so today you could not rebuild the backend or review its security. Capture the real thing:

- **With Docker installed:** `npx supabase login`, `npx supabase link --project-ref kbgdxhshxkhuelbxlggc`, `npx supabase db pull`
- **Without Docker:** in the Supabase SQL Editor run the query below, then save the result as `supabase/migrations/functions_snapshot.sql`
  ```sql
  select pg_get_functiondef(p.oid) || ';' as definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' order by p.proname;
  ```
Also open Supabase **Advisors** (Security) and fix anything it flags. Every function marked `SECURITY DEFINER` runs with full rights, so those deserve a second pair of eyes before you have many sellers.

### 7. Test account deletion once, then switch it on **(you)**
1. Set `ENABLE_ACCOUNT_DELETION` to `true` and redeploy.
2. Create a throwaway seller account, add a product and an order, then **Settings, Privacy & account, Delete my account**.
3. Confirm you land on the sign-in screen and that the account's rows are gone in Supabase (`sellers`, `orders`, `customers`, files in Storage).
4. If anything fails, the app tells the user and nothing is half-deleted on the database side. Send me the message you see.

### 8. Host the libraries yourself (recommended) **(you)**
The app currently fetches five open-source libraries from public CDNs. Hosting them yourself makes the scanner and map work offline from the first use and removes a third-party risk.

1. On a computer with internet: `node scripts/vendor-libs.mjs` (creates a `vendor` folder).
2. Deploy, then test: sign in, scan a QR, print a QR card, open the map picker, open a customer tracking link.
3. Only after everything works, tighten the security policy. Edit **both** `_headers` and `worker.js` (the policy exists in both places) and remove:
   - `https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com` from `script-src`
   - the same three hosts from `connect-src`
   - `https://unpkg.com` from `style-src`
4. Run `node scripts/bump-version.mjs` and deploy again.

---

## Part 2: Google Play

### 9. Create the developer account **(you)**
- One-time registration fee, identity verification, and a contact email.
- **Personal vs organization matters.** Google currently requires personal accounts created after 13 November 2023 to run a **closed test with at least 12 testers for 14 days** before you may publish. Organization accounts are exempt but need a D-U-N-S number, which can take a few weeks. Check the live rules: https://support.google.com/googleplay/android-developer/answer/14151465
- Start recruiting your 12 testers now (your own sellers are ideal). They must opt in with the Google account email you add.

### 10. Build the Android package **(you)**
Easiest route: **PWABuilder** (https://www.pwabuilder.com).
1. Enter your live web address, then **Package for stores, Android**.
2. Choose a **package id** you will keep forever, for example `app.ordelook.android` (it cannot be changed after publishing).
3. Turn on **notification delegation** so order notifications keep working.
4. Let it create a signing key and **store the key file and both passwords somewhere safe** (a password manager plus an offline copy).
5. Download the package. You get a signed `.aab` file for Google Play.

Google requires recent Android targets for new uploads (one 2026 guide says API level 36 from 31 August 2026). A current PWABuilder or Bubblewrap build handles this; if Play Console complains, rebuild with the latest version.

### 11. Connect the app to your website **(you)**
This removes the browser address bar so the app looks native.
1. Get the SHA-256 fingerprint of the **app signing key**: Play Console, your app, **App signing** (it may be under **App integrity**). If you use Play App Signing (the default), this is Google's key, not your upload key.
2. Set the worker variables from step 4: `ANDROID_PACKAGE_NAME` and `ANDROID_SHA256_FINGERPRINTS`. If you want local test builds to work too, list both fingerprints separated by a comma.
3. Open `https://yourdomain/.well-known/assetlinks.json` and check it lists your package and fingerprint.
4. Verify with Google's tester: https://developers.google.com/digital-asset-links/tools/generator

### 12. Prepare the store listing **(you)**
Everything is ready in `docs/PLAY_STORE_LISTING.md` (text) and `store-assets/` (images):
- 7 phone screenshots (1080 x 1920), a feature graphic (1024 x 500) and the store icon (`store-assets/play-store-icon-512.png`).
- Regenerate the screenshots any time with `node store-assets/generate.mjs`, and the icons with `node scripts/generate-icons.mjs`.

### 13. Answer the Play Console forms **(you)**
- **Privacy policy:** `https://yourdomain/privacy.html`
- **Account deletion:** in-app path is Settings, Privacy & account. Web link: `https://yourdomain/delete-account.html`
- **App access:** Ordelook needs a sign-in, so give the reviewers a demo login. Create a seller account called something like `play-review@yourdomain` with a few sample products and orders, and paste the credentials here.
- **Data safety, content rating, target audience (18+), ads (none):** see `docs/PLAY_STORE_LISTING.md` for suggested answers. Answer from the real app, and re-check against Google's current wording.

### 14. Release **(you)**
1. Upload the `.aab` to a **Closed testing** track, add your testers, and keep it running for the required period.
2. Fix what testers find, apply for production access, then promote the release.

---

## Before every future release
1. `node --test tests/*.test.mjs tests/e2e/*.e2e.mjs` (needs `npm i -D playwright` once)
2. `node scripts/bump-version.mjs`
3. Deploy. If you changed `sw.js` or any file in the app shell, installed apps update the next time they are opened online.

## Things I could not do for you
- Run the SQL on your live database, or test against your real Supabase project.
- Test on real phones (camera scanning, low-end Android). Please do a pass on a cheap Android phone before you invite sellers.
- Choose your domain, create your Play account, or sign the app.
- Have a lawyer read `privacy.html` and `terms.html`. They describe what the app really does, but they are drafts.
