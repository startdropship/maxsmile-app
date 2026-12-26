// All settings come from environment variables (set them in the host's panel, never in the code).
import crypto from 'node:crypto';

const v = (n) => (process.env[n] || '').trim();
export const cfg = {
  get port() { return Number(v('PORT')) || 3000; },
  get password() { return v('DASHBOARD_PASSWORD'); },
  // Signs the sign-in cookie. Left out, it is made from the password and the Shopify secret.
  get secret() { return v('DASHBOARD_SECRET') || crypto.createHash('sha256').update('msd1|' + v('DASHBOARD_PASSWORD') + '|' + v('SHOPIFY_CLIENT_SECRET')).digest('hex'); },
  get shop() { return v('SHOPIFY_SHOP') || 'dealindiabazaar.myshopify.com'; },
  get clientId() { return v('SHOPIFY_CLIENT_ID'); },
  get clientSecret() { return v('SHOPIFY_CLIENT_SECRET'); },
  // The app's own public Storefront token (it is inside the app, so it is not a secret).
  get storefrontToken() { return v('STOREFRONT_TOKEN') || '799ec92756d5425ccf080bb656cedf74'; },
  get apiVersion() { return v('SHOPIFY_API_VERSION') || '2026-10'; },
  get signinServer() { return v('SIGNIN_SERVER_URL') || 'https://maxsmile-app-server.vercel.app'; },
  get alertEmail() { return v('ALERT_EMAIL'); },
  get dataDir() { return v('DATA_DIR') || new URL('../data/', import.meta.url).pathname; },
  // Tests only: send Shopify calls to a stand-in server.
  get shopBase() { return v('SHOPIFY_BASE') || `https://${this.shop}`; },
};
