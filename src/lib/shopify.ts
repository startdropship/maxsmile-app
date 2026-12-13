import { SHOP_DOMAIN, STOREFRONT_API_VERSION, STOREFRONT_TOKEN } from './config';

/** Minimal Storefront API client. HTTPS only; the token is the public Storefront token. */
export async function storefront<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  if (!/^[a-z0-9-]+\.myshopify\.com$|^[a-z0-9.-]+\.[a-z]{2,}$/i.test(SHOP_DOMAIN)) throw new Error('Bad shop domain');
  const res = await fetch(`https://${SHOP_DOMAIN}/api/${STOREFRONT_API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': STOREFRONT_TOKEN },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Storefront ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join('; '));
  return json.data as T;
}

export const PRODUCT_FIELDS = `
  id handle title productType tags descriptionHtml
  priceRange { minVariantPrice { amount } }
  compareAtPriceRange { minVariantCompareAtPrice { amount } }
  images(first: 10) { nodes { url(transform: { maxWidth: 900 }) altText } }
  variants(first: 1) { nodes { id availableForSale } }
`;

export const QUERIES = {
  collection: `query($handle: String!, $n: Int!) { collection(handle: $handle) { title products(first: $n) { nodes { ${PRODUCT_FIELDS} } } } }`,
  product: `query($handle: String!) { product(handle: $handle) { ${PRODUCT_FIELDS} } }`,
  search: `query($q: String!) { search(query: $q, first: 30, types: PRODUCT) { nodes { ... on Product { ${PRODUCT_FIELDS} } } } }`,
};
