import React, { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { MUTED, ProductCard } from '../components/ui';
import { search } from '../lib/catalog';
import { INK } from '../theme/contrast';

export default function Search() {
  const [q, setQ] = useState('');
  const { width } = useWindowDimensions();
  const results = search(q);
  const cw = (Math.min(width, 520) - 38) / 2;
  return (
    <View style={{ flex: 1, backgroundColor: '#f6f1ec' }}>
      <TextInput autoFocus value={q} onChangeText={setQ} placeholder="Search for products" placeholderTextColor={MUTED} style={st.in} accessibilityLabel="Search" returnKeyType="search" />
      <FlatList
        data={results}
        numColumns={2}
        keyExtractor={(p) => p.id}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ padding: 14, gap: 10 }}
        ListEmptyComponent={q ? <Text style={st.none}>No products match "{q}"</Text> : undefined}
        renderItem={({ item }) => <ProductCard p={item} width={cw} />}
      />
    </View>
  );
}

const st = StyleSheet.create({
  in: { margin: 14, marginBottom: 0, backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#bdb5ae', paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: INK },
  none: { fontSize: 14, color: INK },
});
