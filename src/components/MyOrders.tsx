import { Chevron } from './Glyph';
import { demoState } from '../lib/orderDemo';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { setAccount } from '../lib/account';
import { signIn, signOut } from '../lib/customerAuth';
import { fetchOrders, type Order, type OrdersData } from '../lib/customerOrders';
import * as MS from '../lib/msAuth';
import OrderDetail from './OrderDetail';
import SignInPanel from './SignInPanel';

/** The store's own sign-in (WhatsApp code or Google) when its server is set; else Shopify's. */
const OWN = MS.msAuthEnabled();

type Phase = 'checking' | 'signedOut' | 'signingIn' | 'ready' | 'failed';

/**
 * The shopper's orders, drawn by the app itself. Sign-in is Shopify's one-time email code in a
 * sign-in sheet that closes by itself and comes back here; nothing opens in the browser.
 */
export default function MyOrders({ bottom = 0, onBuyAgain, openId, onHelp, inAccount }: { bottom?: number; onBuyAgain?: (handle: string) => void; openId?: string; onHelp?: (orderId: string) => void; inAccount?: boolean }) {
  const [open, setOpen] = useState<Order | null>(null);
  const opened = useRef('');
  const [phase, setPhase] = useState<Phase>('checking');
  const [data, setData] = useState<OrdersData | null>(null);
  const [note, setNote] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const load = useCallback(async () => {
    const r = demoState.data ? ({ ok: true, data: demoState.data } as const) : OWN ? await MS.fetchOrders() : await fetchOrders();
    if (!alive.current) return;
    if (r.ok) {
      setData(r.data);
      setPhase('ready');
      setAccount({ signedIn: true, name: r.data.name, orders: r.data });
    } else if (r.reason === 'signedOut') {
      setData(null);
      setPhase('signedOut');
      setAccount({ signedIn: false, name: '', points: 0, pending: 0, history: [], orders: null });
    } else {
      setOffline(r.reason === 'offline');
      setPhase((p) => (p === 'ready' ? p : 'failed'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Opened from one order on the Orders tab: show that order's details once the list is in.
  useEffect(() => {
    if (!openId || !data || opened.current === openId) return;
    opened.current = openId;
    const hit = data.orders.find((x) => x.id === openId);
    // wait for the account sheet to finish sliding in, or Android can draw the details behind it
    if (hit) {
      const t = setTimeout(() => alive.current && setOpen(hit), 450);
      return () => clearTimeout(t);
    }
  }, [openId, data]);

  const onSignIn = useCallback(async () => {
    setNote('');
    setPhase('signingIn');
    const r = await signIn();
    if (!alive.current) return;
    if (r.ok) {
      setPhase('checking');
      await load();
    } else {
      setPhase('signedOut');
      if (r.reason === 'failed') setNote("Sign-in didn't finish. Please try again.");
    }
  }, [load]);

  const onSignOut = useCallback(async () => {
    if (OWN) await MS.signOut();
    else await signOut();
    setAccount({ signedIn: false, name: '', points: 0, pending: 0, history: [], orders: null });
    setData(null);
    setPhase('signedOut');
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    if (alive.current) setRefreshing(false);
  }, [load]);

  if (phase === 'checking') {
    return (
      <View style={[s.list, { paddingTop: 16 }]} accessibilityLabel="Loading your orders">
        {[0, 1].map((i) => (
          <View key={i} style={[s.card, { gap: 10 }]}>
            <View style={[s.sk, { width: '45%', height: 16 }]} />
            <View style={[s.sk, { width: '30%', height: 12 }]} />
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
              <View style={[s.sk, { width: 56, height: 56, borderRadius: 10 }]} />
              <View style={{ flex: 1, gap: 8, justifyContent: 'center' }}>
                <View style={[s.sk, { width: '80%', height: 13 }]} />
                <View style={[s.sk, { width: '25%', height: 12 }]} />
              </View>
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (phase === 'signingIn') {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#ca0914" />
        {phase === 'signingIn' ? <Text style={s.muted}>Finish signing in, then you come straight back here.</Text> : null}
      </View>
    );
  }

  if (phase === 'signedOut' && OWN) {
    return (
      <SignInPanel
        onDone={() => {
          setPhase('checking');
          load();
        }}
      />
    );
  }

  if (phase === 'signedOut') {
    return (
      <View style={s.center}>
        <Text style={s.h}>See all your orders</Text>
        <Text style={s.p}>Sign in with the email you gave at checkout. We send a one-time code to that email. No password, and you stay in the app.</Text>
        <Pressable style={s.btn} onPress={onSignIn} accessibilityRole="button">
          <Text style={s.btnT}>Sign in with email code</Text>
        </Pressable>
        {note ? <Text style={s.err}>{note}</Text> : null}
      </View>
    );
  }

  if (phase === 'failed' && !data) {
    return (
      <View style={s.center}>
        <Text style={s.h}>Your orders didn't load</Text>
        <Text style={s.p}>{offline ? 'Check your internet and try again.' : "The store didn't answer just now. Please try again in a minute."}</Text>
        <Pressable style={s.btn} onPress={() => (setPhase('checking'), load())} accessibilityRole="button">
          <Text style={s.btnT}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const d = data!;
  return (
    <>
    <FlatList
      data={d.orders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={[s.list, { paddingBottom: 24 + bottom }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#ca0914" colors={['#ca0914']} />}
      ListHeaderComponent={
        <View style={s.who}>
          <View style={{ flex: 1 }}>
            <Text style={s.whoN} numberOfLines={1}>
              {d.name ? `Hi ${d.name.split(' ')[0]}` : 'Your orders'}
            </Text>
            {d.email ? (
              <Text style={s.muted} numberOfLines={1}>
                {d.email}
              </Text>
            ) : null}
          </View>
          {inAccount ? null : (
            <Pressable onPress={onSignOut} hitSlop={10} accessibilityRole="button">
              <Text style={s.link}>Sign out</Text>
            </Pressable>
          )}
        </View>
      }
      ListEmptyComponent={
        <View style={s.empty}>
          <Text style={s.h}>{OWN ? 'No orders on this account yet' : 'No orders on this email yet'}</Text>
          <Text style={s.p}>
            {OWN ? 'If you ordered with another number or email, sign out and sign in with that one.' : 'If you ordered with another email, sign out and sign in with that one.'}
          </Text>
        </View>
      }
      renderItem={({ item }) => <OrderCard o={item} onOpen={() => setOpen(item)} />}
    />
    <OrderDetail
      order={open}
      buyer={d.name}
      onClose={() => setOpen(null)}
      onHelp={
        onHelp
          ? (id) => {
              setOpen(null);
              onHelp(id);
            }
          : undefined
      }
      onBuyAgain={
        onBuyAgain
          ? (h) => {
              setOpen(null);
              onBuyAgain(h);
            }
          : undefined
      }
    />
    </>
  );
}

function OrderCard({ o, onOpen }: { o: Order; onOpen: () => void }) {
  const tone = o.status.tone === 'ok' ? s.ok : o.status.tone === 'bad' ? s.bad : s.wait;
  return (
    <Pressable style={({ pressed }) => [s.card, pressed && s.pressed]} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Order ${o.name}, ${o.status.label}. Open details`}>
      <View style={s.row}>
        <Text style={s.ordN}>Order {o.name}</Text>
        <Text style={[s.chip, tone]}>{o.status.label}</Text>
      </View>
      <Text style={s.muted}>
        {o.date}
        {o.total ? ` · ${o.total}` : ''}
        {o.eta && o.status.label !== 'Delivered' ? ` · Arrives by ${o.eta}` : ''}
      </Text>
      {o.items.map((it, i) => (
        <View key={i} style={s.item}>
          {it.image ? <Image source={{ uri: it.image }} style={s.img} contentFit="cover" /> : <View style={[s.img, s.imgPh]} />}
          <View style={{ flex: 1 }}>
            <Text style={s.itN} numberOfLines={2}>
              {it.name}
            </Text>
            <Text style={s.muted}>
              Qty {it.qty}
              {it.variant ? ` · ${it.variant}` : ''}
            </Text>
          </View>
        </View>
      ))}
      {!/deliver|cancel/i.test(o.status.label) && o.tracks.length ? (
        <Text style={[s.muted, { marginTop: 10 }]} numberOfLines={1}>
          {[o.tracks[0].company, o.tracks[0].number ? `tracking no. ${o.tracks[0].number}` : ''].filter(Boolean).join(', ')}
        </Text>
      ) : null}
      <View style={s.more}>
        <Text style={s.moreT}>View order details</Text>
        <Chevron size={7} color="#ca0914" />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#fff' },
  h: { fontSize: 18, fontWeight: '700', color: '#18141d', marginBottom: 8, textAlign: 'center' },
  p: { fontSize: 14.5, lineHeight: 21, color: '#5f5866', textAlign: 'center', marginBottom: 18 },
  muted: { fontSize: 13, color: '#5f5866', marginTop: 2 },
  err: { fontSize: 13.5, color: '#b3261e', marginTop: 12, textAlign: 'center' },
  btn: { backgroundColor: '#ca0914', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 14, minWidth: 240, alignItems: 'center' },
  btnT: { color: '#fff', fontWeight: '700', fontSize: 15.5 },
  link: { color: '#6b6470', fontWeight: '600', fontSize: 14 },
  list: { padding: 14, backgroundColor: '#f6f1ec', flexGrow: 1 },
  who: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 0, paddingBottom: 12 },
  whoN: { fontSize: 17, fontWeight: '700', color: '#18141d' },
  empty: { paddingTop: 48, paddingHorizontal: 20 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ordN: { fontSize: 15.5, fontWeight: '700', color: '#18141d' },
  sk: { backgroundColor: '#eee8e4', borderRadius: 6 },
  chip: { fontSize: 12, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  ok: { backgroundColor: '#e4f5ea', color: '#14532d' },
  wait: { backgroundColor: '#fff1c9', color: '#7a4b00' },
  bad: { backgroundColor: '#ffe1dc', color: '#9b1c1c' },
  item: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 },
  img: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  imgPh: { borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  itN: { fontSize: 14, color: '#18141d', fontWeight: '600' },
  track: { marginTop: 12, borderRadius: 10, borderWidth: 1, borderColor: '#ca0914', paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' },
  trackT: { color: '#ca0914', fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.85 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ece6e1' },
  moreT: { color: '#ca0914', fontWeight: '700', fontSize: 14 },
});
