import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LINE, MUTED } from '../components/ui';
import { useAccount } from '../lib/account';
import { useAppSettings } from '../lib/appSettings';
import { rupees } from '../lib/money';
import { INK } from '../theme/contrast';

/** Shown only when the team has set a referral reward in the App Manager. */
export default function Refer() {
  const { referralReward } = useAppSettings();
  const { name, signedIn } = useAccount();
  if (!referralReward) return <Text style={{ padding: 20, color: INK }}>Refer and earn is not running right now.</Text>;
  const amt = rupees(referralReward);
  const code = signedIn ? `${name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 8)}${referralReward}` : '';
  const msg = `Shop on the MaxSmile app and get ${amt} off your first app order${code ? ` with my code ${code}` : ''}.`;
  return (
    <ScrollView style={{ backgroundColor: '#f6f1ec' }} contentContainerStyle={{ padding: 14, gap: 12 }}>
      <View style={st.hero}>
        <Text style={st.heroS}>Invite friends to the MaxSmile app</Text>
        <Text style={st.heroH} accessibilityRole="header">Give {amt}, get {amt}</Text>
        <Text style={st.heroS}>Your friend gets {amt} off their first app order. You get {amt} as points when it is delivered.</Text>
        {code ? <Text style={st.code}>Your code: {code}</Text> : <Text style={st.heroS}>Sign in to get your code.</Text>}
        <Pressable style={st.wa} onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`)} accessibilityRole="button"><Text style={st.waT}>Invite on WhatsApp</Text></Pressable>
      </View>
      <View style={st.card}>
        <Text style={st.h}>How it works</Text>
        {['Share your code on WhatsApp or anywhere', `Your friend orders in the app and gets ${amt} off`, `You earn ${amt} as points once their order is delivered`].map((t, i) => (
          <Text key={i} style={st.t}>{i + 1}. {t}</Text>
        ))}
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  hero: { backgroundColor: INK, borderRadius: 16, padding: 16, gap: 8 },
  heroH: { fontSize: 24, fontWeight: '900', color: '#fff' },
  heroS: { fontSize: 13.5, color: '#f1ece8', lineHeight: 19 },
  code: { fontSize: 15, fontWeight: '900', color: INK, backgroundColor: '#fff', borderRadius: 8, padding: 10, overflow: 'hidden' },
  wa: { backgroundColor: '#0b7a3e', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  waT: { color: '#fff', fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 14, gap: 6 },
  h: { fontSize: 16, fontWeight: '900', color: INK },
  t: { fontSize: 14, color: MUTED, lineHeight: 20 },
});
