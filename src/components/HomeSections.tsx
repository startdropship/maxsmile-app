import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Dimensions, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CATEGORIES, PRICE_TIERS, PRODUCTS, VIDEOS, product, products } from '../lib/catalog';
import { rupees } from '../lib/money';
import { FIRST_APP_ORDER_OFF, FREE_SHIPPING_FROM, PAYMENT_OFFERS } from '../lib/offers';
import { VIDEO_THUMBS } from '../data/images';
import { INK } from '../theme/contrast';
import { useTheme } from '../theme/ThemeContext';
import { LINE, MUTED, ProductRow, SectionHead } from './ui';

const W = Math.min(Dimensions.get('window').width, 520);

/**
 * Home section ids. The live app reads their order from the App Manager metaobject
 * `home_layout`, so the team can reorder sections without an app update.
 */
export const HOME_SECTIONS = [
  'hero', 'app_offer', 'category_grid', 'offer_strip', 'theme_categories', 'price_tiers',
  'best_sellers', 'banner_split', 'category_rows', 'video_row', 'banner_wide', 'new_arrivals', 'recently_viewed',
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

export function Hero() {
  const { theme } = useTheme();
  const p = theme.palette;
  const slides = [
    { title: theme.hero ?? 'Smart buys for every home', sub: theme.strip ?? `Free delivery on orders of ${rupees(FREE_SHIPPING_FROM)} and above`, img: theme.categories[0]?.items[0] ?? 'roomheater', bg: p.brand, fg: theme.on.brand },
    { title: 'Buy 2, get 15% off', sub: 'Applied in your cart automatically', img: 'juicer', bg: p.strip, fg: theme.on.strip },
    { title: 'Buy 3, get 1 free', sub: 'Add 4 items and the cheapest is on us', img: 'cookpot', bg: p.brandDark, fg: theme.on.brandDark },
  ];
  const [i, setI] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setI(Math.round(e.nativeEvent.contentOffset.x / (W - 28)));
  return (
    <View>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} contentContainerStyle={{ paddingHorizontal: 14 }} snapToInterval={W - 28} decelerationRate="fast">
        {slides.map((sl, k) => (
          <View key={k} style={[h.slide, { width: W - 28, backgroundColor: sl.bg }]}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[h.slideT, { color: sl.fg }]}>{sl.title}</Text>
              <Text style={[h.slideS, { color: sl.fg }]}>{sl.sub}</Text>
              <View style={[h.cta, { borderColor: sl.fg }]}><Text style={[h.ctaT, { color: sl.fg }]}>Shop now</Text></View>
            </View>
            {PRODUCTS[sl.img] ? <Image source={PRODUCTS[sl.img].images[0]} style={h.slideImg} contentFit="cover" /> : null}
          </View>
        ))}
      </ScrollView>
      <View style={h.dots}>
        {slides.map((_, k) => <View key={k} style={[h.dot, { backgroundColor: k === i ? INK : '#c9c1ba', width: k === i ? 18 : 6 }]} />)}
      </View>
    </View>
  );
}

export function AppOffer() {
  const { theme } = useTheme();
  return (
    <View style={[h.appOffer, { backgroundColor: theme.palette.soft, borderColor: theme.palette.brand }]}>
      <Text style={[h.appOfferT, { color: theme.on.brandText }]}>{rupees(FIRST_APP_ORDER_OFF)} off your first app order</Text>
      <Text style={h.appOfferS}>In the app only. Applied at checkout.</Text>
    </View>
  );
}

export function CategoryGrid() {
  return (
    <View>
      <SectionHead title="Shop by category" more="/categories" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14 }}>
        <View style={h.grid}>
          {CATEGORIES.map((c) => (
            <Pressable key={c.id} style={h.cat} onPress={() => router.push(`/category/${c.id}`)} accessibilityLabel={c.title}>
              {PRODUCTS[c.image] ? <Image source={PRODUCTS[c.image].images[0]} style={h.catImg} contentFit="cover" /> : null}
              <Text style={h.catT} numberOfLines={2}>{c.title}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

export function OfferStrip() {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={h.offers}>
      {PAYMENT_OFFERS.filter((o) => o.off).map((o) => (
        <View key={o.id} style={h.offer}>
          <Text style={h.offerT}>{rupees(o.off)} off</Text>
          <Text style={h.offerS}>with {o.name}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

export function ThemeCategories() {
  const { theme } = useTheme();
  if (!theme.categories.length) return null;
  return (
    <View style={{ backgroundColor: theme.palette.soft, paddingBottom: 14, marginTop: 18 }}>
      <SectionHead title={theme.focusTitle ?? theme.gridTitle ?? 'Picked for you'} />
      {theme.categories.map((c) => (
        <View key={c.title}>
          <Text style={[h.subHead, { color: theme.on.brandText }]}>{c.title}</Text>
          <ProductRow items={products(c.items)} badge={theme.badge} />
        </View>
      ))}
    </View>
  );
}

export function PriceTiers() {
  const { theme } = useTheme();
  const [sel, setSel] = useState(0);
  const tier = PRICE_TIERS[sel];
  return (
    <View>
      <SectionHead title="Shop by price" />
      <View style={h.tiers}>
        {PRICE_TIERS.map((t, k) => (
          <Pressable key={t.max} onPress={() => setSel(k)} style={[h.tier, k === sel && { backgroundColor: theme.palette.brand, borderColor: theme.palette.brand }]} accessibilityState={{ selected: k === sel }}>
            <Text style={[h.tierT, k === sel && { color: theme.on.brand }]}>Under {rupees(t.max)}</Text>
          </Pressable>
        ))}
      </View>
      <ProductRow items={products(tier.items)} />
    </View>
  );
}

export function CategoryRows() {
  return (
    <>
      {CATEGORIES.filter((c) => c.items.length >= 3).map((c) => (
        <View key={c.id}>
          <SectionHead title={c.title} more={`/category/${c.id}`} />
          <ProductRow items={products(c.items)} />
        </View>
      ))}
    </>
  );
}

export function SplitBanner() {
  const { theme } = useTheme();
  const a = product('bbq') ?? Object.values(PRODUCTS)[0];
  const b = product('juicer') ?? Object.values(PRODUCTS)[1];
  return (
    <View style={h.split}>
      {[a, b].map((p, k) => (
        <Pressable key={p.id} style={[h.splitCard, { backgroundColor: k ? theme.palette.strip : theme.palette.brandDark }]} onPress={() => router.push(`/product/${p.id}`)}>
          <Image source={p.images[0]} style={h.splitImg} contentFit="cover" />
          <Text style={[h.splitT, { color: k ? theme.on.strip : theme.on.brandDark }]} numberOfLines={2}>{p.title}</Text>
          <Text style={[h.splitP, { color: k ? theme.on.strip : theme.on.brandDark }]}>From {rupees(p.price)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function WideBanner() {
  const { theme } = useTheme();
  return (
    <Pressable style={[h.wide, { backgroundColor: theme.palette.gold }]} onPress={() => router.push('/categories')}>
      <Text style={[h.wideT, { color: theme.on.gold }]}>Free delivery on orders of {rupees(FREE_SHIPPING_FROM)} and above</Text>
      <Text style={[h.wideS, { color: theme.on.gold }]}>Prepaid orders ship the next working day</Text>
    </Pressable>
  );
}

export function VideoRow() {
  const list = VIDEOS.filter((v) => v.products.some((id) => PRODUCTS[id]));
  if (!list.length) return null;
  return (
    <View>
      <SectionHead title="Shop videos" more="/videos" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}>
        {list.map((v) => (
          <Pressable key={v.id} style={h.vid} onPress={() => router.push(`/videos?start=${v.id}`)} accessibilityLabel={`Play video: ${v.title}`}>
            <Image source={VIDEO_THUMBS[v.thumb] ?? PRODUCTS[v.products[0]].images[0]} style={h.vidImg} contentFit="cover" />
            <View style={h.play}><Text style={h.playT}>▶</Text></View>
            <Text style={h.vidT} numberOfLines={1}>{PRODUCTS[v.products[0]].title}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const h = StyleSheet.create({
  slide: { height: 170, borderRadius: 14, flexDirection: 'row', alignItems: 'center', padding: 16, overflow: 'hidden', marginRight: 0 },
  slideT: { fontSize: 22, fontWeight: '900', lineHeight: 27 },
  slideS: { fontSize: 13, marginTop: 6, lineHeight: 18 },
  slideImg: { width: 118, height: 138, borderRadius: 10 },
  cta: { marginTop: 12, borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 5, alignSelf: 'flex-start' },
  ctaT: { fontSize: 13, fontWeight: '800' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 8 },
  dot: { height: 6, borderRadius: 3 },
  appOffer: { margin: 14, marginBottom: 0, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', padding: 12 },
  appOfferT: { fontSize: 16, fontWeight: '900' },
  appOfferS: { fontSize: 13, color: MUTED, marginTop: 2 },
  grid: { flexDirection: 'column', flexWrap: 'wrap', height: 232, gap: 10, columnGap: 12 },
  cat: { width: 78, alignItems: 'center' },
  catImg: { width: 66, height: 66, borderRadius: 33, backgroundColor: '#fff' },
  catT: { fontSize: 12, textAlign: 'center', color: INK, marginTop: 4, fontWeight: '600', lineHeight: 15 },
  offers: { paddingHorizontal: 14, gap: 8, marginTop: 18 },
  offer: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: LINE, paddingHorizontal: 12, paddingVertical: 8 },
  offerT: { fontSize: 15, fontWeight: '900', color: INK },
  offerS: { fontSize: 12, color: MUTED },
  subHead: { fontSize: 15, fontWeight: '800', paddingHorizontal: 14, marginTop: 6, marginBottom: 8 },
  tiers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, marginBottom: 12 },
  tier: { borderWidth: 1.5, borderColor: '#cfc7c0', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#fff' },
  tierT: { fontSize: 13, fontWeight: '800', color: INK },
  split: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, marginTop: 22 },
  splitCard: { flex: 1, borderRadius: 14, padding: 10, overflow: 'hidden' },
  splitImg: { width: '100%', aspectRatio: 1, borderRadius: 10 },
  splitT: { fontSize: 14, fontWeight: '800', marginTop: 8, lineHeight: 18 },
  splitP: { fontSize: 13, marginTop: 2 },
  wide: { marginHorizontal: 14, marginTop: 22, borderRadius: 14, padding: 16 },
  wideT: { fontSize: 17, fontWeight: '900' },
  wideS: { fontSize: 13, marginTop: 4 },
  vid: { width: 130 },
  vidImg: { width: 130, height: 210, borderRadius: 12 },
  play: { position: 'absolute', top: 80, left: 45, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  playT: { color: '#fff', fontSize: 16 },
  vidT: { fontSize: 12, color: INK, marginTop: 5, fontWeight: '600' },
});
