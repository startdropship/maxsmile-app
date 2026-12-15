# App settings in Shopify admin: one-time setup

Nothing here has been run. Each step below creates something in the live Shopify store, so do
it only once the owner has approved it. Everything is free: Shopify metaobjects and the Headless
sales channel cost nothing, and nothing is hosted anywhere else.

## What gets created

`app-settings-definitions.graphql` holds four mutations (Admin GraphQL API, 2026-01 or later):

| Mutation | Metaobject type | Entries | Status switch |
|---|---|---|---|
| `CreateAppSettings` | `app_settings` | one | no |
| `CreateAppBanner` | `app_banner` | one per banner | yes (Active or Draft) |
| `CreateAppHomeSection` | `app_home_section` | one per section you change | no |
| `CreateAppFestival` | `app_festival` | one per festival per year | yes |

All four have Storefront access `PUBLIC_READ`, so the app can read them with the public token.
They hold nothing private: only what shoppers see anyway. Field names and allowed choices must
stay as written; `src/lib/appSettings.ts` reads them, and `__tests__/appSettings.test.ts` checks
that the choices in this file match the app.

## Step 1. Create the four definitions (once)

Use any one of these. Each mutation can be run on its own.

- **Through Claude, with the Shopify connector.** Say "Run the four mutations in
  tools/shopify/app-settings-definitions.graphql". The connector checks each mutation against
  the schema before it runs it. Check that every result has an empty `userErrors` list.
- **By hand in Shopify admin**, with no tools: Settings > Custom data > Metaobject definitions >
  Add definition. Copy the type, name, every field key, field type, description and choice list
  exactly from the file. Under Access, turn on **Storefronts**. For `app_banner` and
  `app_festival`, turn on **Active/draft status**.

If a mutation answers "has already been taken", that definition exists already: compare its
fields with the file instead of creating it again.

## Step 2. Create the settings entry (once)

Shopify admin > Content > Metaobjects > App settings > Add entry. Name it "Main settings", leave
the other fields empty (that means: follow the calendar, show the strip, keep the built-in
banners) and save. Keep only one entry of this type.

## Step 3. Give the app a public Storefront token (free, once)

The app only reads settings when it has a public Storefront API token. Until then it runs on the
built-in defaults, exactly as today.

1. Shopify admin > Settings > Apps and sales channels > Shopify App Store > search **Headless**
   (by Shopify, free) > Add sales channel.
2. In Headless: **Create storefront**.
3. Open the storefront > **Storefront API** > Permissions > Edit. Turn on reading of
   **metaobjects** and **products** (collections and product listings are on by default).
   Save.
4. Copy the **Public access token**. Never use the "Private access token", and never an Admin
   API token: the app must only ever hold the public one.
5. Put it in the app's build settings (Expo EAS environment variables, profile production and
   preview):
   `EXPO_PUBLIC_SHOPIFY_DOMAIN=maxsmile.myshopify.com` (the store's .myshopify.com address) and
   `EXPO_PUBLIC_STOREFRONT_TOKEN=<public access token>`. See `.env.example`.
6. Build and release the app as usual. The token is read at build time, so phones only start
   reading settings from the first app version built with it.

## How the app uses the entries

- At launch it shows the copy it kept from last time, then asks Shopify for a fresh one (four
  small read-only requests). It asks again when the app comes back to the screen, at most every
  10 minutes.
- Every value is checked: text is cut to length and escaped, dates must be real dates, pictures
  must be on cdn.shopify.com, links must be real handles, choices must be known. Anything that
  fails is skipped, never shown.
- If Shopify cannot be reached or has no entry, the app keeps its last good copy, or the
  built-in defaults when it has none. It never stops working because of a setting.

## Undo

To stop using all of it, set every banner to Draft, delete the home-section entries, and set
"Theme to show" to Auto. To remove it completely, delete the entries, then the four definitions
in Settings > Custom data. The app falls back to its defaults by itself.
