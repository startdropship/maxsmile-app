import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { ProductCard } from '../../components/ui';
import { CATEGORIES, allProducts } from '../../lib/catalog';
import { INK } from '../../theme/contrast';
import { useTheme } from '../../theme/ThemeContext';

const SORTS = [
  { id: 'popular', label: 'Popular' },
  { id: 'low', label: 'Price: low to high' },
  { id: 'high', label: 'Price: high to low' },
  { id: 'off', label: 'Biggest discount' },
] as const;

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const cat = CATEGORIES.find((c) => c.id === id);
  const [sort, setSort] = useState<(typeof SORTS)[number]['id']>('popular');
  const list = useMemo(() => {
    const base = allProducts().filter((p) => p.category === id);
    const off = (p: (typeof base)[number]) => (p.compareAt ? 1 - p.price / p.compareAt : 0);
    if (sort === 'low') return [...base].sort((a, b) => a.price - b.price);
    if (sort === 'high') return [...base].sort((a, b) => b.price - a.price);
    if (sort === 'off') return [...base].sort((a, b) => off(b) - off(a));
    return base;
  }, [id, sort]);
  const cw = (Math.min(width, 520) - 38) / 2;
  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.bg }}>
      <Stack.Screen options={{ title: cat?.title ?? 'Category' }} />
      <FlatList
        data={list}
        numColumns={2}
        keyExtractor={(p) => p.id}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ padding: 14, gap: 10 }}
        ListHeaderComponent={
          <View style={st.sorts}>
            {SORTS.map((s) => (
              <Pressable key={s.id} onPress={() => setSort(s.id)} style={[st.sort, sort === s.id && { backgroundColor: theme.palette.brand, borderColor: theme.palette.brand }]}>
                <Text style={[st.sortT, sort === s.id && { color: theme.on.brand }]}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
        }
        ListEmptyComponent={<Text style={{ color: INK }}>No products here yet.</Text>}
        renderItem={({ item }) => <ProductCard p={item} width={cw} />}
      />
    </View>
  );
}

const st = StyleSheet.create({
  sorts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  sort: { borderWidth: 1.5, borderColor: '#cfc7c0', borderRadius: 18, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: '#fff' },
  sortT: { fontSize: 13, fontWeight: '700', color: INK },
});
