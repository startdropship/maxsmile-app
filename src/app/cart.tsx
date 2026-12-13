import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, GREEN, LINE, MUTED } from '../components/ui';
import { totals, useCart } from '../lib/cart';
import { PRODUCTS } from '../lib/catalog';
import { useDelivery } from '../lib/delivery';
import { rupees } from '../lib/money';
import { FREE_SHIPPING_FROM } from '../lib/offers';
import { useAccount } from '../lib/account';
import { INK } from '../theme/contrast';
import { useTheme } from '../theme/ThemeContext';

export default function Cart() {
  const { lines, setQty, usePoints, setUsePoints } = useCart();
  const { theme } = useTheme();
  const { pin, place } = useDelivery();
  const { points, firstAppOrder } = useAccount();
  const insets = useSafeAreaInsets();
  const t = totals(lines, { firstAppOrder, usePoints, balance: points });
  const keys = Object.keys(lines).filter((k) => PRODUCTS[k]);

  if (!keys.length)
    return (
      <View style={st.empty}>
        <Text style={st.emptyT}>Your cart is empty</Text>
        <Button title="Start shopping" onPress={() => router.replace('/')} style={{ flex: 0, paddingHorizontal: 28, marginTop: 14 }} />
      </View>
    );

  const progress = Math.min(1, (FREE_SHIPPING_FROM - t.toFreeShipping) / FREE_SHIPPING_FROM);
  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.bg }}>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 120 }}>
        <View style={st.card}>
          <Text style={st.h}>{t.toFreeShipping ? `Add ${rupees(t.toFreeShipping)} more for free delivery` : 'You get free delivery'}</Text>
          <View style={st.track}><View style={[st.fill, { width: `${progress * 100}%`, backgroundColor: GREEN }]} /></View>
          <Text style={st.sub}>{pin ? `Delivering to ${place} ${pin}` : "Add your PIN code in Account to see the delivery date"}</Text>
        </View>

        {keys.map((k) => {
          const p = PRODUCTS[k];
          return (
            <View key={k} style={[st.card, st.line]}>
              <Image source={p.images[0]} style={st.img} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text style={st.lt} numberOfLines={2}>{p.title}</Text>
                <Text style={st.lp}>{rupees(p.price)}{p.compareAt && p.compareAt > p.price ? <Text style={st.mrp}>  {rupees(p.compareAt)}</Text> : null}</Text>
                <View style={st.qty}>
                  <Pressable onPress={() => setQty(k, lines[k] - 1)} style={st.qb} accessibilityLabel="Remove one"><Text style={st.qbT}>−</Text></Pressable>
                  <Text style={st.qn}>{lines[k]}</Text>
                  <Pressable onPress={() => setQty(k, lines[k] + 1)} style={st.qb} accessibilityLabel="Add one"><Text style={st.qbT}>+</Text></Pressable>
                </View>
              </View>
            </View>
          );
        })}

        {t.automatic ? <View style={[st.card, { borderColor: GREEN }]}><Text style={[st.h, { color: GREEN }]}>{t.automatic.label} applied: you save {rupees(t.automatic.amount)}</Text></View> : (
          <View style={st.card}><Text style={st.h}>Add 1 more item to get 15% off</Text></View>
        )}

        {points ? (
          <View style={[st.card, st.ptRow]}>
            <View style={{ flex: 1 }}>
              <Text style={st.h}>Use MaxSmile points</Text>
              <Text style={st.sub}>{points.toLocaleString('en-IN')} points available</Text>
            </View>
            <Switch value={usePoints} onValueChange={setUsePoints} accessibilityLabel="Use points" />
          </View>
        ) : null}

        <View style={st.card}>
          <Row k="Price (MRP)" v={rupees(t.mrp)} />
          <Row k="Discount on MRP" v={`−${rupees(t.mrpSaving)}`} green />
          {t.automatic ? <Row k={t.automatic.label} v={`−${rupees(t.automatic.amount)}`} green /> : null}
          {t.firstAppOrder ? <Row k="First app order" v={`−${rupees(t.firstAppOrder)}`} green /> : null}
          {t.points ? <Row k="Points used" v={`−${rupees(t.points)}`} green /> : null}
          <Row k="Delivery" v={t.shipping ? rupees(t.shipping) : 'Free'} green={!t.shipping} />
          <View style={st.div} />
          <Row k="Total" v={rupees(t.total)} bold />
          <Text style={[st.sub, { color: theme.on.brandText, fontWeight: '800', marginTop: 6 }]}>You will earn {t.pointsToEarn.toLocaleString('en-IN')} points on this order</Text>
        </View>
      </ScrollView>
      <View style={[st.bar, { paddingBottom: insets.bottom + 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={st.total}>{rupees(t.total)}</Text>
          <Text style={st.sub}>Pay online for extra savings</Text>
        </View>
        <Button title="Checkout" onPress={() => router.push('/checkout')} />
      </View>
    </View>
  );
}

function Row({ k, v, green, bold }: { k: string; v: string; green?: boolean; bold?: boolean }) {
  return (
    <View style={st.row}>
      <Text style={[st.rk, bold && st.bold]}>{k}</Text>
      <Text style={[st.rv, green && { color: GREEN }, bold && st.bold]}>{v}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyT: { fontSize: 18, fontWeight: '800', color: INK },
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 12 },
  h: { fontSize: 14, fontWeight: '800', color: INK },
  sub: { fontSize: 12, color: MUTED, marginTop: 4 },
  track: { height: 6, backgroundColor: '#ece6e0', borderRadius: 3, marginTop: 8, overflow: 'hidden' },
  fill: { height: 6 },
  line: { flexDirection: 'row', gap: 12 },
  img: { width: 84, height: 84, borderRadius: 8 },
  lt: { fontSize: 14, color: INK, lineHeight: 19 },
  lp: { fontSize: 15, fontWeight: '800', color: INK, marginTop: 4 },
  mrp: { fontSize: 12, color: MUTED, textDecorationLine: 'line-through', fontWeight: '400' },
  qty: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 10 },
  qb: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: '#bdb5ae', alignItems: 'center', justifyContent: 'center' },
  qbT: { fontSize: 18, fontWeight: '800', color: INK },
  qn: { fontSize: 15, fontWeight: '800', color: INK, minWidth: 18, textAlign: 'center' },
  ptRow: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  rk: { fontSize: 14, color: INK },
  rv: { fontSize: 14, color: INK },
  bold: { fontWeight: '900', fontSize: 16 },
  div: { height: 1, backgroundColor: LINE, marginVertical: 6 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingTop: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: LINE },
  total: { fontSize: 20, fontWeight: '900', color: INK },
});
