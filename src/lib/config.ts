/**
 * Public configuration only. The Storefront API token is a public, read-mostly token
 * made for apps; it cannot change products, prices or orders. No Admin API key or
 * webhook secret is ever bundled in the app (those live on the App Manager server).
 */
import store from '../../stores/active';

// The Storefront token is Shopify's public access token, made to ship inside apps and web pages:
// it reads products and collections only. A build setting can override the store file's copy.
const sf = (store as { storefront?: { publicToken?: string; apiVersion?: string } }).storefront ?? {};
export const SHOP_DOMAIN = process.env.EXPO_PUBLIC_SHOPIFY_DOMAIN || store.domain || '';
export const STOREFRONT_TOKEN = process.env.EXPO_PUBLIC_STOREFRONT_TOKEN || sf.publicToken || '';
export const STOREFRONT_API_VERSION = sf.apiVersion || '2026-10';

export const SITE_URL = `https://${store.domain}`;

/** Without a Storefront token the app runs on the bundled catalog (real store products and photos). */
export const PREVIEW_MODE = !SHOP_DOMAIN || !STOREFRONT_TOKEN;
