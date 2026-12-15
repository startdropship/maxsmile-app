# MaxSmile app

React Native (Expo SDK 58, expo-router) app for maxsmile.in. It matches the clickable designs:
same section names, data fields and theme tokens.

## Run
- `npm install`
- `npx expo start` then open in Expo Go on a phone (scan the QR code), or press `w` for the web preview.
- `npm test` runs the unit and security tests. `npx tsc --noEmit` type-checks.

## Data
- Without `EXPO_PUBLIC_STOREFRONT_TOKEN` the app runs in preview mode on `src/data/catalog.json`
  (real MaxSmile products, prices, photos and reviews, read on 13 Dec 2026).
- With the token it reads live products through the Shopify Storefront API (`src/lib/shopify.ts`).
- Theme override, home banners, home section order, the first-order strip and festival dates come from Shopify metaobjects (`app_settings`, `app_banner`, `app_home_section`, `app_festival`), read with the public Storefront token; see `tools/shopify/README.md` and `docs/dashboard-guide.md`. Without a token the app uses its built-in defaults.

## Checkout
`src/app/checkout.tsx` opens the store's own checkout on maxsmile.in in a WebView and hands it the cart.
No change to the website theme is needed. See `../checkout-integration.md`.

## Security
- Only the public Storefront token ships in the app. No Admin API keys.
- Customer tokens are stored with expo-secure-store.
- Points, discount codes and webhooks are handled on the server (see `../loyalty-points.md`).
