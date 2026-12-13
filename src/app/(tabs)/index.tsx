import React from 'react';
import { ScrollView, View } from 'react-native';
import { Header } from '../../components/Header';
import {
  AppOffer, CategoryGrid, CategoryRows, HOME_SECTIONS, HomeSection, Hero, OfferStrip, PriceTiers,
  SplitBanner, ThemeCategories, VideoRow, WideBanner,
} from '../../components/HomeSections';
import { ProductRow, SectionHead } from '../../components/ui';
import { bestSellers, newArrivals, products } from '../../lib/catalog';
import { useRecent } from '../../lib/recent';
import { useTheme } from '../../theme/ThemeContext';

export default function Home() {
  const { theme } = useTheme();
  const recent = useRecent();
  const render = (id: HomeSection) => {
    switch (id) {
      case 'hero': return <View style={{ marginTop: 12 }}><Hero /></View>;
      case 'app_offer': return <AppOffer />;
      case 'category_grid': return <CategoryGrid />;
      case 'offer_strip': return <OfferStrip />;
      case 'theme_categories': return <ThemeCategories />;
      case 'price_tiers': return <PriceTiers />;
      case 'best_sellers': return <><SectionHead title="Best sellers" /><ProductRow items={bestSellers()} /></>;
      case 'banner_split': return <SplitBanner />;
      case 'category_rows': return <CategoryRows />;
      case 'video_row': return <VideoRow />;
      case 'banner_wide': return <WideBanner />;
      case 'new_arrivals': return <><SectionHead title="New arrivals" /><ProductRow items={newArrivals()} /></>;
      case 'recently_viewed': return recent.length ? <><SectionHead title="Recently viewed" /><ProductRow items={products(recent)} /></> : null;
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: theme.palette.bg }}>
      <Header />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {HOME_SECTIONS.map((id) => <React.Fragment key={id}>{render(id)}</React.Fragment>)}
      </ScrollView>
    </View>
  );
}
