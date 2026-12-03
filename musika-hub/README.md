# Musika Hub

Marketplace for Zimbabwe (Local Shops & Local Wholesalers): retail and wholesale pricing, shop pages, chat, status videos, map and shop packages.
**Stack:** React 18 + Vite, Supabase (Postgres, Auth, Storage, Realtime), Leaflet/OpenStreetMap maps.

## Run it

1. Create a free project at https://supabase.com.
2. **SQL Editor** → paste all of `supabase/schema.sql` → Run.
3. **Authentication → Providers**: email is on by default. For Google, enable it and add your Google OAuth client ID/secret.
   Set **Site URL** to your app URL (and `http://localhost:5173` for dev).
4. `cp .env.example .env` and fill in your project URL + anon key (Settings → API).
5. ```bash
   npm install
   npm run dev
   ```
6. Sign up in the app, then make yourself admin (SQL Editor):
   ```sql
   update profiles set is_admin = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
7. Turn on **Database → Extensions → pg_cron** and uncomment the `cron.schedule` line at the bottom of `schema.sql`
   (it downgrades lapsed shop packages).

Deploy: `npm run build`, host `dist/` on Netlify/Vercel/Cloudflare Pages (add a SPA fallback to `index.html`).

## What is built

| Area | Status |
|---|---|
| Email + Google sign-in, profiles (buyer and shop owner in one account) | Built |
| Home, categories, search, product page (retail/wholesale toggle, tiers, MOQ), shop page with tabs, reviews, follow | Built |
| Pricing and MOQ enforced **on the server** (`place_order`), not just in the UI | Built, tested |
| Cart (no sign-in needed), checkout grouped by shop, pickup, cash/EcoCash/swipe at pickup | Built |
| Orders as buyer and as shop, status updates, alerts | Built, tested |
| Shop packages: limits enforced by database triggers, 14-day Silver trial, auto-downgrade hides (never deletes) extra products, search ranking, promoted slots, boost | Built, tested |
| Admin: users/subscribers/revenue, prices & limits, exchange rate, payment confirmation, remove listings | Built |
| ZWG/USD display, saved items + price-drop banner, bulk quote request, recently-viewed, installable PWA shell | Built |
| Messages (realtime), alerts (realtime) | Built |

## Removed

The Request a Ride (inDrive-style) and Transport (driver delivery) features were removed on request, including drivers, bookings, rides, driver verification and delivery tracking. Orders are now pickup only; sellers can arrange delivery with the buyer in chat.

## Not finished — be honest with yourself before launch

- **Payments are manual.** Package/boost requests create a *pending payment*; an admin marks it paid after the money arrives, which then activates the plan automatically. Real EcoCash/OneMoney/InnBucks/card needs a payment-provider account (e.g. Paynow Zimbabwe) and a Supabase Edge Function that calls it and marks the payment `paid` from the provider's webhook. Also no in-app EcoCash for *orders* — buyers pay at pickup.
- **SMS/WhatsApp alerts** are not sent. The preference is saved (`profiles.sms_opt_in`). Add an Edge Function triggered from `alerts` inserts that calls an SMS provider.
- **Push notifications** are not set up; alerts appear in the app in real time while it is open.
- **Shona and Ndebele** are only starter strings in `src/lib/i18n.js`. Have native speakers translate.
- **Referral rewards** are not built.
- **Offline mode** is light: a service worker caches pages you visited, images are compressed at upload, and recently viewed products are remembered. It does not queue orders offline.
- **Free-tier coverage** is matched by city, not suburb.
- **Address search** uses the free OpenStreetMap geocoder (fair use, low volume only). Shops can also pin their exact location with GPS. Switch to a paid geocoder as you grow.
- **Map tiles** use the public OpenStreetMap tile server, which is not meant for heavy traffic. Use a tile provider before launch.
- **Distances** are straight-line, not road distance.
- **Payments and personal data**: have a Zimbabwean lawyer review terms and privacy before going live.

## Tested vs untested

Tested: the whole `schema.sql` was run against a local Postgres 16 with Supabase stand-ins, and the business rules were exercised as separate users under RLS
(trial, plan tampering blocked, MOQ and tier pricing, order status permissions, auto-hide on downgrade, payment activation).
All React files were parse-checked and every import resolves.

**Not tested:** the React app has never been opened in a browser (`npm install` was not possible where this was written), Google sign-in, Realtime, Storage uploads, and the Supabase-specific bits (real `auth`, `storage`, `pg_cron`). Expect some small UI bugs on first run; `npm run dev` and click through each page.

## Project layout

```
supabase/schema.sql   tables, RLS, triggers, RPCs, storage, realtime
src/lib/              supabase client, helpers, i18n
src/context/          auth + app (city, currency, cart, language)
src/components/       layout, cards, map, status viewer
src/pages/            one file per screen group
public/               PWA manifest + service worker
```
