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

/** A plain invoice page for the order, made on the phone from what the order screen shows. */
export function invoiceHtml(o: Order): string {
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

export default function OrderDetail({ order, onClose, onBuyAgain }: { order: Order | null; onClose: () => void; onBuyAgain?: (handle: string) => void }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const o = order;

  const invoice = async () => {
    if (!o || busy) return;
    setBusy(true);
    setMsg('');
    try {
      const html = invoiceHtml(o);
      let shared = false;
      try {
        const { uri } = await Print.printToFileAsync({ html });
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

  const help = () => Linking.openURL(`https://${store.domain}/pages/contact`).catch(() => {});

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
              {o.detail.tax ? <Text style={s.muted}>Includes {o.detail.tax} GST</Text> : null}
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
