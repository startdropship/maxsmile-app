import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import store from '../../stores/active';
import { useCart } from '../lib/cart';
import { useDelivery } from '../lib/delivery';
import { useNotifications } from '../lib/notifications';
import { useTheme } from '../theme/ThemeContext';

const LOGO = require('../../assets/logo.png');
const LOGO_W = require('../../assets/logo-w.png');

/** App header. On themed (dark) bars the white logo is used, so the logo never sits in a box. */
export function Header() {
  const { theme } = useTheme();
  const { count } = useCart();
  const { pin, place } = useDelivery();
  const { unread } = useNotifications();
  const insets = useSafeAreaInsets();
  const p = theme.palette;
  const light = theme.on.brand !== '#ffffff' && theme.id === 'default';
  return (
    <View style={{ backgroundColor: theme.id === 'default' ? '#fff' : p.brand, paddingTop: insets.top }}>
      <View style={st.top}>
        <Image source={light || theme.id === 'default' ? LOGO : LOGO_W} style={st.logo} contentFit="contain" accessibilityLabel={store.name} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Pressable onPress={() => router.push('/notifications')} style={st.cart} accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'} hitSlop={8}>
          <Text style={[st.cartT, { color: theme.id === 'default' ? '#1d1a20' : theme.on.brand }]}>Alerts</Text>
          {unread ? <View style={[st.dot, { backgroundColor: theme.id === 'default' ? p.brand : '#fff' }]}><Text style={[st.dotT, { color: theme.id === 'default' ? theme.on.brand : p.brand }]}>{unread}</Text></View> : null}
        </Pressable>
        <Pressable onPress={() => router.push('/cart')} style={st.cart} accessibilityLabel={`Cart, ${count} items`} hitSlop={8}>
          <Text style={[st.cartT, { color: theme.id === 'default' ? '#1d1a20' : theme.on.brand }]}>Cart</Text>
          {count ? (
            <View style={[st.dot, { backgroundColor: theme.id === 'default' ? p.brand : '#fff' }]}>
              <Text style={[st.dotT, { color: theme.id === 'default' ? theme.on.brand : p.brand }]}>{count}</Text>
            </View>
          ) : null}
        </Pressable>
        </View>
      </View>
      <Pressable onPress={() => router.push('/search')} style={st.search} accessibilityRole="search">
        <Text style={st.searchT}>Search for products</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/account')} style={[st.loc, { backgroundColor: p.loc }]}>
        <Text style={[st.locT, { color: theme.on.loc }]} numberOfLines={1}>
          {pin ? <>Delivering to <Text style={{ fontWeight: '800' }}>{place ? `${place} ` : ''}{pin}</Text></> : <Text style={{ fontWeight: '800' }}>Add your delivery PIN code</Text>}
        </Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8 },
  logo: { width: 132, height: 34 },
  cart: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cartT: { fontSize: 15, fontWeight: '800' },
  dot: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  dotT: { fontSize: 12, fontWeight: '800' },
  search: { marginHorizontal: 14, marginBottom: 10, backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: '#d9d2cb' },
  searchT: { color: '#5c5560', fontSize: 15 },
  loc: { paddingHorizontal: 14, paddingVertical: 9 },
  locT: { fontSize: 13 },
});
