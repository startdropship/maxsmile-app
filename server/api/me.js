// The signed-in shopper's account page: name, email, phone, saved addresses and points.
// GET -> { profile, addresses: { allowed, list, defaultId }, points }
// POST { op: 'add' | 'edit' | 'delete' | 'default', id?, address? } -> the same as GET
// Every change is made on the shopper's own Shopify customer record, found from the session.
import { bodyOf, json, sessionOf, tooMany } from '../lib/util.js';
import { admin } from '../lib/shopify.js';
import { pointsFrom } from '../lib/points.js';
import { env } from '../lib/util.js';
import { spendState } from './points-code.js';

const ADDR = 'defaultAddress{id} addressesV2(first:20){nodes{id firstName lastName phone address1 address2 city province provinceCode zip countryCodeV2}}';
const query = (withAddr) => `query($id:ID!){customer(id:$id){displayName firstName lastName createdAt defaultEmailAddress{emailAddress} defaultPhoneNumber{phoneNumber} ${withAddr ? ADDR : ''}
 orders(first:100,sortKey:PROCESSED_AT,reverse:true){nodes{name processedAt cancelledAt paymentGatewayNames displayFinancialStatus displayFulfillmentStatus currentTotalPriceSet{shopMoney{amount}} fulfillments(first:5){deliveredAt}${withAddr ? ' shippingAddress{firstName lastName phone address1 address2 city province provinceCode zip}' : ''}}}}}`;

let addrOk = { v: true, until: 0 };
const cleanId = (id) => String(id || '').replace(/\?.*$/, '');

export async function readMe(cid) {
  const id = `gid://shopify/Customer/${cid}`;
  let d;
  let allowed = addrOk.v || addrOk.until < Date.now();
  try {
    d = await admin(query(allowed), { id });
    if (allowed) addrOk = { v: true, until: Date.now() + 600e3 };
  } catch (e) {
    if (!allowed) throw e;
    console.error('me addr: ' + String(e).slice(0, 200));
    addrOk = { v: false, until: Date.now() + 120e3 };
    allowed = false;
    d = await admin(query(false), { id });
  }
  const c = d.customer;
  if (!c) return null;
  const def = cleanId(c.defaultAddress && c.defaultAddress.id);
  const book = allowed
    ? ((c.addressesV2 && c.addressesV2.nodes) || [])
        .filter((a) => a && a.address1 && a.city)
        .map((a) => ({
          id: cleanId(a.id),
          name: [a.firstName, a.lastName].filter((x) => x && x !== '.').join(' '),
          firstName: a.firstName || '',
          lastName: a.lastName && a.lastName !== '.' ? a.lastName : '',
          phone: a.phone || '',
          address1: a.address1 || '',
          address2: a.address2 && a.address2 !== '.' ? a.address2 : '',
          city: a.city || '',
          province: a.province || '',
          provinceCode: a.provinceCode || '',
          zip: a.zip || '',
          isDefault: cleanId(a.id) === def,
        }))
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
    : [];
  // Checkout (Fastrr) doesn't always save the address it shipped to, so the addresses on past
  // orders are listed too, newest first, skipping any already in the address book.
  const key = (a) => [a.address1, a.zip].map((x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '')).join('|');
  const seen = new Set(book.map(key));
  const fromOrders = [];
  for (const o of allowed ? (c.orders && c.orders.nodes) || [] : []) {
    const a = o.shippingAddress;
    if (!a || !a.address1 || !a.city || seen.has(key(a)) || fromOrders.length >= 10) continue;
    seen.add(key(a));
    fromOrders.push({
      id: 'order:' + String(o.name || '').replace(/[^A-Za-z0-9]/g, ''),
      name: [a.firstName, a.lastName].filter((x) => x && x !== '.').join(' '),
      firstName: a.firstName || '',
      lastName: a.lastName && a.lastName !== '.' ? a.lastName : '',
      phone: a.phone || '',
      address1: a.address1 || '',
      address2: a.address2 && a.address2 !== '.' ? a.address2 : '',
      city: a.city || '',
      province: a.province || '',
      provinceCode: a.provinceCode || '',
      zip: a.zip || '',
      isDefault: false,
      fromOrder: o.name || '',
    });
  }
  const list = book;
  return {
    profile: {
      name: c.displayName && c.displayName.replace(/\s+\.$/, '') || '',
      firstName: c.firstName || '',
      lastName: c.lastName && c.lastName !== '.' ? c.lastName : '',
      email: (c.defaultEmailAddress && c.defaultEmailAddress.emailAddress) || '',
      phone: (c.defaultPhoneNumber && c.defaultPhoneNumber.phoneNumber) || '',
      since: c.createdAt || '',
      orders: ((c.orders && c.orders.nodes) || []).length,
    },
    addresses: { allowed, list, defaultId: def, fromOrders },
    points: await withSpending(cid, pointsFrom((c.orders && c.orders.nodes) || [])),
  };
}

// With spending on, the balance shown is what can be used now: points spent on orders come off,
// and points held by an open checkout code show as held. A problem here never hides the account.
async function withSpending(cid, pts) {
  if (!/^on$/i.test(env('POINTS_SPEND', false))) return { ...pts, held: 0, spent: 0, canSpend: false };
  try {
    const st = await spendState(cid);
    if (!st) return { ...pts, held: 0, spent: 0, canSpend: false };
    return { ...pts, balance: st.free, value: Math.floor(st.free * pts.rules.pointValue), held: st.led.held, spent: st.led.spent, canSpend: true };
  } catch (e) {
    console.error('me points ' + String(e).slice(0, 200));
    return { ...pts, held: 0, spent: 0, canSpend: false };
  }
}

export async function GET(req) {
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  if (tooMany('me:' + s.c, 120, 36e5)) return json({ error: 'wait' }, 429);
  try {
    const me = await readMe(s.c);
    return me ? json(me) : json({ error: 'signedOut' }, 401);
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: 'store' }, 502);
  }
}

const STATES = new Set('AN AP AR AS BR CH CG DN DD DL GA GJ HR HP JK JH KA KL LA LD MP MH MN ML MZ NL OR PY PB RJ SK TN TS TR UP UK WB'.split(' '));
const txt = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');

/** The address the shopper typed, checked; or a reason it can't be saved. */
export function addressIn(a) {
  if (!a || typeof a !== 'object') return { error: 'address' };
  const phone = String(a.phone || '').replace(/[\s()-]/g, '');
  const m = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(phone);
  const out = {
    firstName: txt(a.firstName, 40),
    lastName: txt(a.lastName, 40),
    phone: m ? `+91${m[1]}` : '',
    address1: txt(a.address1, 120),
    address2: txt(a.address2, 120),
    city: txt(a.city, 60),
    provinceCode: String(a.provinceCode || '').toUpperCase(),
    zip: String(a.zip || '').replace(/\D/g, ''),
    countryCode: 'IN',
  };
  if (!out.firstName) return { error: 'name' };
  if (!out.phone) return { error: 'phone' };
  if (out.address1.length < 5) return { error: 'address1' };
  if (out.city.length < 2) return { error: 'city' };
  if (!STATES.has(out.provinceCode)) return { error: 'state' };
  if (!/^[1-9]\d{5}$/.test(out.zip)) return { error: 'zip' };
  return { address: out };
}

export async function POST(req) {
  const s = sessionOf(req);
  if (!s) return json({ error: 'signedOut' }, 401);
  if (tooMany('mew:' + s.c, 30, 36e5)) return json({ error: 'wait' }, 429);
  const b = await bodyOf(req, 4000);
  if (!b || !['add', 'edit', 'delete', 'default'].includes(b.op)) return json({ error: 'bad' }, 400);
  const customerId = `gid://shopify/Customer/${s.c}`;
  try {
    const me = await readMe(s.c);
    if (!me) return json({ error: 'signedOut' }, 401);
    if (!me.addresses.allowed) return json({ error: 'notAllowed' }, 403);
    let addressId = '';
    if (b.op !== 'add') {
      // only an address already on this shopper's own record
      const hit = me.addresses.list.find((x) => x.id === b.id);
      if (!hit) return json({ error: 'notFound' }, 404);
      addressId = hit.id;
    }
    let r;
    if (b.op === 'delete') {
      r = (await admin('mutation($c:ID!,$a:ID!){customerAddressDelete(customerId:$c,addressId:$a){deletedAddressId userErrors{field message}}}', { c: customerId, a: addressId })).customerAddressDelete;
    } else if (b.op === 'default') {
      const hit = me.addresses.list.find((x) => x.id === addressId);
      const { address } = addressIn({ ...hit, phone: hit.phone || me.profile.phone });
      r = (await admin('mutation($c:ID!,$a:ID!,$d:MailingAddressInput!){customerAddressUpdate(customerId:$c,addressId:$a,address:$d,setAsDefault:true){address{id} userErrors{field message}}}', { c: customerId, a: addressId, d: address || { countryCode: 'IN' } })).customerAddressUpdate;
    } else {
      if (b.op === 'add' && me.addresses.list.length >= 10) return json({ error: 'tooMany' }, 400);
      const v = addressIn(b.address);
      if (v.error) return json({ error: v.error }, 400);
      const def = b.makeDefault === true || me.addresses.list.length === 0;
      r =
        b.op === 'add'
          ? (await admin('mutation($c:ID!,$d:MailingAddressInput!,$def:Boolean){customerAddressCreate(customerId:$c,address:$d,setAsDefault:$def){address{id} userErrors{field message}}}', { c: customerId, d: v.address, def })).customerAddressCreate
          : (await admin('mutation($c:ID!,$a:ID!,$d:MailingAddressInput!,$def:Boolean){customerAddressUpdate(customerId:$c,addressId:$a,address:$d,setAsDefault:$def){address{id} userErrors{field message}}}', { c: customerId, a: addressId, d: v.address, def: b.makeDefault === true || undefined })).customerAddressUpdate;
    }
    if (!r || (r.userErrors && r.userErrors.length)) {
      console.error('me write: ' + JSON.stringify(r && r.userErrors).slice(0, 300));
      return json({ error: 'store' }, 502);
    }
    return json(await readMe(s.c));
  } catch (e) {
    console.error(String(e).slice(0, 300));
    return json({ error: /access|denied|ACCESS/i.test(String(e)) ? 'notAllowed' : 'store' }, 502);
  }
}
