import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES, PRODUCTS } from '../../lib/catalog';
import { INK } from '../../theme/contrast';
import { LINE, MUTED } from '../../components/ui';

export default function Categories() {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      style={{ backgroundColor: '#f6f1ec' }}
      contentContainerStyle={{ padding: 14, paddingTop: insets.top + 14, gap: 10 }}
      ListHeaderComponent={<Text style={st.title} accessibilityRole="header">All categories</Text>}
      data={CATEGORIES}
      numColumns={2}
      columnWrapperStyle={{ gap: 10 }}
      keyExtractor={(c) => c.id}
      renderItem={({ item: c }) => (
        <Pressable style={st.card} onPress={() => router.push(`/category/${c.id}`)} accessibilityLabel={c.title}>
          {PRODUCTS[c.image] ? <Image source={PRODUCTS[c.image].images[0]} style={st.img} contentFit="cover" /> : <View style={st.img} />}
          <Text style={st.t} numberOfLines={2}>{c.title}</Text>
          <Text style={st.n}>{c.count.toLocaleString('en-IN')} products</Text>
        </Pressable>
      )}
    />
  );
}

const st = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '900', color: INK, marginBottom: 4 },
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: LINE, padding: 10 },
  img: { width: '100%', aspectRatio: 1.3, borderRadius: 8, backgroundColor: '#eee' },
  t: { fontSize: 14, fontWeight: '800', color: INK, marginTop: 8 },
  n: { fontSize: 12, color: MUTED, marginTop: 2 },
});
