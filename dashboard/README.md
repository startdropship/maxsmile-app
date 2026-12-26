# MaxSmile app dashboard

Changes what the MaxSmile app shows: offers, coupon cards, home rows, category tiles, theme,
banners, home sections and festival dates. Everything is saved in Shopify (metaobjects
`app_control`, `app_settings`, `app_banner`, `app_home_section`, `app_festival`), so the app keeps
working with no dashboard and no AI connected. The dashboard is only the screen for changing them.

- One Node process (Node 20 or later), no dependencies: `node server.js`.
- Every Save writes to Shopify, then reads the value back through the Storefront API, the same read
  the app makes. The screen says **Live** only when that read shows the new value.
- Codes shown in the app must be active Shopify discounts; Save checks this. WELCOME10 and
  COMEBACK10 are always refused.
- Health: `/api/health` (public answer is only `ok` or `bad`; the full list needs sign-in). The
  server checks itself every 6 hours and emails ALERT_EMAIL when something is red, if SES is set.
- Handover: download and upload HANDOVER.md; older copies are kept in `data/handover/older/`.
- App errors: phones send counts only (`/api/app-error`, a short kind, no customer details), once
  the dashboard address is set in `stores/maxsmile/store.json` → `dashboard.url`.

## The live phone (Edit app)

The middle of the Edit app screen is the app's own shop page in a frame, so it shows what shoppers
see. `node phone-src/build.mjs` makes `phone/` from `../src/web/appHtml.ts`; it is not in git.
**Run it before every deploy, and after every change to the app page.** The phone reads products from
the store with the app's public token and can write nothing; changes reach shoppers only through Put
live (`public/editor.js`), which saves and reads back each part.

`node test/standin/build.mjs <folder>` makes a copy with a pretend store, to look at every screen
without a sign-in (`?do=` plays a scenario; see `test/standin/mock.js`).

## Overview numbers

`lib/orders.js` reads orders from Shopify and keeps totals only (amounts, codes, products; no customer
details) in `DATA_DIR/orders.json`: 57 days the first time, then only what changed. The sums follow
Shopify's reports. An order counts as an app order when its `utm_source` is `maxsmile_app` or its
code starts with APP50. Installs and app opens are not connected yet.

## Settings (environment variables on the host, never in the code)

| Name | Needed | What |
|---|---|---|
| DASHBOARD_PASSWORD | yes | The dashboard password, at least 10 characters. |
| SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET | yes | The MakeSmile sign-in app's keys (same as the sign-in server). The app needs the scopes write_metaobjects, read_products, read_discounts, read_orders, write_files. |
| SHOPIFY_SHOP | no | Default dealindiabazaar.myshopify.com |
| SIGNIN_SERVER_URL | no | Default https://maxsmile-app-server.vercel.app (for the health check). |
| ALERT_EMAIL, SES_ACCESS_KEY_ID, SES_SECRET_ACCESS_KEY, SES_REGION, MAIL_FROM | no | Alert email through Amazon SES. |
| DATA_DIR | no | Where the handover file and counts are kept. Default `./data`. |
| PORT | no | Set by the host. |

## Tests

`npm test` runs the dashboard against a stand-in Shopify on the same machine (nothing reaches the
real store). `__tests__/dashboardWrites.test.ts` in the app checks that what the dashboard saves is
read the same way by the app.
