import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, GREEN, LINE, MUTED, Price, ProductRow, SectionHead, Stars } from '../../components/ui';
import { useCart } from '../../lib/cart';
import { FBT, REVIEWS, product, products } from '../../lib/catalog';
import { useDelivery } from '../../lib/delivery';
import { EDD_TEXT, estimate, isValidPin, lookupPin } from '../../lib/edd';
import { PREVIEW_MODE } from '../../lib/config';
import { rupees } from '../../lib/money';
import { AUTOMATIC, PAYMENT_OFFERS } from '../../lib/offers';
import { pointsEarned, pointsValue } from '../../lib/points';
import { addRecent } from '../../lib/recent';
import { INK } from '../../theme/contrast';
import { useTheme } from '../../theme/ThemeContext';
import { TrustBox, ReturnPolicyBox, QABox, ThemePicks } from '../../components/ProductExtras';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = product(id);
  const { theme } = useTheme();
  const { add } = useCart();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 520);
  const [img, setImg] = useState(0);

  useEffect(() => { if (p) addRecent(p.id); }, [p]);
  if (!p) return <Text style={{ padding: 20, color: INK }}>This product is no longer available.</Text>;

  const r = REVIEWS[p.id];
  const earn = pointsEarned(p.price);
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setImg(Math.round(e.nativeEvent.contentOffset.x / w))}>
          {p.images.map((src, k) => <Image key={k} source={src} style={{ width: w, height: w }} contentFit="cover" accessibilityLabel={`${p.title}, photo ${k + 1}`} />)}
        </ScrollView>
        {p.images.length > 1 ? <Text style={st.count}>{img + 1} / {p.images.length}</Text> : null}

        <View style={st.pad}>
          <Text style={st.title}>{p.title}</Text>
          <Stars id={p.id} />
          <View style={{ marginTop: 8 }}><Price p={p} big /></View>
          <Text style={st.tax}>Inclusive of all taxes</Text>
          <Text style={[st.pts, { color: theme.on.brandText }]}>Earn {earn.toLocaleString('en-IN')} points on this, worth {rupees(pointsValue(earn))}</Text>
        </View>

        <View style={[st.box, { borderColor: theme.palette.brand, backgroundColor: theme.palette.soft }]}>
          <Text style={st.boxH}>Buy more, save more</Text>
          {AUTOMATIC.map((o) => <Text key={o.label} style={st.boxL}>{o.label}, applied in your cart</Text>)}
        </View>

        <View style={st.box}>
          <Text style={st.boxH}>Pay online and save</Text>
          {PAYMENT_OFFERS.filter((o) => o.off).map((o) => <Text key={o.id} style={st.boxL}>{rupees(o.off)} off with {o.name}</Text>)}
        </View>

        <PinChecker />

        {FBT[p.id]?.length ? <><SectionHead title="Frequently bought together" /><ProductRow items={products(FBT[p.id])} /></> : null}

        {r ? (
          <View style={st.pad}>
            <Text style={[st.boxH, { marginTop: 18 }]}>Ratings and reviews</Text>
            <Text style={st.avg}>{r.avg.toFixed(1)} ★ <Text style={st.avgN}>from {r.count} verified buyers</Text></Text>
            {r.reviews.slice(0, 4).map((rv, k) => (
              <View key={k} style={st.rev}>
                <Text style={st.revH}>{rv.rating} ★  {rv.title}</Text>
                <Text style={st.revB}>{rv.body}</Text>
                <Text style={st.revA}>{rv.author} · <Text style={{ color: GREEN, fontWeight: '700' }}>Verified buyer</Text></Text>
              </View>
            ))}
          </View>
        ) : null}

        <TrustBox />
        <ReturnPolicyBox />
        <QABox productId={p.id} />
        <ThemePicks exclude={p.id} />
      </ScrollView>

      <View style={[st.bar, { paddingBottom: insets.bottom + 10 }]}>
        <Button title="Add to cart" kind="ghost" onPress={() => add(p.id)} />
        <Button title="Buy now" onPress={() => { add(p.id); router.push('/cart'); }} />
      </View>
    </View>
  );
}

function PinChecker() {
  const { pin, setPin } = useDelivery();
  const [val, setVal] = useState(pin);
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const check = async () => {
    if (!isValidPin(val)) return setRes({ ok: false, text: EDD_TEXT.invalid });
    setRes({ ok: true, text: EDD_TEXT.loading });
    const place = await lookupPin(val, PREVIEW_MODE);
    if (!place) return setRes({ ok: false, text: EDD_TEXT.unavailable });
    await setPin(val);
    const e = estimate(val, place);
    setRes({ ok: true, text: `Get it by ${e.date} in ${e.location}` });
  };
  return (
    <View style={st.box}>
      <Text style={st.boxH}>{EDD_TEXT.heading}</Text>
      <View style={st.pinRow}>
        <TextInput value={val} onChangeText={(t) => setVal(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} style={st.pinIn} placeholder="Enter PIN code" placeholderTextColor={MUTED} accessibilityLabel="PIN code" onSubmitEditing={check} />
        <Pressable onPress={check} style={st.pinBtn} accessibilityRole="button"><Text style={st.pinBtnT}>Check</Text></Pressable>
      </View>
      {res ? <Text style={[st.pinRes, { color: res.ok ? GREEN : '#b3000c' }]}>{res.text}</Text> : null}
      <Text style={st.boxL}>{EDD_TEXT.prepaid}</Text>
      <Text style={st.note}>{EDD_TEXT.note}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  count: { position: 'absolute', right: 12, top: 12, backgroundColor: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  pad: { paddingHorizontal: 14 },
  title: { fontSize: 18, fontWeight: '700', color: INK, marginTop: 14, lineHeight: 24 },
  tax: { fontSize: 12, color: MUTED, marginTop: 2 },
  pts: { fontSize: 13, fontWeight: '800', marginTop: 8 },
  box: { marginHorizontal: 14, marginTop: 14, borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 12, gap: 4 },
  boxH: { fontSize: 15, fontWeight: '900', color: INK, marginBottom: 2 },
  boxL: { fontSize: 13, color: INK, lineHeight: 19 },
  note: { fontSize: 12, color: MUTED, lineHeight: 17 },
  pinRow: { flexDirection: 'row', gap: 8, marginVertical: 4 },
  pinIn: { flex: 1, borderWidth: 1, borderColor: '#bdb5ae', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: INK },
  pinBtn: { backgroundColor: INK, borderRadius: 8, paddingHorizontal: 18, justifyContent: 'center' },
  pinBtnT: { color: '#fff', fontWeight: '800', fontSize: 14 },
  pinRes: { fontSize: 14, fontWeight: '800' },
  avg: { fontSize: 22, fontWeight: '900', color: INK },
  avgN: { fontSize: 13, color: MUTED, fontWeight: '400' },
  rev: { borderTopWidth: 1, borderTopColor: LINE, paddingVertical: 10, marginTop: 8 },
  revH: { fontSize: 14, fontWeight: '800', color: INK },
  revB: { fontSize: 13, color: INK, marginTop: 3, lineHeight: 19 },
  revA: { fontSize: 12, color: MUTED, marginTop: 4 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: LINE },
});
