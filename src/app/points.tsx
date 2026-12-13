import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LINE, MUTED } from '../components/ui';
import { useAccount } from '../lib/account';
import { rupees } from '../lib/money';
import { POINTS, pointsValue } from '../lib/points';
import { INK } from '../theme/contrast';
import { useTheme } from '../theme/ThemeContext';

export default function Points() {
  const { theme } = useTheme();
  const { points, signedIn } = useAccount();
  const ways = [
    `1 point for every ${rupees(POINTS.rupeesPerPoint)} you pay`,
    `${POINTS.signupBonus.toLocaleString('en-IN')} bonus points when you join`,
    `${POINTS.firstAppOrderBonus} extra points on your first app order`,
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
      <View style={[st.hero, { backgroundColor: theme.palette.brand }]}>
        <Text style={[st.heroN, { color: theme.on.brand }]}>{signedIn ? points.toLocaleString('en-IN') : '0'} points</Text>
        <Text style={[st.heroS, { color: theme.on.brand }]}>Worth {rupees(pointsValue(signedIn ? points : 0))}. 1,000 points = {rupees(pointsValue(1000))}.</Text>
      </View>
      <View style={st.card}>
        <Text style={st.h}>How to earn</Text>
        {ways.map((w) => <Text key={w} style={st.l}>{w}</Text>)}
      </View>
      <View style={st.card}>
        <Text style={st.h}>How to use</Text>
        <Text style={st.l}>Turn on "Use MaxSmile points" in your cart.</Text>
        <Text style={st.l}>Points can pay up to {POINTS.maxRedeemPercent}% of an order of {rupees(POINTS.minOrderToRedeem)} or more.</Text>
        <Text style={st.l}>Points unlock {POINTS.unlockDaysAfterDelivery} days after delivery and last {POINTS.expiryMonths} months.</Text>
      </View>
      {!signedIn ? <Text style={st.note}>Sign in to see your balance and history.</Text> : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  hero: { borderRadius: 14, padding: 18 },
  heroN: { fontSize: 28, fontWeight: '900' },
  heroS: { fontSize: 13, marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 12, gap: 6 },
  h: { fontSize: 15, fontWeight: '900', color: INK },
  l: { fontSize: 14, color: INK, lineHeight: 20 },
  note: { fontSize: 13, color: MUTED, textAlign: 'center' },
});
