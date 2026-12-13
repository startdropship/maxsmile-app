import { Image } from 'expo-image';
import { Link } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import type { Product } from '../lib/catalog';
import { REVIEWS } from '../lib/catalog';
import { percentOff, rupees } from '../lib/money';
import { INK } from '../theme/contrast';
import { useTheme } from '../theme/ThemeContext';

export const MUTED = '#5c5560'; // 7.0:1 on white
export const LINE = '#e8e2dc';
export const GREEN = '#0b7a3e'; // 5.5:1 on white

export function SectionHead({ title, more }: { title: string; more?: string }) {
  const { theme } = useTheme();
  return (
    <View style={s.head}>
      <Text style={s.headT} accessibilityRole="header">{title}</Text>
      {more ? (
        <Link href={more as never} asChild>
          <Pressable hitSlop={8}><Text style={[s.more, { color: theme.on.brandText }]}>View all</Text></Pressable>
        </Link>
      ) : null}
    </View>
  );
}

export function Price({ p, big }: { p: Product; big?: boolean }) {
  const off = percentOff(p.price, p.compareAt);
  return (
    <View style={s.priceRow}>
      <Text style={[s.price, big && { fontSize: 24 }]}>{rupees(p.price)}</Text>
      {off ? <Text style={s.mrp}>{rupees(p.compareAt!)}</Text> : null}
      {off ? <Text style={s.off}>{off}% off</Text> : null}
    </View>
  );
}

export function Stars({ id }: { id: string }) {
  const r = REVIEWS[id];
  if (!r) return null;
  return (
    <View style={s.stars}>
      <View style={[s.starPill]}><Text style={s.starT}>{r.avg.toFixed(1)} ★</Text></View>
      <Text style={s.starN}>({r.count})</Text>
    </View>
  );
}

export function Badge({ text, style }: { text: string; style?: ViewStyle }) {
  const { theme } = useTheme();
  return (
    <View style={[s.badge, { backgroundColor: theme.palette.deal }, style]}>
      <Text style={[s.badgeT, { color: theme.on.deal }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

export function ProductCard({ p, width = 156, badge }: { p: Product; width?: number; badge?: string }) {
  return (
    <Link href={`/product/${p.id}`} asChild>
      <Pressable style={[s.card, { width }]} accessibilityLabel={`${p.title}, ${rupees(p.price)}`}>
        <View>
          <Image source={p.images[0]} style={{ width, height: width }} contentFit="cover" transition={150} />
          {badge || p.tag ? <Badge text={badge || p.tag!} style={s.cardBadge} /> : null}
        </View>
        <View style={s.cardBody}>
          <Text style={s.cardT} numberOfLines={2}>{p.title}</Text>
          <Price p={p} />
          <Stars id={p.id} />
        </View>
      </Pressable>
    </Link>
  );
}

export function ProductRow({ items, badge }: { items: Product[]; badge?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
      {items.map((p) => <ProductCard key={p.id} p={p} badge={badge} />)}
    </ScrollView>
  );
}

export function Button({ title, onPress, kind = 'primary', style }: { title: string; onPress: () => void; kind?: 'primary' | 'dark' | 'ghost'; style?: ViewStyle }) {
  const { theme } = useTheme();
  const bg = kind === 'primary' ? theme.palette.brand : kind === 'dark' ? theme.palette.strip : '#fff';
  const fg = kind === 'primary' ? theme.on.brand : kind === 'dark' ? theme.on.strip : INK;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: pressed ? 0.85 : 1 }, kind === 'ghost' && s.ghost, style]} accessibilityRole="button">
      <Text style={[s.btnT, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginTop: 22, marginBottom: 10 },
  headT: { fontSize: 18, fontWeight: '800', color: INK, flex: 1 },
  more: { fontSize: 14, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 },
  price: { fontSize: 16, fontWeight: '800', color: INK },
  mrp: { fontSize: 13, color: MUTED, textDecorationLine: 'line-through' },
  off: { fontSize: 13, fontWeight: '800', color: GREEN },
  stars: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  starPill: { backgroundColor: GREEN, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  starT: { color: '#fff', fontSize: 12, fontWeight: '800' },
  starN: { color: MUTED, fontSize: 12 },
  badge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeT: { fontSize: 11, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: LINE },
  cardBadge: { position: 'absolute', top: 8, left: 8 },
  cardBody: { padding: 8, gap: 3 },
  cardT: { fontSize: 13, color: INK, lineHeight: 18, minHeight: 36 },
  row: { paddingHorizontal: 14, gap: 10 },
  btn: { borderRadius: 10, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', flex: 1 },
  ghost: { borderWidth: 1.5, borderColor: INK },
  btnT: { fontSize: 15, fontWeight: '800' },
});
