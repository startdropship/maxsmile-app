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
export type OrderItem = { name: string; qty: number; variant: string; image: string; unit: string; total: string; handle: string };
export type OrderStep = { label: string; at: string; done: boolean };
/** One line of a GST tax invoice. Prices in the store include GST, so the taxable value is worked back from the paid amount. */
export type GstLine = { name: string; variant: string; qty: number; rate: number; taxable: number; tax: number; total: number };
export type GstInfo = {
  /** 'intra' = CGST + SGST (buyer in the seller's state), 'inter' = IGST, '' = no GST charged. */
  kind: 'intra' | 'inter' | '';
  lines: GstLine[];
  taxable: number;
  tax: number;
  total: number;
  /** The buyer's state from the order address, when the store lets us read it. */
  buyerState: string;
  billing: string[];
};
export type OrderDetail = {
  placedAt: string;
  payment: string;
  address: string[];
  mrp: string;
  discount: string;
  shipping: string;
  tax: string;
  steps: OrderStep[];
  cancelled: boolean;
  note: string;
  gst: GstInfo | null;
};
export type Order = {
  id: string;
  name: string;
  date: string;
  status: { label: string; tone: 'ok' | 'wait' | 'bad' };
  total: string;
  items: OrderItem[];
  tracks: Track[];
  eta: string;
  detail: OrderDetail;
};
export type OrdersData = { name: string; email: string; orders: Order[] };

const str = (v: unknown, n = 120) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '');
const okUrl = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s"'<>]{3,400}$/i.test(v) ? v : '');
const okImg = (v: unknown) => {
  const u = okUrl(v);
  return /^https:\/\/cdn\.shopify\.com\//i.test(u) ? u : '';
};

const amt = (m: unknown): number => {
  const n = Number((m as { amount?: unknown })?.amount);
  return isFinite(n) ? n : NaN;
};

function money(m: unknown): string {
  const o = m as { amount?: unknown; currencyCode?: unknown };
  const n = Number(o?.amount);
  if (o == null || o.amount == null || o.amount === '' || !isFinite(n)) return '';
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

/** "16 Dec 2026, 4:05 PM", in India time. */
export function dateTime(iso: unknown): string {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN;
  if (!isFinite(t)) return '';
  const d = new Date(t + 330 * 60_000);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${shortDate(iso)}, ${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** How the order was paid, in the shopper's words. */
export function paymentLabel(gateways: unknown, financial: unknown): string {
  const g = (Array.isArray(gateways) ? gateways : []).map((x) => str(x, 40)).filter(Boolean);
  if (!g.length) return '';
  if (g.some((x) => /cash on delivery|\bcod\b/i.test(x))) return financial === 'PAID' ? 'Cash on delivery, paid' : 'Cash on delivery';
  const name = g.find((x) => !/^(manual|gift_card|shopify_payments)$/i.test(x)) || '';
  return name && name.length <= 24 ? `Paid online (${name})` : 'Paid online';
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
    const items: OrderItem[] = (Array.isArray(o.lineItems?.nodes) ? o.lineItems.nodes : []).slice(0, 20).map((li: any) => {
      const qty = Math.max(1, Math.min(999, Number(li?.quantity) | 0));
      const unit = amt(li?.unitPrice);
      return {
        name: str(li?.name, 90),
        qty,
        variant: str(li?.variantTitle, 40) === 'Default Title' ? '' : str(li?.variantTitle, 40),
        image: okImg(li?.image?.url),
        unit: money(li?.unitPrice),
        total: isFinite(unit) ? money({ amount: unit * qty, currencyCode: li?.unitPrice?.currencyCode }) : '',
        handle: /^[a-z0-9][a-z0-9-]{0,120}$/.test(String(li?.handle || '')) ? String(li.handle) : '',
      };
    });
    orders.push({ id, name: str(o.name, 20), date: shortDate(o.processedAt), status: orderStatus(o), total: money(o.totalPrice), items, tracks, eta, detail: orderDetail(o, items) });
  }
  return { name: str(c.displayName, 60), email: str(c.emailAddress?.emailAddress, 120), orders };
}

/** The order's details for its own screen: price breakdown, payment, address and progress. */
export function orderDetail(o: Record<string, any>, items: OrderItem[]): OrderDetail {
  const cur = o.totalPrice?.currencyCode;
  let mrpN = 0;
  let known = items.length > 0;
  for (const li of Array.isArray(o.lineItems?.nodes) ? o.lineItems.nodes.slice(0, 20) : []) {
    const u = amt(li?.unitPrice);
    if (!isFinite(u)) known = false;
    else mrpN += u * Math.max(1, Math.min(999, Number(li?.quantity) | 0));
  }
  const dis = amt(o.discounts);
  const shipN = amt(o.shipping);
  const taxN = amt(o.tax);
  const a = o.address || {};
  const address = [str(a.name, 60), [str(a.address1, 120), str(a.address2, 120)].filter(Boolean).join(', '), [str(a.city, 40), str(a.province, 40), str(a.zip, 10)].filter(Boolean).join(', ')].filter(Boolean);
  const fs: any[] = Array.isArray(o.fulfillments?.nodes) ? o.fulfillments.nodes : [];
  const first = (k: string) => fs.map((f) => f?.[k]).filter((x) => typeof x === 'string').sort()[0] || '';
  const cancelled = !!o.cancelledAt;
  const steps: OrderStep[] = [{ label: 'Order placed', at: dateTime(o.processedAt), done: true }];
  let note = '';
  if (cancelled) {
    steps.push({ label: 'Cancelled', at: dateTime(o.cancelledAt), done: true });
    const refunded = o.financialStatus === 'REFUNDED' || o.financialStatus === 'PARTIALLY_REFUNDED';
    note = refunded ? 'This order was cancelled and the money was refunded to how you paid.' : 'This order was cancelled.';
  } else {
    const shipped = first('createdAt');
    const moving = first('inTransitAt');
    const delivered = first('deliveredAt');
    const st = orderStatus(o).label;
    const isDelivered = !!delivered || st === 'Delivered';
    const isMoving = isDelivered || !!moving || st === 'On the way' || st === 'Out for delivery';
    const isShipped = isMoving || !!shipped || fs.length > 0 || o.fulfillmentStatus === 'FULFILLED';
    steps.push({ label: 'Shipped', at: dateTime(shipped), done: isShipped });
    steps.push({ label: 'On the way', at: dateTime(moving), done: isMoving });
    steps.push({ label: 'Delivered', at: dateTime(delivered), done: isDelivered });
  }
  return {
    placedAt: dateTime(o.processedAt),
    payment: paymentLabel(o.payment, o.financialStatus),
    address,
    mrp: known && mrpN > 0 ? money({ amount: mrpN, currencyCode: cur }) : '',
    discount: isFinite(dis) && dis > 0 ? money({ amount: dis, currencyCode: cur }) : '',
    shipping: isFinite(shipN) ? (shipN > 0 ? money({ amount: shipN, currencyCode: cur }) : 'Free') : '',
    tax: isFinite(taxN) && taxN > 0 ? money({ amount: taxN, currencyCode: cur }) : '',
    steps,
    cancelled,
    note,
    gst: gstInfo(o),
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Works out the GST lines of an order from what Shopify charged. Null when the numbers are not all there. */
export function gstInfo(o: Record<string, any>): GstInfo | null {
  const lis: any[] = Array.isArray(o.lineItems?.nodes) ? o.lineItems.nodes.slice(0, 20) : [];
  if (!lis.length) return null;
  const titles = new Set<string>();
  const rateOf = (tl: unknown) => {
    let r = 0;
    for (const t of Array.isArray(tl) ? tl : []) {
      const v = Number(t?.rate);
      const title = str(t?.title, 10).toUpperCase();
      if (isFinite(v) && v > 0 && v < 1) r += v;
      if (title) titles.add(title);
    }
    return r2(r * 100) / 100;
  };
  const orderRate = rateOf(o.taxLines);
  const lines: GstLine[] = [];
  for (const li of lis) {
    const qty = Math.max(1, Math.min(999, Number(li?.quantity) | 0));
    const unit = amt(li?.unitPrice);
    const disc = Number(li?.discount) || 0;
    if (!isFinite(unit)) return null;
    const total = r2(unit * qty - Math.max(0, disc));
    const own = rateOf(li?.taxLines);
    const rate = own || orderRate;
    const taxable = o.taxesIncluded === false ? total : r2(total / (1 + rate));
    const tax = o.taxesIncluded === false ? r2(total * rate) : r2(total - taxable);
    lines.push({ name: str(li?.name, 90), variant: str(li?.variantTitle, 40) === 'Default Title' ? '' : str(li?.variantTitle, 40), qty, rate, taxable, tax, total: r2(taxable + tax) });
  }
  const ship = amt(o.shipping);
  if (isFinite(ship) && ship > 0) {
    const rate = orderRate;
    const taxable = o.taxesIncluded === false ? ship : r2(ship / (1 + rate));
    const tax = o.taxesIncluded === false ? r2(ship * rate) : r2(ship - taxable);
    lines.push({ name: 'Delivery charges', variant: '', qty: 1, rate, taxable, tax, total: r2(taxable + tax) });
  }
  const sum = (k: 'taxable' | 'tax' | 'total') => r2(lines.reduce((n, l) => n + l[k], 0));
  const anyTax = lines.some((l) => l.rate > 0);
  const kind: GstInfo['kind'] = !anyTax ? '' : titles.has('IGST') ? 'inter' : titles.has('CGST') || titles.has('SGST') ? 'intra' : '';
  if (anyTax && !kind) return null;
  const b = o.billing || o.address || {};
  const billing = [str(b.name, 60), [str(b.address1, 120), str(b.address2, 120)].filter(Boolean).join(', '), [str(b.city, 40), str(b.province, 40), str(b.zip, 10)].filter(Boolean).join(', ')].filter(Boolean);
  return { kind, lines, taxable: sum('taxable'), tax: sum('tax'), total: sum('total'), buyerState: str((o.address || o.billing || {}).province, 40), billing };
}

export type OrdersResult = { ok: true; data: OrdersData } | { ok: false; reason: 'signedOut' | 'failed' | 'offline' };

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
