// Shopify's sign-in sheet returns to shop.<shop id>.app://callback?code=... . The sign-in code in
// src/lib/customerAuth.ts reads that address itself; the router only has to stay on the app's
// one screen instead of showing "page not found". Every other link passes through unchanged.
export function isAuthCallback(path: unknown): boolean {
  if (typeof path !== 'string') return false;
  return /^shop\.\d{5,20}\.app:\/\//i.test(path) || /^\/?callback(?:[?#]|$)/i.test(path);
}

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return isAuthCallback(path) ? '/' : path;
  } catch {
    return '/';
  }
}
