import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Linking, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VIDEO_THUMBS } from '../../data/images';
import { useCart } from '../../lib/cart';
import { PRODUCTS, VIDEOS } from '../../lib/catalog';
import { rupees } from '../../lib/money';
import { useTheme } from '../../theme/ThemeContext';

/**
 * Reel-style feed of the store's YouTube Shorts. Videos stay on YouTube (not Shopify) and are
 * matched to products in the App Manager. Theme videos come first, the rest rotate daily.
 */
export default function Videos() {
  const { start } = useLocalSearchParams<{ start?: string }>();
  const { theme } = useTheme();
  const { add } = useCart();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [playing, setPlaying] = useState<string | null>(null);
  const themeIds = new Set(theme.categories.flatMap((c) => c.items));
  const list = useMemo(() => {
    const ok = VIDEOS.filter((v) => v.products.some((p) => PRODUCTS[p]));
    const day = Math.floor(Date.now() / 86400000);
    const front = ok.filter((v) => v.products.some((p) => themeIds.has(p)));
    const rest = ok.filter((v) => !front.includes(v));
    const rot = rest.map((_, i) => rest[(i + day) % rest.length]);
    const all = [...front, ...rot];
    const i = all.findIndex((v) => v.id === start);
    return i > 0 ? [...all.slice(i), ...all.slice(0, i)] : all;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, theme.id]);
  const h = height - insets.top - 60;
  const w = Math.min(width, 520);
  return (
    <FlatList
      style={{ backgroundColor: '#000' }}
      data={list}
      pagingEnabled
      snapToInterval={h}
      decelerationRate="fast"
      keyExtractor={(v) => v.id}
      contentContainerStyle={{ paddingTop: insets.top }}
      renderItem={({ item: v }) => {
        const p = PRODUCTS[v.products.find((x) => PRODUCTS[x])!];
        return (
          <View style={{ height: h, width: w, alignSelf: 'center' }}>
            {playing === v.id && Platform.OS === 'web' ? (
              // eslint-disable-next-line react/no-unknown-property
              <iframe title={v.title} src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0`} style={{ width: '100%', height: '100%', border: 0 }} allow="autoplay; encrypted-media" />
            ) : (
              <Pressable style={{ flex: 1 }} onPress={() => (Platform.OS === 'web' ? setPlaying(v.id) : Linking.openURL(`https://www.youtube.com/shorts/${v.id}`))} accessibilityLabel={`Play video: ${p.title}`}>
                <Image source={VIDEO_THUMBS[v.thumb] ?? p.images[0]} style={{ flex: 1 }} contentFit="cover" />
                <View style={st.play}><Text style={st.playT}>▶</Text></View>
              </Pressable>
            )}
            <View style={st.card}>
              <Pressable style={{ flexDirection: 'row', gap: 10, flex: 1 }} onPress={() => router.push(`/product/${p.id}`)}>
                <Image source={p.images[0]} style={st.img} />
                <View style={{ flex: 1 }}>
                  <Text style={st.t} numberOfLines={2}>{p.title}</Text>
                  <Text style={st.p}>{rupees(p.price)}{p.compareAt && p.compareAt > p.price ? <Text style={st.mrp}>  {rupees(p.compareAt)}</Text> : null}</Text>
                </View>
              </Pressable>
              <Pressable onPress={() => add(p.id)} style={[st.add, { backgroundColor: theme.palette.brand }]} accessibilityRole="button">
                <Text style={[st.addT, { color: theme.on.brand }]}>Add</Text>
              </Pressable>
            </View>
          </View>
        );
      }}
    />
  );
}

const st = StyleSheet.create({
  play: { position: 'absolute', top: '42%', alignSelf: 'center', width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  playT: { color: '#fff', fontSize: 24 },
  card: { position: 'absolute', left: 12, right: 12, bottom: 14, backgroundColor: '#fff', borderRadius: 12, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  img: { width: 52, height: 52, borderRadius: 8 },
  t: { fontSize: 13, color: '#1d1a20', fontWeight: '700' },
  p: { fontSize: 14, fontWeight: '900', color: '#1d1a20', marginTop: 2 },
  mrp: { fontSize: 12, color: '#5c5560', textDecorationLine: 'line-through', fontWeight: '400' },
  add: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  addT: { fontWeight: '900', fontSize: 14 },
});
