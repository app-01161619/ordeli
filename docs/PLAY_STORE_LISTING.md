# Google Play listing (ready to paste)

## Basics
| Field | Value |
|---|---|
| App name (max 30) | Ordelook: Order Tracker |
| Category | Business |
| Contact email | the `supportEmail` from `js/config.js` |
| Privacy policy | `https://yourdomain/privacy.html` |
| Account deletion link | `https://yourdomain/delete-account.html` |
| Ads | No |
| Target audience | 18 and over (a business tool, not for children) |

## Short description (max 80)
Track orders, production and payments with QR codes. Keep customers updated.

## Full description (max 4000)
Ordelook helps made-to-order sellers know exactly where every order stands.

Print a QR card for each order. Scan it at every step of production, and your customer can follow the progress on their own phone. No more "update po?" messages.

WHAT YOU CAN DO
• Start an order fast by scanning a product's QR card
• Track production stage by stage, with optional proof photos
• Record cash, bank and e-wallet (GCash, Maya) payments, with the remaining balance always in view
• Let customers upload their proof of payment for you to confirm
• Manage pickup events such as bazaars
• Send status updates by SMS from your own phone
• Keep working without internet: orders, stages and payments are saved on your phone and sync when you are back online
• Invite your production team with their own logins
• Light and dark themes

FOR YOUR CUSTOMERS
They scan the QR card or open the link to see progress, pay, choose pickup or courier, reschedule, and leave a review. No app or account needed.

PRIVACY
No ads and no trackers. Delete your account any time from Settings.

## Images
| Asset | File |
|---|---|
| Icon 512 x 512 | `store-assets/play-store-icon-512.png` |
| Feature graphic 1024 x 500 | `store-assets/feature-graphic-1024x500.png` |
| Phone screenshots (upload in this order) | `store-assets/screenshots/1-dashboard.png` ... `7-color-themes.png` |

The screenshots use sample data for a pretend shop ("Kulay Crafts"). Replace the name by editing `store-assets/generate.mjs` and running it again.

## Suggested form answers
These match what the app does today. Google changes its forms, so read each question before you answer.

**Data safety**
- Collected and linked to the user: email address, name (team members), phone numbers (customers, entered by the seller), photos (payment and production proofs), user IDs.
- Purposes: app functionality and account management. Not used for advertising or analytics.
- Shared with third parties: no. Hosting providers (Supabase, Cloudflare) process data on your behalf.
- Encrypted in transit: yes.
- Users can request deletion: yes (in the app and on the web page above).

**Content rating (IARC):** answer from the app. It has no violence, sexual content, gambling or location sharing with other users. Customers can leave reviews, which only the seller sees.

**App access:** provide a demo login (see `docs/LAUNCH_CHECKLIST.md`, step 13).
