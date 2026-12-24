# MaxSmile app

Expo (SDK 58, React Native 0.88, expo-router) shopping app for maxsmile.in, plus a small sign-in server.
Technical notes only; this repository is public, so it holds no keys, customer data or business notes.

## Run and test
```bash
npm ci
npx tsc --noEmit
npx jest
node --test server/test/*.mjs
npx expo start            # open in Expo Go
```

## How it is put together
- Shop screens (home, categories, product page, cart) are a web page in a WebView:
  `design/index.html` is patched and bundled into `src/web/appHtml.ts` by
  `python3 tools/build_wv.py design/index.html` (needs Python 3 with Pillow). Re-run it after changing
  `design/`, `tools/build_wv.py` or `stores/<id>/store.json`, and commit `src/web/appHtml.ts`.
- Native screens (sign-in, account, orders, invoice, support, checkout) are in `src/components/`.
- Store-specific settings live in `stores/<id>/store.json` (see `stores/README.md`).
- Checkout opens the store's own hosted checkout (Shiprocket Checkout) inside the app:
  `src/components/CheckoutSheet.tsx`, script in `src/lib/checkout.ts`.
- Optional settings from Shopify metaobjects: `src/lib/appSettings.ts`,
  definitions in `tools/shopify/app-settings-definitions.graphql` (not created in the store yet).
- `server/`: sign-in, orders, points, support tickets and email, deployed to Vercel. Secrets are
  environment variables in Vercel only; `/api/health` lists which are set.

## Publish and check
- Push to `main`: the "Expo Go preview" workflow type-checks, tests and runs `eas update --branch preview`.
- Android emulator check: `android-check.yml` with input `focus` (see `tools/emu/check.sh`).

## Security
- Only the public Storefront token ships in the app. Admin keys stay on the server.
- Customer sessions are stored with expo-secure-store.
