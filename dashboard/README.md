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
- Health also reads the daily stock update's last run (shop metafield `stock_sync.last_run`): red when it
  failed, stopped, held changes, or a planned run (1:30 PM, 7:30 PM IST) is more than 10 hours late (GitHub
  itself starts timed runs 7 to 8.5 hours late).
- Handover: the file is read on the screen, with a message to copy for a new engineer. Entries are added on
  top of its change log; an upload that drops older entries is shown with a warning. Every older copy is
  kept in `DATA_DIR/handover/older/`, with no limit.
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

`lib/orders.js` reads orders from Shopify and keeps totals only (amounts, codes, products, payment kind,
source and campaign; no customer details). `orders.json` holds the last 120 days order by order, then
only what changed is read. Older days are read once, page by page (our key may not use Shopify's bulk
operation), into day and hour totals in `history.json`, back to 18 April 2023. The host stops the
process after 5 minutes without a visit; reading goes on at the next one.

- **Sales** follow Shopify's own reports. An order is an app order when its `utm_source` is
  `maxsmile_app` or its code starts with APP50. Installs and app opens are not connected yet.
- **Paid online or cash on delivery** comes from the payment gateway. Part online and the rest in cash
  counts as cash on delivery. Received and due are Shopify's own amounts.
- **Where orders came from** (`lib/sources.js`): the link that brought the visit, which the checkout saves
  on the order. The link's own tag wins over an ad click on it; for the website's chat helper the click
  wins. Google campaigns arrive as numbers; the owner's names are in `campaign-names.json`.
- Charts are plain SVG and CSS in `public/graphs.js`; the calendar is `public/calendar.js`.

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
