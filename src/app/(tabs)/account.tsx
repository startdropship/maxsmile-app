import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, GREEN, LINE, MUTED } from '../../components/ui';
import { useAccount } from '../../lib/account';
import { useAppSettings } from '../../lib/appSettings';
import { useDelivery } from '../../lib/delivery';
import { EDD_TEXT } from '../../lib/edd';
import { INK } from '../../theme/contrast';

export default function Account() {
  const insets = useSafeAreaInsets();
  const { signedIn, name } = useAccount();
  const { referralReward } = useAppSettings();
  const { pin, place, setPin } = useDelivery();
  const [val, setVal] = useState(pin);
  const [msg, setMsg] = useState('');
  const rows = [
    { t: 'My orders', go: '/account' },
    { t: 'MaxSmile points', go: '/points' },
    { t: 'Returns and replacement', go: '/return-policy' },
    { t: 'Notifications', go: '/notifications' },
    ...(referralReward ? [{ t: 'Refer and earn', go: '/refer' }] : []),
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingTop: insets.top + 14, gap: 12 }} style={{ backgroundColor: '#f6f1ec' }}>
      <Text style={st.title} accessibilityRole="header">{signedIn ? `Hi ${name}` : 'Account'}</Text>
      {!signedIn ? (
        <View style={st.card}>
          <Text style={st.h}>Sign in with your mobile number</Text>
          <Text style={st.sub}>We send a one-time code. Your orders and points follow you.</Text>
          <Button title="Continue" onPress={() => setMsg('Sign-in opens once the store connection is set up.')} style={{ flex: 0, marginTop: 8 }} />
          {msg ? <Text style={st.sub}>{msg}</Text> : null}
        </View>
      ) : null}
      <View style={st.card}>
        <Text style={st.h}>Delivery PIN code</Text>
        <Text style={st.sub}>{pin ? `Now: ${place} ${pin}` : 'Add your PIN code to see delivery dates.'}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <TextInput value={val} onChangeText={(t) => setVal(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" style={st.in} accessibilityLabel="PIN code" />
          <Pressable style={st.btn} onPress={async () => setMsg((await setPin(val)) ? 'Delivery PIN updated' : EDD_TEXT.invalid)}><Text style={st.btnT}>Save</Text></Pressable>
        </View>
      </View>
      {rows.map((r) => (
        <Pressable key={r.t} style={st.row} onPress={() => router.push(r.go as never)}>
          <Text style={st.rowT}>{r.t}</Text>
          <Text style={st.rowT}>›</Text>
        </Pressable>
      ))}
      <Text style={[st.sub, { color: GREEN, textAlign: 'center' }]}>Secure payments · Genuine products · Easy returns</Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '900', color: INK },
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 12, gap: 4 },
  h: { fontSize: 15, fontWeight: '900', color: INK },
  sub: { fontSize: 13, color: MUTED },
  in: { flex: 1, borderWidth: 1, borderColor: '#bdb5ae', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: INK },
  btn: { backgroundColor: INK, borderRadius: 8, paddingHorizontal: 18, justifyContent: 'center' },
  btnT: { color: '#fff', fontWeight: '800' },
  row: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 14, flexDirection: 'row', justifyContent: 'space-between' },
  rowT: { fontSize: 15, fontWeight: '700', color: INK },
});
