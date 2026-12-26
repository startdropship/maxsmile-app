import { Chevron, Cross, Tick } from './Glyph';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { LOGO_DATA } from '../lib/logoData';
import React, { useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import store from '../../stores/active';
import type { Order } from '../lib/customerOrders';

const RED = '#ca0914';
const INK = '#18141d';
const SUB = '#5f5866';
const LINE = '#ece6e1';

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const STATES: Record<string, string> = {
  'Jammu and Kashmir': '01', 'Himachal Pradesh': '02', Punjab: '03', Chandigarh: '04', Uttarakhand: '05', Haryana: '06', Delhi: '07', Rajasthan: '08',
  'Uttar Pradesh': '09', Bihar: '10', Sikkim: '11', 'Arunachal Pradesh': '12', Nagaland: '13', Manipur: '14', Mizoram: '15', Tripura: '16', Meghalaya: '17',
  Assam: '18', 'West Bengal': '19', Jharkhand: '20', Odisha: '21', Chhattisgarh: '22', 'Madhya Pradesh': '23', Gujarat: '24',
  'Dadra and Nagar Haveli and Daman and Diu': '26', Maharashtra: '27', Karnataka: '29', Goa: '30', Lakshadweep: '31', Kerala: '32', 'Tamil Nadu': '33',
  Puducherry: '34', 'Andaman and Nicobar Islands': '35', Telangana: '36', 'Andhra Pradesh': '37', Ladakh: '38',
};

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`);
const three = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', two(n % 100)].filter(Boolean).join(' ');

/** "Rupees One Thousand Six Hundred Forty Eight and Fifty Paise Only", in the Indian system (lakh, crore). */
export function rupeesInWords(v: number): string {
  if (!isFinite(v) || v < 0 || v >= 1e11) return '';
  const paise = Math.round((v % 1) * 100);
  let n = Math.floor(Math.round(v * 100) / 100);
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1e3);
  n %= 1e3;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (n) parts.push(three(n));
  const r = parts.join(' ') || 'Zero';
  return `Rupees ${r}${paise ? ` and ${two(paise)} Paise` : ''} Only`;
}

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (r: number) => `${Math.round(r * 10000) / 100}%`;

type Gst = { sellerName: string; proprietor?: string; gstin: string; address: string[]; state: string; stateCode: string };

/** The invoice for the order. With the store's GST details and Shopify's tax lines it is a GST tax invoice; otherwise a plain invoice. */
export function invoiceHtml(o: Order, buyer = ''): string {
  const d = o.detail;
  const seller = (store as { gst?: Gst }).gst;
  const g = d.gst;
  if (!seller || !g || !g.lines.length) return plainInvoice(o);
  // Shopify recorded no tax on some orders (older checkouts): the invoice still carries the seller's
  // GST details and the items, but shows no tax amount rather than inventing a rate.
  const noTax = !g.kind;
  // Place of supply decides the split (same state as the seller: CGST + SGST, else IGST), using the
  // tax amount Shopify charged. If the buyer's state is unknown, Shopify's own tax titles decide.
  const same = sameState(g.buyerState, seller.state);
  const intra = same === null ? g.kind === 'intra' : same;
  const half = (n: number) => Math.round((n / 2) * 100) / 100;
  const rows = g.lines
    .map((l, i) => {
      const t = noTax
        ? `<td class="n m">Not recorded</td>`
        : intra
        ? `<td class="n">${pct(l.rate / 2)}<div class="v">${inr(half(l.tax))}</div></td><td class="n">${pct(l.rate / 2)}<div class="v">${inr(l.tax - half(l.tax))}</div></td>`
        : `<td class="n">${pct(l.rate)}<div class="v">${inr(l.tax)}</div></td>`;
      return `<tr><td class="c">${i + 1}</td><td>${esc(l.name)}${l.variant ? `<div class="v">${esc(l.variant)}</div>` : ''}</td><td class="n">${l.qty}</td><td class="n">${inr(l.taxable)}</td>${t}<td class="n b">${inr(l.total)}</td></tr>`;
    })
    .join('');
  const cgst = g.lines.reduce((n, l) => n + half(l.tax), 0);
  const sgst = Math.round((g.tax - cgst) * 100) / 100;
  const pos = same === true ? `${seller.state} (${seller.stateCode})` : g.buyerState ? `${g.buyerState}${STATES[g.buyerState] ? ` (${STATES[g.buyerState]})` : ''}` : '';
  const billTo = g.billing.length ? g.billing : buyer ? [buyer] : [];
  const shipTo = d.address;
  const inv = o.name.replace(/^#/, '');
  const meta = (k: string, v: string) => (v ? `<tr><td class="m">${esc(k)}</td><td>${esc(v)}</td></tr>` : '');
  const sum = (k: string, v: number, b = false) => `<tr${b ? ' class="b"' : ''}><td>${esc(k)}</td><td class="n">${inr(v)}</td></tr>`;
  const block = (h: string, ls: string[]) => (ls.length ? `<div class="blk"><h3>${esc(h)}</h3>${ls.map((x, i) => `<div${i === 0 ? ' class="b"' : ''}>${esc(x)}</div>`).join('')}</div>` : '');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:0}
body{font-family:-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#18141d;margin:0;padding:40px 44px;font-size:13px;line-height:1.45}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #ca0914;padding-bottom:14px}
.logo{display:block;height:40px;width:auto;margin:0 0 8px}.m{color:#5f5866}.b{font-weight:700}
h1{font-size:22px;margin:0 0 8px;text-align:right;letter-spacing:.3px}.meta{border-collapse:collapse;margin-left:auto}.meta td{padding:1px 0 1px 14px;text-align:right}
.row{display:flex;gap:28px;margin:16px 0 18px}.blk{flex:1}.blk h3{font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:#5f5866;margin:0 0 4px}
table.it{width:100%;border-collapse:collapse}.it th{font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#5f5866;text-align:left;border-bottom:1px solid #d9d2cc;padding:8px 0}
.it td{padding:9px 0;border-bottom:1px solid #eee;vertical-align:top}.n{text-align:right;white-space:nowrap;padding-left:12px}.it th.n{text-align:right}.c{width:22px;color:#5f5866}
.v{color:#5f5866;font-size:12px;margin-top:1px;font-weight:400}
.sum{width:330px;margin:14px 0 0 auto;border-collapse:collapse}.sum td{padding:3px 0}.sum .b td{font-size:16px;border-top:1px solid #d9d2cc;padding-top:8px}
.words{margin-top:12px;padding:10px 12px;background:#faf7f5;border-radius:6px}.foot{margin-top:36px;color:#5f5866;font-size:11.5px;display:flex;justify-content:space-between;gap:24px}
</style></head><body>
<div class="top"><div><img class="logo" src="${LOGO_DATA}" alt="${esc(seller.sellerName)}">
<div class="b">${esc(seller.sellerName)}</div>${seller.proprietor ? `<div class="m" style="font-size:11.5px">${esc(seller.proprietor)}</div>` : ''}${seller.address.map((x) => `<div class="m">${esc(x)}</div>`).join('')}
<div>GSTIN <span class="b">${esc(seller.gstin)}</span></div><div class="m">State: ${esc(seller.state)} (${esc(seller.stateCode)})</div></div>
<div><h1>${noTax ? 'INVOICE' : 'TAX INVOICE'}</h1><table class="meta">${meta('Invoice no.', inv)}${meta('Invoice date', o.date)}${meta('Order', o.name)}${meta('Place of supply', pos)}${meta('Payment', d.payment)}</table></div></div>
<div class="row">${block('Bill to', billTo)}${block('Ship to', shipTo)}</div>
<table class="it"><tr><th class="c">#</th><th>Item</th><th class="n">Qty</th><th class="n">${noTax ? 'Value' : 'Taxable value'}</th>${noTax ? '<th class="n">GST</th>' : intra ? '<th class="n">CGST</th><th class="n">SGST</th>' : '<th class="n">IGST</th>'}<th class="n">Amount</th></tr>${rows}</table>
<table class="sum">${noTax ? '' : sum('Taxable value', g.taxable) + (intra ? sum('CGST', cgst) + sum('SGST', sgst) : sum('IGST', g.tax))}${sum('Total', g.total, true)}</table>${noTax ? '<div class="words m">GST was not recorded on this order in our store system, so no tax amount is shown. For a GST breakup, please contact our support team.</div>' : ''}
<div class="words"><span class="m">Amount in words: </span><span class="b">${esc(rupeesInWords(g.total))}</span></div>
<div class="foot"><div>${noTax ? '' : 'Prices include GST. '}Tax is not payable on reverse charge.<br>This is a computer generated invoice and needs no signature.</div><div style="text-align:right">For ${esc(seller.sellerName)}<br>${esc(store.domain)}</div></div>
</body></html>`;
}

/** True when the buyer's state is the seller's state, false when it is another, null when unknown. */
export function sameState(buyer: string, seller: string): boolean | null {
  const n = (x: string) => String(x || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(nct of|national capital territory of|new)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const b = n(buyer), sl = n(seller);
  if (!b || !sl) return null;
  return b === sl || b.includes(sl) || sl.includes(b);
}

/** A plain invoice page for the order, made on the phone from what the order screen shows. */
function plainInvoice(o: Order): string {
  const d = o.detail;
  const rows = o.items
    .map(
      (it) =>
        `<tr><td>${esc(it.name)}${it.variant ? `<div class="v">${esc(it.variant)}</div>` : ''}</td><td class="n">${it.qty}</td><td class="n">${esc(it.unit || '')}</td><td class="n">${esc(it.total || '')}</td></tr>`,
    )
    .join('');
  const line = (k: string, v: string, b = false) => (v ? `<tr${b ? ' class="b"' : ''}><td>${esc(k)}</td><td class="n">${esc(v)}</td></tr>` : '');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:0}
body{font-family:-apple-system,Roboto,Helvetica,Arial,sans-serif;color:#18141d;margin:0;padding:44px 48px;font-size:15px;line-height:1.45}
h1{font-size:26px;margin:0 0 2px}.m{color:#5f5866}.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #ca0914;padding-bottom:14px;margin-bottom:18px}
.logo{display:block;height:44px;width:auto;margin:0 0 6px}table{width:100%;border-collapse:collapse}th{text-align:left;font-size:12.5px;text-transform:uppercase;letter-spacing:.4px;color:#5f5866;border-bottom:1px solid #ddd;padding:10px 0}
td{padding:12px 0;border-bottom:1px solid #eee;vertical-align:top}.n{text-align:right;white-space:nowrap;padding-left:12px}.v{color:#5f5866;font-size:13.5px;margin-top:2px}
.sum{width:340px;margin:16px 0 0 auto}.sum td{border:0;padding:4px 0}.sum .b td{font-weight:700;font-size:18px;border-top:1px solid #ddd;padding-top:10px}
.box{margin-top:22px;display:flex;gap:40px}.box h3{font-size:12.5px;text-transform:uppercase;letter-spacing:.4px;color:#5f5866;margin:0 0 6px}.foot{margin-top:44px;color:#5f5866;font-size:12.5px}
</style></head><body>
<div class="top"><div><img class="logo" src="${LOGO_DATA}" alt="${esc(store.name)}"><div class="m">${esc(store.domain)}</div></div>
<div style="text-align:right"><h1>Invoice</h1><div class="m">Order ${esc(o.name)}</div><div class="m">${esc(d.placedAt || o.date)}</div></div></div>
<table><tr><th>Item</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr>${rows}</table>
<table class="sum">${line('Items total', d.mrp)}${line('Discount', d.discount ? `−${d.discount}` : '')}${line('Delivery', d.shipping)}${line('Total', o.total, true)}${d.tax ? `<tr><td colspan="2" class="m">Includes ${esc(d.tax)} GST</td></tr>` : ''}</table>
<div class="box">${d.address.length ? `<div><h3>Delivered to</h3>${d.address.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}${d.payment ? `<div><h3>Payment</h3><div>${esc(d.payment)}</div></div>` : ''}${o.status.label ? `<div><h3>Status</h3><div>${esc(o.status.label)}</div></div>` : ''}</div>
<div class="foot">Thank you for shopping with ${esc(store.name)}.</div>
</body></html>`;
}

export default function OrderDetail({ order, buyer = '', onClose, onBuyAgain, onHelp }: { order: Order | null; buyer?: string; onClose: () => void; onBuyAgain?: (handle: string) => void; onHelp?: (orderId: string) => void }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const o = order;

  const invoice = async () => {
    if (!o || busy) return;
    setBusy(true);
    setMsg('');
    try {
      const html = invoiceHtml(o, buyer);
      let shared = false;
      try {
        const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `Invoice ${o.name}` });
          shared = true;
        }
      } catch {
        shared = false;
      }
      // Some phones refuse to hand the file to other apps; the phone's own print screen then
      // offers Save as PDF instead.
      if (!shared) await Print.printAsync({ html });
    } catch (e) {
      void e;
      setMsg("The invoice couldn't be made. Please try again.");
    }
    setBusy(false);
  };

  const help = () => (onHelp && order ? onHelp(order.id) : Linking.openURL(`https://${store.domain}/pages/contact`).catch(() => {}));

  return (
    <Modal visible={!!o} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}>
      {o ? (
        <View style={s.root}>
          <StatusBar style="dark" />
          <View style={[s.bar, { paddingTop: 10 + insets.top }]}>
            <Pressable onPress={onClose} hitSlop={12} style={s.back} accessibilityRole="button" accessibilityLabel="Back to orders">
              <Chevron dir="left" size={11} color={INK} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={s.barT}>Order details</Text>
              <Text style={s.barS} numberOfLines={1}>
                {o.name}
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={[s.body, { paddingBottom: 28 + insets.bottom }]}>
            <View style={s.card}>
              <View style={s.rowB}>
                <Text style={s.h}>{o.status.label}</Text>
                {o.eta && !o.detail.cancelled && o.status.label !== 'Delivered' ? <Text style={s.eta}>Arrives by {o.eta}</Text> : null}
              </View>
              <Text style={s.sub}>
                {(() => {
                  const dv = o.detail.steps.find((x) => x.label === 'Delivered' && x.done && x.at);
                  return dv ? `Delivered on ${dv.at}` : `Placed on ${o.detail.placedAt || o.date}`;
                })()}
              </Text>
              <View style={s.steps}>
                {o.detail.steps.map((st, i) => {
                  const last = i === o.detail.steps.length - 1;
                  const bad = st.label === 'Cancelled';
                  const color = bad ? '#b3261e' : st.done ? '#1f8a4c' : '#cfc8c2';
                  const nextDone = !last && o.detail.steps[i + 1].done;
                  return (
                    <View key={st.label} style={s.step}>
                      <View style={s.rail}>
                        <View style={[s.dot, { backgroundColor: st.done ? color : '#fff', borderColor: color }]}>
                          {st.done ? bad ? <Cross /> : <Tick /> : null}
                        </View>
                        {!last ? <View style={[s.track, { backgroundColor: nextDone ? (o.detail.steps[i + 1].label === 'Cancelled' ? '#b3261e' : '#1f8a4c') : '#e2dcd6' }]} /> : null}
                      </View>
                      <View style={s.stepTx}>
                        <Text style={[s.stepL, !st.done && s.dim]}>{st.label}</Text>
                        <Text style={s.stepA}>{st.at || (st.done ? 'Date not recorded' : 'Not yet')}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
              {o.detail.note ? <Text style={s.note}>{o.detail.note}</Text> : null}
              {o.tracks.length && o.detail.steps.some((x) => x.label === 'Delivered' && x.done) ? (
                o.tracks.map((t, i) => (
                  <View key={i} style={s.trkRow}>
                    <Text style={s.trkRowT} numberOfLines={1} selectable>
                      {[t.company, t.number ? `tracking no. ${t.number}` : ''].filter(Boolean).join(', ') || 'Courier details'}
                    </Text>
                    {t.url ? (
                      <Pressable onPress={() => Linking.openURL(t.url!).catch(() => {})} hitSlop={10} accessibilityRole="link">
                        <Text style={s.trkLink}>Track</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))
              ) : o.tracks.length ? (
                o.tracks.map((t, i) => (
                  <Pressable key={i} style={s.trackBtn} disabled={!t.url} onPress={() => t.url && Linking.openURL(t.url).catch(() => {})} accessibilityRole={t.url ? 'link' : undefined}>
                    <Text style={s.trackT}>{t.url ? 'Track parcel' : 'Tracking number'}</Text>
                    {t.company || t.number ? (
                      <Text style={s.trackS} numberOfLines={1} selectable>
                        {[t.company, t.number ? `tracking no. ${t.number}` : ''].filter(Boolean).join(', ')}
                      </Text>
                    ) : null}
                  </Pressable>
                ))
              ) : !o.detail.cancelled ? (
                <Text style={s.muted}>{o.detail.steps[1]?.done ? 'The courier has not shared a tracking link for this order.' : 'You get a tracking link here once the order ships.'}</Text>
              ) : null}
            </View>

            <Text style={s.sec}>
              {o.items.length} {o.items.length === 1 ? 'item' : 'items'}
            </Text>
            <View style={s.card}>
              {o.items.map((it, i) => (
                <View key={i} style={[s.item, i > 0 && s.sep]}>
                  {it.image ? <Image source={{ uri: it.image }} style={s.img} contentFit="contain" transition={150} /> : <View style={[s.img, s.imgPh]} />}
                  <View style={{ flex: 1 }}>
                    <Text style={s.itN} numberOfLines={2}>
                      {it.name}
                    </Text>
                    <Text style={s.muted}>
                      Qty {it.qty}
                      {it.variant ? ` · ${it.variant}` : ''}
                      {it.unit && it.qty > 1 ? ` · ${it.unit} each` : ''}
                    </Text>
                    {it.handle && onBuyAgain ? (
                      <Pressable onPress={() => onBuyAgain(it.handle)} hitSlop={6} style={s.againB} accessibilityRole="button">
                        <Text style={s.again}>Buy again</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {it.total ? <Text style={s.price}>{it.total}</Text> : null}
                </View>
              ))}
            </View>

            <Text style={s.sec}>Price details</Text>
            <View style={s.card}>
              {o.detail.mrp ? <Row k="Items total" v={o.detail.mrp} /> : null}
              {o.detail.discount ? <Row k="Discount" v={`−${o.detail.discount}`} green /> : null}
              {o.detail.shipping ? <Row k="Delivery" v={o.detail.shipping} green={o.detail.shipping === 'Free'} /> : null}
              <View style={s.totalRow}>
                <Text style={s.totalK}>Order total</Text>
                <Text style={s.totalV}>{o.total || 'Not recorded'}</Text>
              </View>
              {o.detail.tax ? <Text style={s.muted}>Includes {o.detail.gst && o.detail.gst.kind ? inr(o.detail.gst.tax) : o.detail.tax} GST</Text> : null}
            </View>

            <Text style={s.sec}>Payment</Text>
            <View style={s.card}>
              <View style={s.iconRow}>
                                <Text style={s.txt}>{o.detail.payment || 'Payment method not recorded'}</Text>
              </View>
            </View>

            {o.detail.address.length ? (
              <>
                <Text style={s.sec}>Delivery address</Text>
                <View style={s.card}>
                  {o.detail.address.map((l, i) => (
                    <Text key={i} style={i === 0 ? s.addrN : s.txt}>
                      {l}
                    </Text>
                  ))}
                </View>
              </>
            ) : null}

            <View style={s.actions}>
              {!o.detail.cancelled && o.detail.steps.some((x) => x.label === 'Delivered' && x.done) ? (
                <View>
                  <Pressable style={s.btnP} onPress={help} accessibilityRole="button">
                    <Text style={s.btnPT}>Return or replace items</Text>
                  </Pressable>
                  <Text style={s.btnPS}>Within 5 days of delivery, for a damaged or wrong item</Text>
                </View>
              ) : null}
              <Pressable style={s.btn2} onPress={invoice} disabled={busy} accessibilityRole="button">
                {busy ? <ActivityIndicator color={RED} /> : null}
                <Text style={s.btn2T}>Download invoice</Text>
              </Pressable>
              <Pressable style={s.btn3} onPress={help} accessibilityRole="button">
                <Text style={s.btn3T}>Need help with this order</Text>
              </Pressable>
              {msg ? <Text style={s.err}>{msg}</Text> : null}
            </View>
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  );
}

function Row({ k, v, green }: { k: string; v: string; green?: boolean }) {
  return (
    <View style={s.rowB}>
      <Text style={s.txt}>{k}</Text>
      <Text style={[s.txt, green && s.green]}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f6f1ec' },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 10, backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e6e0db' },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  barT: { fontSize: 17, fontWeight: '700', color: INK },
  barS: { fontSize: 13, color: SUB, marginTop: 1 },
  body: { padding: 14 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  rowB: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  h: { fontSize: 18, fontWeight: '700', color: INK },
  eta: { fontSize: 13, fontWeight: '600', color: '#1f8a4c' },
  sub: { fontSize: 13.5, color: SUB, marginTop: 2 },
  steps: { marginTop: 16 },
  step: { flexDirection: 'row', minHeight: 50 },
  rail: { width: 26, alignItems: 'center' },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  track: { width: 2, flex: 1, marginVertical: 2 },
  stepTx: { flex: 1, paddingLeft: 10, paddingBottom: 14 },
  stepL: { fontSize: 14.5, fontWeight: '600', color: INK, lineHeight: 18 },
  dim: { color: '#9b939f', fontWeight: '500' },
  stepA: { fontSize: 12.5, color: SUB, marginTop: 2 },
  note: { fontSize: 13.5, color: '#7a2a22', backgroundColor: '#fff3f1', borderRadius: 10, padding: 12, marginTop: 4, lineHeight: 19 },
  trackBtn: { marginTop: 12, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 10, borderWidth: 1, borderColor: RED, paddingVertical: 11, paddingHorizontal: 12 },
  trackT: { color: RED, fontWeight: '700', fontSize: 14 },
  trackS: { color: SUB, fontSize: 12.5 },
  muted: { fontSize: 13, color: SUB, marginTop: 4, lineHeight: 18 },
  sec: { fontSize: 13, fontWeight: '700', color: SUB, letterSpacing: 0.3, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 4 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE, paddingTop: 14, marginTop: 10 },
  img: { width: 64, height: 64, borderRadius: 10, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  imgPh: { borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  itN: { fontSize: 14.5, color: INK, fontWeight: '600', lineHeight: 19 },
  price: { fontSize: 14.5, fontWeight: '700', color: INK },
  againB: { alignSelf: 'flex-start', marginTop: 10, borderWidth: 1, borderColor: RED, borderRadius: 8, paddingHorizontal: 14, height: 34, justifyContent: 'center' },
  again: { color: RED, fontWeight: '700', fontSize: 13.5 },
  txt: { fontSize: 14.5, color: INK, lineHeight: 21 },
  green: { color: '#1f8a4c', fontWeight: '600' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE, marginTop: 8, paddingTop: 12 },
  totalK: { fontSize: 16, fontWeight: '700', color: INK },
  totalV: { fontSize: 16, fontWeight: '800', color: INK },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addrN: { fontSize: 15, fontWeight: '700', color: INK, marginBottom: 2 },
  actions: { gap: 10, marginTop: 2 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: RED, borderRadius: 12, paddingVertical: 14 },
  btnT: { color: '#fff', fontWeight: '700', fontSize: 15.5 },
  btn2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 14, borderWidth: 1, borderColor: RED },
  btn2T: { color: RED, fontWeight: '700', fontSize: 15.5 },
  btnP: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, height: 50, backgroundColor: RED },
  btnPT: { color: '#fff', fontWeight: '700', fontSize: 16 },
  btnPS: { color: SUB, fontSize: 13, textAlign: 'center', marginTop: 8, marginBottom: 4 },
  trkRow: { marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e6dfd9', flexDirection: 'row', alignItems: 'center', gap: 12 },
  trkRowT: { flex: 1, color: SUB, fontSize: 13.5 },
  trkLink: { color: RED, fontWeight: '700', fontSize: 14 },
  btn3: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 14, borderWidth: 1, borderColor: '#d9d2cc', backgroundColor: '#fff' },
  btn3T: { color: INK, fontWeight: '600', fontSize: 15.5 },
  err: { fontSize: 13, color: '#b3261e', textAlign: 'center' },
});

export const _platform = Platform.OS;
