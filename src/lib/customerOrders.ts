/**
 * The signed-in shopper's own orders, read from Shopify's Customer Account API with the token
 * from customerAuth.ts. Every value is checked and cut to length before the screen shows it.
 */
import { authConfig, currentSession, endpoints, saveSession, type AuthConfig } from './customerAuth';

export const ORDERS_QUERY = `query MyOrders {
  customer {
    displayName
    emailAddress { emailAddress }
    orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
      nodes {
        id name processedAt cancelledAt financialStatus fulfillmentStatus
        totalPrice { amount currencyCode }
        lineItems(first: 6) { nodes { name quantity variantTitle image { url } } }
        fulfillments(first: 5) { nodes { status latestShipmentStatus estimatedDeliveryAt trackingInformation { company number url } } }
      }
    }
  }
}`;

export type Track = { company: string; number: string; url: string };
export type OrderItem = { name: string; qty: number; variant: string; image: string };
export type Order = {
  id: string;
  name: string;
  date: string;
  status: { label: string; tone: 'ok' | 'wait' | 'bad' };
  total: string;
  items: OrderItem[];
  tracks: Track[];
  eta: string;
};
export type OrdersData = { name: string; email: string; orders: Order[] };

const str = (v: unknown, n = 120) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '');
const okUrl = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]{3,400}$/i.test(v) ? v : '');
const okImg = (v: unknown) => {
  const u = okUrl(v);
  return /^https:\/\/cdn\.shopify\.com\//i.test(u) ? u : '';
};

function money(m: unknown): string {
  const o = m as { amount?: unknown; currencyCode?: unknown };
  const n = Number(o?.amount);
  if (!isFinite(n)) return '';
  const cur = str(o?.currencyCode, 3);
  const v = Math.round(n * 100) / 100;
  const txt = v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return cur === 'INR' || !cur ? `₹${txt}` : `${cur} ${txt}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "16 Dec 2026", in India time (orders are placed in India). */
export function shortDate(iso: unknown): string {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN;
  if (!isFinite(t)) return '';
  const d = new Date(t + 330 * 60_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const SHIP: Record<string, string> = {
  DELIVERED: 'Delivered',
  OUT_FOR_DELIVERY: 'Out for delivery',
  IN_TRANSIT: 'On the way',
  ATTEMPTED_DELIVERY: 'Delivery attempted',
  READY_FOR_PICKUP: 'Ready for pickup',
  PICKED_UP: 'Picked up',
  CARRIER_PICKED_UP: 'Shipped',
  CONFIRMED: 'Shipped',
  LABEL_PRINTED: 'Packed',
  LABEL_PURCHASED: 'Packed',
  FAILURE: 'Delivery problem',
  DELAYED: 'Delayed',
};

export function orderStatus(o: { cancelledAt?: unknown; fulfillmentStatus?: unknown; financialStatus?: unknown; fulfillments?: { nodes?: { latestShipmentStatus?: unknown }[] } }): Order['status'] {
  if (o.cancelledAt) return { label: 'Cancelled', tone: 'bad' };
  if (o.financialStatus === 'REFUNDED') return { label: 'Refunded', tone: 'bad' };
  const ship = (o.fulfillments?.nodes || []).map((f) => str(f?.latestShipmentStatus, 30)).find((s) => SHIP[s]);
  if (ship) return { label: SHIP[ship], tone: ship === 'DELIVERED' ? 'ok' : ship === 'FAILURE' ? 'bad' : 'wait' };
  const fs = str(o.fulfillmentStatus, 30);
  if (fs === 'FULFILLED') return { label: 'Shipped', tone: 'wait' };
  if (fs === 'PARTIALLY_FULFILLED') return { label: 'Partly shipped', tone: 'wait' };
  return { label: 'Order placed', tone: 'wait' };
}

export function parseOrders(json: unknown): OrdersData | null {
  const c = (json as { data?: { customer?: Record<string, unknown> } })?.data?.customer as
    | { displayName?: unknown; emailAddress?: { emailAddress?: unknown }; orders?: { nodes?: unknown[] } }
    | undefined;
  if (!c) return null;
  const nodes = Array.isArray(c.orders?.nodes) ? c.orders!.nodes!.slice(0, 50) : [];
  const orders: Order[] = [];
  for (const n of nodes) {
    const o = n as Record<string, any>;
    const id = str(o?.id, 80);
    if (!id) continue;
    const fulfils: any[] = Array.isArray(o.fulfillments?.nodes) ? o.fulfillments.nodes : [];
    const tracks: Track[] = [];
    let eta = '';
    for (const f of fulfils) {
      if (!eta && f?.estimatedDeliveryAt) eta = shortDate(f.estimatedDeliveryAt);
      for (const t of Array.isArray(f?.trackingInformation) ? f.trackingInformation : []) {
        const tr = { company: str(t?.company, 40), number: str(t?.number, 40), url: okUrl(t?.url) };
        if ((tr.number || tr.url) && tracks.length < 4) tracks.push(tr);
      }
    }
    const items: OrderItem[] = (Array.isArray(o.lineItems?.nodes) ? o.lineItems.nodes : []).slice(0, 6).map((li: any) => ({
      name: str(li?.name, 90),
      qty: Math.max(1, Math.min(999, Number(li?.quantity) | 0)),
      variant: str(li?.variantTitle, 40) === 'Default Title' ? '' : str(li?.variantTitle, 40),
      image: okImg(li?.image?.url),
    }));
    orders.push({ id, name: str(o.name, 20), date: shortDate(o.processedAt), status: orderStatus(o), total: money(o.totalPrice), items, tracks, eta });
  }
  return { name: str(c.displayName, 60), email: str(c.emailAddress?.emailAddress, 120), orders };
}

export type OrdersResult = { ok: true; data: OrdersData } | { ok: false; reason: 'signedOut' | 'failed' };

/** Loads the orders, or says the shopper must sign in (again). */
export async function fetchOrders(cfg: AuthConfig | null = authConfig(), f: typeof fetch = fetch): Promise<OrdersResult> {
  if (!cfg) return { ok: false, reason: 'signedOut' };
  const s = await currentSession(cfg, f);
  if (!s) return { ok: false, reason: 'signedOut' };
  try {
    const ep = await endpoints(cfg, f);
    const r = await f(ep.graphql, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: s.accessToken },
      body: JSON.stringify({ query: ORDERS_QUERY }),
    });
    if (r.status === 401 || r.status === 403) {
      await saveSession(null);
      return { ok: false, reason: 'signedOut' };
    }
    if (!r.ok) return { ok: false, reason: 'failed' };
    const data = parseOrders(await r.json());
    return data ? { ok: true, data } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
