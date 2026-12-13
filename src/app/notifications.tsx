import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { GREEN, LINE, MUTED } from '../components/ui';
import { markAllRead, PREFS, setPref, useNotifications } from '../lib/notifications';
import { INK } from '../theme/contrast';

export default function Notifications() {
  const { prefs, inbox } = useNotifications();
  useEffect(() => { markAllRead(); }, []);
  return (
    <ScrollView style={{ backgroundColor: '#f6f1ec' }} contentContainerStyle={{ padding: 14, gap: 12 }}>
      <View style={st.card}>
        <Text style={st.h} accessibilityRole="header">Inbox</Text>
        {inbox.length ? inbox.map((n) => (
          <Pressable key={n.id} style={st.item} onPress={() => n.link && router.push(n.link as never)} disabled={!n.link}>
            <Text style={st.t}>{n.title}</Text>
            <Text style={st.b}>{n.body}</Text>
            <Text style={st.at}>{n.at}</Text>
          </Pressable>
        )) : <Text style={st.b}>Nothing yet. Order updates and offers will show here.</Text>}
      </View>
      <View style={st.card}>
        <Text style={st.h}>What we send you</Text>
        {PREFS.map((p) => (
          <View key={p.id} style={st.pref}>
            <View style={{ flex: 1 }}>
              <Text style={st.t}>{p.title}</Text>
              <Text style={st.b}>{'locked' in p && p.locked ? `${p.sub}. Always on.` : p.sub}</Text>
            </View>
            <Switch value={prefs[p.id]} onValueChange={(v) => setPref(p.id, v)} disabled={'locked' in p && !!p.locked} trackColor={{ true: GREEN, false: '#c9c1ba' }} thumbColor="#fff" accessibilityLabel={p.title} />
          </View>
        ))}
        <Text style={st.at}>We send at most 2 offer messages a day, and none between 10 PM and 8 AM.</Text>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 14, gap: 10 },
  h: { fontSize: 17, fontWeight: '900', color: INK },
  item: { borderTopWidth: 1, borderTopColor: LINE, paddingTop: 10, gap: 2 },
  pref: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: LINE, paddingTop: 10 },
  t: { fontSize: 14, fontWeight: '800', color: INK },
  b: { fontSize: 13, color: MUTED, lineHeight: 18 },
  at: { fontSize: 12, color: MUTED },
});
