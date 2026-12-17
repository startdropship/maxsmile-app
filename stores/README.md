# One app, many stores

Everything that belongs to one shop lives in `stores/<id>/store.json`.
The app code reads only that file, so a new Shopify store needs no new code.

## Add a store (for example DillyCart)

1. Copy `stores/maxsmile/` to `stores/dillycart/` and edit `store.json`:
   - `domain`: the store's own web address (dillycart.in). Products, prices and photos load
     from that store's public collections, so no API key is needed.
   - `app`: the app name, bundle id (`in.dillycart.app`), link scheme and Expo account.
   - `brand`: main colour and logo files (put the logos in the design `img/` folder).
   - `checkout`: which hosted checkout the store uses and its seller domain.
   - `customerAccount`: `shopId` (Shopify shop id, digits) and `clientId` (Headless channel >
     Customer Account API, public client). With both set, shoppers sign in inside the app and see
     their orders natively; with `clientId` empty the app opens the store's account pages instead.
   - `offers`: first app order discount, free delivery threshold, delivery fee, bundle line.
   - `collections`: the collection handle for each category, bestsellers and deals, each
     price store (`under` and the collection it reads), and each home tab's tiles and rows.
     A tile or row handle that starts with `#` opens a price store, for example `#199`.
2. Run `node tools/use-store.mjs dillycart` (switches `stores/active.ts` and `app.json`).
3. Run `STORE=dillycart python3 tools/build_wv.py design/index.html` to rebuild the screens.
4. Run `npx tsc --noEmit && npx jest`, then publish to Expo Go to check it on a phone.
5. App store listing (store owner's own Apple and Google accounts) only after a final check.

## Still tied to MaxSmile (next steps)

- The offline fallback catalog, banner wording and festival artwork in the design file.
- The logo shown in the native header (`src/components/Header.tsx`).
These will move into `store.json` next, so a new store only swaps files.
