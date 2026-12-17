import { router } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import store from '../../stores/active';
import { useAppSettings, whatsappLink } from '../lib/appSettings';
import { products } from '../lib/catalog';
import { RETURN_POLICY, TRUST } from '../lib/policy';
import { checkQuestion, QA } from '../lib/qa';
import { INK } from '../theme/contrast';
import { useTheme } from '../theme/ThemeContext';
import { GREEN, LINE, MUTED, ProductRow, SectionHead } from './ui';

export function TrustBox() {
  return (
    <View style={st.box} accessibilityLabel="Shop with confidence">
      <Text style={st.h}>Shop with confidence</Text>
      <View style={st.grid}>
        {TRUST.map((t) => (
          <View key={t.title} style={st.cell}>
            <Text style={st.cellT}>{t.title}</Text>
            <Text style={st.cellS}>{t.sub}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function ReturnPolicyBox() {
  return (
    <View style={st.box}>
      <Text style={st.h}>5-day replacement</Text>
      <Text style={st.body}>{RETURN_POLICY.short}</Text>
      <Pressable onPress={() => router.push('/return-policy')} accessibilityRole="link" hitSlop={6}>
        <Text style={st.link}>Read the full policy</Text>
      </Pressable>
    </View>
  );
}

/** Published answers come from the product metafield custom.qa; preview builds start with none. */
export function QABox({ productId, answers = [] }: { productId: string; answers?: QA[] }) {
  const { whatsapp } = useAppSettings();
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const ask = () => {
    const err = checkQuestion(q);
    if (err) return setMsg({ ok: false, t: err });
    // Live app: POST to the App Manager server /api/qa (rate limited, checked) with productId.
    setQ('');
    setMsg({ ok: true, t: 'Thanks. We answer most questions within a day, and the answer shows here.' });
  };
  return (
    <View style={st.box}>
      <Text style={st.h}>Questions and answers</Text>
      {answers.length ? answers.map((a, i) => (
        <View key={i} style={st.qa}>
          <Text style={st.qaQ}>Q: {a.q}</Text>
          <Text style={st.body}>A: {a.a}</Text>
          <Text style={st.cellS}>Answered by {a.by}</Text>
        </View>
      )) : <Text style={st.body}>No questions yet. Ask one and we'll answer it here.</Text>}
      <View style={st.row}>
        <TextInput value={q} onChangeText={setQ} placeholder="Ask about this product" placeholderTextColor={MUTED} style={st.in} maxLength={300} accessibilityLabel={`Ask a question about product ${productId}`} />
        <Pressable onPress={ask} style={st.btn} accessibilityRole="button"><Text style={st.btnT}>Ask</Text></Pressable>
      </View>
      {msg ? <Text style={[st.cellS, { color: msg.ok ? GREEN : '#b3000c', fontWeight: '700' }]}>{msg.t}</Text> : null}
      {whatsapp ? (
        <Pressable onPress={() => Linking.openURL(whatsappLink(whatsapp, `Hi ${store.name}, I have a question about a product.`))} style={st.wa} accessibilityRole="button">
          <Text style={st.waT}>Chat on WhatsApp</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One row per theme category group, so a Diwali or winter product page shows matching picks. */
export function ThemePicks({ exclude }: { exclude?: string }) {
  const { theme } = useTheme();
  const [sel, setSel] = useState(0);
  if (!theme.categories.length) return null;
  const g = theme.categories[Math.min(sel, theme.categories.length - 1)];
  return (
    <View>
      <SectionHead title={theme.gridTitle ?? 'Picked for you'} />
      {theme.categories.length > 1 ? (
        <View style={st.chips}>
          {theme.categories.map((c, i) => (
            <Pressable key={c.title} onPress={() => setSel(i)} style={[st.chip, i === sel && { backgroundColor: INK, borderColor: INK }]} accessibilityState={{ selected: i === sel }}>
              <Text style={[st.chipT, i === sel && { color: '#fff' }]}>{c.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <ProductRow items={products(g.items.filter((x) => x !== exclude))} badge={theme.badge} />
    </View>
  );
}

const st = StyleSheet.create({
  box: { marginHorizontal: 14, marginTop: 14, borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 12, gap: 6, backgroundColor: '#fff' },
  h: { fontSize: 15, fontWeight: '900', color: INK },
  body: { fontSize: 13, color: INK, lineHeight: 19 },
  link: { fontSize: 13, fontWeight: '800', color: INK, textDecorationLine: 'underline' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48%', backgroundColor: '#f6f1ec', borderRadius: 10, padding: 10 },
  cellT: { fontSize: 13, fontWeight: '800', color: INK },
  cellS: { fontSize: 12, color: MUTED, lineHeight: 16, marginTop: 2 },
  qa: { borderTopWidth: 1, borderTopColor: LINE, paddingTop: 8, gap: 2 },
  qaQ: { fontSize: 13.5, fontWeight: '800', color: INK },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
  in: { flex: 1, borderWidth: 1, borderColor: '#bdb5ae', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: INK },
  btn: { backgroundColor: INK, borderRadius: 8, paddingHorizontal: 18, justifyContent: 'center' },
  btnT: { color: '#fff', fontWeight: '800' },
  wa: { backgroundColor: '#0b7a3e', borderRadius: 10, paddingVertical: 11, alignItems: 'center', marginTop: 4 },
  waT: { color: '#fff', fontWeight: '800', fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, marginBottom: 6 },
  chip: { borderWidth: 1.5, borderColor: '#d6d0d8', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#fff' },
  chipT: { fontSize: 13, fontWeight: '600', color: INK },
});
