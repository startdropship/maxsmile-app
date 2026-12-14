/**
 * Public configuration only. The Storefront API token is a public, read-mostly token
 * made for apps; it cannot change products, prices or orders. No Admin API key or
 * webhook secret is ever bundled in the app (those live on the App Manager server).
 */
export const SHOP_DOMAIN = process.env.EXPO_PUBLIC_SHOPIFY_DOMAIN ?? '';
export const STOREFRONT_TOKEN = process.env.EXPO_PUBLIC_STOREFRONT_TOKEN ?? '';
export const STOREFRONT_API_VERSION = '2026-10';
import store from '../../stores/active';

export const SITE_URL = `https://${store.domain}`;

/** Without a Storefront token the app runs on the bundled catalog (real store products and photos). */
export const PREVIEW_MODE = !SHOP_DOMAIN || !STOREFRONT_TOKEN;
