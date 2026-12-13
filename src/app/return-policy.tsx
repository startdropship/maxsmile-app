import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LINE, MUTED } from '../components/ui';
import { useAppSettings, whatsappLink } from '../lib/appSettings';
import { SITE_URL } from '../lib/config';
import { RETURN_POLICY } from '../lib/policy';
import { INK } from '../theme/contrast';

export default function ReturnPolicy() {
  const { whatsapp } = useAppSettings();
  return (
    <ScrollView style={{ backgroundColor: '#f6f1ec' }} contentContainerStyle={{ padding: 14, gap: 12 }}>
      <View style={st.card}>
        <Text style={st.h} accessibilityRole="header">5-day replacement</Text>
        {RETURN_POLICY.points.map((t, i) => (
          <View key={i} style={st.li}><Text style={st.n}>{i + 1}</Text><Text style={st.t}>{t}</Text></View>
        ))}
      </View>
      <View style={st.card}>
        <Text style={st.h}>How to ask</Text>
        <Text style={st.t}>Open My orders, pick the order and tap Return or exchange. Add a photo of the damage or the wrong item.</Text>
        {whatsapp ? (
          <Pressable onPress={() => Linking.openURL(whatsappLink(whatsapp, 'Hi MaxSmile, I need help with a return.'))} style={st.wa} accessibilityRole="button"><Text style={st.waT}>Chat on WhatsApp</Text></Pressable>
        ) : null}
      </View>
      <Pressable onPress={() => Linking.openURL(`${SITE_URL}/policies/refund-policy`)} accessibilityRole="link">
        <Text style={st.more}>Full policy on maxsmile.in</Text>
      </Pressable>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 14, gap: 8 },
  h: { fontSize: 17, fontWeight: '900', color: INK },
  li: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  n: { width: 22, height: 22, borderRadius: 11, backgroundColor: INK, color: '#fff', textAlign: 'center', fontSize: 12, fontWeight: '800', lineHeight: 22, overflow: 'hidden' },
  t: { flex: 1, fontSize: 14, color: INK, lineHeight: 20 },
  wa: { backgroundColor: '#0b7a3e', borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  waT: { color: '#fff', fontWeight: '800' },
  more: { textAlign: 'center', fontSize: 13, color: MUTED, textDecorationLine: 'underline' },
});
