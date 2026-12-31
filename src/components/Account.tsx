import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import store from '../../stores/active';
import { setAccount, useAccount } from '../lib/account';
import { signOut as shopifySignOut } from '../lib/customerAuth';
import * as MS from '../lib/msAuth';
import { demoState } from '../lib/orderDemo';
import { POINTS } from '../lib/points';
import ConfirmSheet, { type Confirm } from './ConfirmSheet';
import { Chevron } from './Glyph';
import { IconBox, IconChat, IconCoin, IconLogout, IconMail, IconPhone, IconPin, IconPlus, IconReturn, IconShield } from './Icons';
import MyOrders from './MyOrders';
import SignInPanel from './SignInPanel';
import Support from './Support';

const RED = '#ca0914';
const INK = '#18141d';
const SUB = '#5f5866';
const LINE = '#ece6e1';
const BG = '#f6f1ec';

export type View_ = 'home' | 'orders' | 'addresses' | 'points' | 'support';
export const TITLES: Record<View_, string> = { home: 'My account', orders: 'My orders', addresses: 'Saved addresses', points: `${store.name || 'MaxSmile'} points`, support: 'Help and support' };

export function viewOf(path: string | null): View_ {
  const p = String(path || '');
  if (p.startsWith('/addresses')) return 'addresses';
  if (p.startsWith('/points')) return 'points';
  if (p.startsWith('/support')) return 'support';
  if (p.startsWith('/profile') || p.startsWith('/account')) return 'home';
  return 'orders';
}

const fmt = (n: number) => n.toLocaleString('en-IN');
const when = (iso: string) => {
  const t = Date.parse(iso);
  return isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
const phoneOut = (p: string) => {
  const m = /^\+91(\d{5})(\d{5})$/.exec(p);
  return m ? `+91 ${m[1]} ${m[2]}` : p;
};

/**
 * The signed-in shopper's own account, drawn by the app: who they are, points, saved addresses,
 * orders, help, and Log out. Everything comes from the store's sign-in server (/api/me).
 */
const SIGN_IN_TITLE: Partial<Record<View_, string>> = {
  home: 'Sign in to your account',
  points: 'Sign in to see your points',
  addresses: 'Sign in to see your addresses',
  support: 'Sign in to get help with an order',
};

export default function Account({ view, go, bottom = 0, onBuyAgain, openId, supportOrder }: { view: View_; go: (v: View_, orderId?: string) => void; bottom?: number; onBuyAgain?: (h: string) => void; openId?: string; supportOrder?: string }) {
  const acct = useAccount();
  const [me, setMe] = useState<MS.Me | null>(null);
  const [phase, setPhase] = useState<'checking' | 'signedOut' | 'ready' | 'failed'>('checking');
  const [refreshing, setRefreshing] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const load = useCallback(async () => {
    const r = await MS.fetchMe();
    if (!alive.current) return;
    if (r.ok) {
      setMe(r.me);
      setPhase('ready');
      setAccount({ signedIn: true, name: r.me.profile.name, points: r.me.points.balance, pending: r.me.points.pending, canSpend: r.me.points.canSpend, history: r.me.points.history });
      // the shop page's Orders tab needs the order list too, so a sign-in made here shows there
      MS.fetchOrders().then((o) => o.ok && setAccount({ orders: o.data }));
    } else if (r.reason === 'signedOut') {
      setMe(null);
      setPhase('signedOut');
      setAccount({ signedIn: false, name: '', points: 0, pending: 0, history: [], orders: null });
    } else setPhase((p) => (p === 'ready' ? p : 'failed'));
  }, []);
  // the orders page loads its own list, so it skips the profile call
  useEffect(() => {
    if (view !== 'orders') load();
  }, [load, view]);
  // Signed out somewhere else (the orders page): show the sign-in here too.
  useEffect(() => {
    if (!acct.signedIn && phase === 'ready' && view !== 'orders') load();
  }, [acct.signedIn, phase, view, load]);

  const [ask, setAsk] = useState<Confirm>(null);
  const logOut = useCallback(() => {
    setAsk({
      title: 'Log out?',
      body: 'You can sign in again any time to see your orders and points.',
      yes: 'Log out',
      danger: true,
      onYes: async () => {
        await MS.signOut();
        demoState.data = null;
        await shopifySignOut().catch(() => {});
        setAccount({ signedIn: false, name: '', points: 0, pending: 0, history: [], orders: null });
        setMe(null);
        setPhase('signedOut');
        go('home');
      },
    });
  }, [go]);
  // Google Play asks every app with sign-in for a way to delete the account from inside the app.
  // The request goes to the support inbox through the same ticket form (no server change), and
  // the shopper is signed out here. Orders stay with the store, as GST records must be kept.
  const deleteAcct = useCallback(() => {
    setAsk({
      title: 'Delete your account?',
      body: 'We will delete your account, saved addresses and points within 7 days and email you when it is done. Your past orders stay with us only as the tax law asks.',
      yes: 'Delete account',
      danger: true,
      onYes: async () => {
        const r = await MS.sendTicket({
          issue: 'other',
          details: 'ACCOUNT DELETION REQUEST from the app: please delete my account and personal data (name, phone, email, saved addresses, points) and confirm by email. Keep order records only as required by law.',
        });
        if (!r.ok) {
          setAsk({ title: "Couldn't send the request", body: r.reason === 'offline' ? 'Check your internet and try again.' : 'Please try again in a minute, or write to support@maxsmile.in.', yes: 'OK', onYes: () => {} });
          return;
        }
        await MS.signOut();
        demoState.data = null;
        await shopifySignOut().catch(() => {});
        setAccount({ signedIn: false, name: '', points: 0, pending: 0, history: [], orders: null });
        setMe(null);
        setPhase('signedOut');
        setAsk({ title: 'Request received', body: `Your request number is ${r.ticket}. We will confirm by email once your account is deleted.`, yes: 'OK', onYes: () => go('home') });
      },
    });
  }, [go]);

  if (view === 'orders') return <MyOrders bottom={bottom} onBuyAgain={onBuyAgain} openId={openId} onHelp={(id) => go('support', id)} inAccount />;

  if (phase === 'checking') return <Skeleton />;
  if (phase === 'signedOut')
    return (
      <SignInPanel
        title={SIGN_IN_TITLE[view] ?? 'Sign in to your account'}
        onDone={() => {
          setPhase('checking');
          load();
        }}
      />
    );
  if (phase === 'failed' || !me)
    return (
      <View style={s.center}>
        <Text style={s.h}>Your account didn't load</Text>
        <Text style={s.p}>Please check your connection and try again.</Text>
        <Pressable
          style={s.btnP}
          onPress={() => {
            setPhase('checking');
            load();
          }}
          accessibilityRole="button"
        >
          <Text style={s.btnPT}>Try again</Text>
        </Pressable>
      </View>
    );

  const refresh = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        if (alive.current) setRefreshing(false);
      }}
      tintColor={RED}
      colors={[RED]}
    />
  );

  if (view === 'points') return <Points me={me} bottom={bottom} refresh={refresh} />;
  if (view === 'addresses') return <Addresses me={me} setMe={setMe} bottom={bottom} refresh={refresh} />;
  if (view === 'support') return <Support me={me} bottom={bottom} orderId={supportOrder} />;

  const p = me.profile;
  const initial = (p.firstName || p.name || p.email || '?').trim().charAt(0).toUpperCase();
  const def = me.addresses.list.find((a) => a.isDefault) || me.addresses.list[0];
  return (
    <>
      <ScrollView style={{ backgroundColor: BG }} contentContainerStyle={{ padding: 14, paddingBottom: 28 + bottom }} refreshControl={refresh}>
        <View style={s.card}>
          <View style={s.who}>
            <View style={s.av}>
              <Text style={s.avT}>{initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.name} numberOfLines={1}>
                {p.name || 'Your account'}
              </Text>
              {p.since ? <Text style={s.since}>Customer since {new Date(Date.parse(p.since)).getFullYear()}</Text> : null}
            </View>
          </View>
          <View style={s.contact}>
            <View style={s.cRow}>
              <IconPhone />
              <Text style={[s.cT, !p.phone && s.cNone]}>{p.phone ? phoneOut(p.phone) : 'No phone number added'}</Text>
            </View>
            <View style={s.cRow}>
              <IconMail />
              <Text style={[s.cT, !p.email && s.cNone]} numberOfLines={1}>
                {p.email || 'No email added'}
              </Text>
            </View>
            {def ? (
              <View style={s.cRow}>
                <IconPin size={16} color={SUB} />
                <Text style={s.cT} numberOfLines={1}>
                  {[def.address1, def.city, def.zip].filter(Boolean).join(', ')}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <Pressable style={s.pts} onPress={() => go('points')} accessibilityRole="button" accessibilityLabel={`${fmt(me.points.balance)} points. See points`}>
          <View style={{ flex: 1 }}>
            <Text style={s.ptsK}>{store.name || 'MaxSmile'} points</Text>
            <Text style={s.ptsV}>
              {fmt(me.points.balance)} <Text style={s.ptsU}>points</Text>
            </Text>
            <Text style={s.ptsS}>
              Worth ₹{fmt(me.points.value)}
              {me.points.pending ? ` · ${fmt(me.points.pending)} on the way` : ''}
            </Text>
          </View>
          <View style={s.ptsGo}>
            <Text style={s.ptsGoT}>View</Text>
            <Chevron size={7} color="#fff" />
          </View>
        </Pressable>

        <View style={s.grid}>
          <Tile icon={<IconBox color={RED} />} label="Orders" sub={p.orders ? `${p.orders} placed` : 'Track and return'} onPress={() => go('orders')} />
          <Tile icon={<IconPin color={RED} />} label="Addresses" sub={me.addresses.allowed ? `${me.addresses.list.length} saved` : 'Saved at checkout'} onPress={() => go('addresses')} />
        </View>

        <View style={[s.card, { paddingVertical: 4 }]}>
          <Row icon={<IconBox />} label="My orders" sub="Track, return or buy again" onPress={() => go('orders')} />
          <Row icon={<IconPin />} label="Saved addresses" sub="Add, edit or choose your default" onPress={() => go('addresses')} />
          <Row icon={<IconCoin />} label={`${store.name || 'MaxSmile'} points`} sub="Balance, history and how to earn" onPress={() => go('points')} />
          <Row icon={<IconChat />} label="Help and support" sub="Raise an issue with an order" onPress={() => go('support')} />
          <Row icon={<IconReturn />} label="Returns and replacement" sub="For a damaged, wrong or missing item" onPress={() => go('support')} last />
        </View>

        <Pressable style={s.logout} onPress={logOut} accessibilityRole="button">
          <IconLogout color={RED} />
          <Text style={s.logoutT}>Log out</Text>
        </Pressable>
        <Pressable style={s.delAcct} onPress={deleteAcct} accessibilityRole="button">
          <Text style={s.delAcctT}>Delete my account</Text>
        </Pressable>
        <View style={s.safe}>
          <IconShield />
          <Text style={s.safeT}>Your details are used only for your orders and are never sold.</Text>
        </View>
      </ScrollView>
      <ConfirmSheet ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function Tile({ icon, label, sub, onPress }: { icon: React.ReactNode; label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [s.tile, pressed && s.pressed]} onPress={onPress} accessibilityRole="button">
      <View style={s.tileI}>{icon}</View>
      <Text style={s.tileL}>{label}</Text>
      <Text style={s.tileS} numberOfLines={1}>
        {sub}
      </Text>
    </Pressable>
  );
}

function Row({ icon, label, sub, onPress, last }: { icon: React.ReactNode; label: string; sub: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable style={({ pressed }) => [s.row, !last && s.rowLine, pressed && s.pressed]} onPress={onPress} accessibilityRole="button">
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={s.rowL}>{label}</Text>
        <Text style={s.rowS}>{sub}</Text>
      </View>
      <Chevron size={7} color="#9b939f" />
    </Pressable>
  );
}

function Skeleton() {
  return (
    <View style={{ padding: 14, backgroundColor: BG, flex: 1 }} accessibilityLabel="Loading your account">
      {[90, 96, 180].map((h, i) => (
        <View key={i} style={[s.card, { height: h, justifyContent: 'center', gap: 10 }]}>
          <View style={[s.sk, { width: '50%', height: 16 }]} />
          <View style={[s.sk, { width: '30%', height: 12 }]} />
        </View>
      ))}
    </View>
  );
}

/* ---------------- Points ---------------- */

function Points({ me, bottom, refresh }: { me: MS.Me; bottom: number; refresh: React.ReactElement<React.ComponentProps<typeof RefreshControl>> }) {
  const pt = me.points;
  return (
    <ScrollView style={{ backgroundColor: BG }} contentContainerStyle={{ padding: 14, paddingBottom: 28 + bottom }} refreshControl={refresh}>
      <View style={[s.pts, { flexDirection: 'column', alignItems: 'flex-start' }]}>
        <Text style={s.ptsK}>Your balance</Text>
        <Text style={[s.ptsV, { fontSize: 34 }]}>
          {fmt(pt.balance)} <Text style={s.ptsU}>points</Text>
        </Text>
        <Text style={s.ptsS}>
          Worth ₹{fmt(pt.value)} · 1 point = ₹{POINTS.pointValue.toFixed(2)}
        </Text>
        {pt.pending ? (
          <View style={s.pend}>
            <Text style={s.pendT}>
              {fmt(pt.pending)} points on the way. They unlock {POINTS.unlockDaysAfterDelivery} days after delivery.
            </Text>
          </View>
        ) : null}
      </View>

      <View style={s.card}>
        <Text style={s.sec}>HOW TO EARN</Text>
        <Earn k="Every order paid online" v={`1 point for every ₹${POINTS.rupeesPerPoint} you pay`} />
        <Earn k="On a ₹999 order paid online" v={`${fmt(Math.floor(999 / POINTS.rupeesPerPoint))} points, worth ₹${Math.floor(Math.floor(999 / POINTS.rupeesPerPoint) * POINTS.pointValue)}`} last />
        <Text style={s.fine}>
          Only orders paid online earn points. Cash on delivery orders don't. Points unlock {POINTS.unlockDaysAfterDelivery} days after delivery and last {POINTS.expiryMonths} months.
          Cancelled and returned orders earn no points.
        </Text>
      </View>

      <View style={s.card}>
        <Text style={s.sec}>HISTORY</Text>
        {pt.history.length ? (
          pt.history.map((h, i) => (
            <View key={i} style={[s.hRow, i > 0 && s.hLine]}>
              <View style={{ flex: 1 }}>
                <Text style={s.hT}>{h.title}</Text>
                <Text style={s.hS}>
                  {when(h.at)}
                  {h.status === 'wait' ? ' · unlocks after delivery' : h.status === 'expired' ? ' · expired' : ''}
                </Text>
              </View>
              <Text style={[s.hP, h.status === 'wait' && { color: '#a26a00' }, h.status === 'expired' && s.hX]}>+{fmt(h.points)}</Text>
            </View>
          ))
        ) : (
          <Text style={s.empty}>Points from your orders show here. Pay online on your next order to earn points.</Text>
        )}
      </View>
    </ScrollView>
  );
}
const Earn = ({ k, v, last }: { k: string; v: string; last?: boolean }) => (
  <View style={[s.earn, !last && s.hLine]}>
    <Text style={s.earnK}>{k}</Text>
    <Text style={s.earnV}>{v}</Text>
  </View>
);

/* ---------------- Addresses ---------------- */

export const STATES: [string, string][] = [
  ['AN', 'Andaman and Nicobar Islands'], ['AP', 'Andhra Pradesh'], ['AR', 'Arunachal Pradesh'], ['AS', 'Assam'], ['BR', 'Bihar'], ['CH', 'Chandigarh'],
  ['CG', 'Chhattisgarh'], ['DN', 'Dadra and Nagar Haveli and Daman and Diu'], ['DL', 'Delhi'], ['GA', 'Goa'], ['GJ', 'Gujarat'], ['HR', 'Haryana'],
  ['HP', 'Himachal Pradesh'], ['JK', 'Jammu and Kashmir'], ['JH', 'Jharkhand'], ['KA', 'Karnataka'], ['KL', 'Kerala'], ['LA', 'Ladakh'], ['LD', 'Lakshadweep'],
  ['MP', 'Madhya Pradesh'], ['MH', 'Maharashtra'], ['MN', 'Manipur'], ['ML', 'Meghalaya'], ['MZ', 'Mizoram'], ['NL', 'Nagaland'], ['OR', 'Odisha'],
  ['PY', 'Puducherry'], ['PB', 'Punjab'], ['RJ', 'Rajasthan'], ['SK', 'Sikkim'], ['TN', 'Tamil Nadu'], ['TS', 'Telangana'], ['TR', 'Tripura'],
  ['UP', 'Uttar Pradesh'], ['UK', 'Uttarakhand'], ['WB', 'West Bengal'],
];
const EMPTY: MS.AddressInput = { firstName: '', lastName: '', phone: '', address1: '', address2: '', city: '', provinceCode: '', zip: '' };
const ERR: Record<string, string> = {
  name: 'Please add the name for delivery.',
  phone: 'Please enter a 10-digit mobile number.',
  address1: 'Please add the house or flat number and street.',
  city: 'Please add the city.',
  state: 'Please choose the state.',
  zip: 'Please enter a 6-digit pincode.',
  notAllowed: "Saved addresses can't be changed in the app yet. Your address is saved when you place an order.",
  tooMany: 'You can save up to 10 addresses. Remove one to add another.',
  offline: 'No connection. Please try again.',
};

function Addresses({ me, setMe, bottom, refresh }: { me: MS.Me; setMe: (m: MS.Me) => void; bottom: number; refresh: React.ReactElement<React.ComponentProps<typeof RefreshControl>> }) {
  const [form, setForm] = useState<{ id: string; v: MS.AddressInput; def: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const act = async (op: 'delete' | 'default', a: MS.Address) => {
    setBusy(a.id + op);
    setMsg('');
    const r = await MS.saveAddress(op, a.id);
    setBusy('');
    if (r.ok) setMe(r.me);
    else setMsg(ERR[r.reason] || "That didn't save. Please try again.");
  };
  const [ask, setAsk] = useState<Confirm>(null);
  const remove = (a: MS.Address) => setAsk({ title: 'Remove this address?', body: [a.address1, a.city].filter(Boolean).join(', '), yes: 'Remove', danger: true, onYes: () => act('delete', a) });

  const toForm = (a: MS.Address) => ({ firstName: a.firstName, lastName: a.lastName, phone: a.phone.replace(/^\+91/, ''), address1: a.address1, address2: a.address2, city: a.city, provinceCode: a.provinceCode, zip: a.zip });

  if (!me.addresses.allowed)
    return (
      <View style={[s.center, { backgroundColor: BG }]}>
        <View style={s.bigI}>
          <IconPin size={30} color={RED} />
        </View>
        <Text style={s.h}>We couldn't show your addresses</Text>
        <Text style={s.p}>Your saved addresses are safe in your account and still fill in at checkout. This page can't load them right now.</Text>
        <Pressable style={({ pressed }) => [s.btnP, pressed && s.pressed]} onPress={() => refresh.props.onRefresh?.()} accessibilityRole="button">
          <Text style={s.btnPT}>Try again</Text>
        </Pressable>
      </View>
    );

  const past = me.addresses.fromOrders;
  return (
    <>
      <ScrollView style={{ backgroundColor: BG }} contentContainerStyle={{ padding: 14, paddingBottom: 28 + bottom }} refreshControl={refresh}>
        <Pressable style={s.addB} onPress={() => setForm({ id: '', v: { ...EMPTY, firstName: me.profile.firstName, lastName: me.profile.lastName, phone: me.profile.phone.replace(/^\+91/, '') }, def: me.addresses.list.length === 0 })} accessibilityRole="button">
          <IconPlus />
          <Text style={s.addT}>Add a new address</Text>
        </Pressable>
        {msg ? <Text style={s.err}>{msg}</Text> : null}
        {me.addresses.list.length ? (
          <Text style={s.count}>
            {me.addresses.list.length} saved {me.addresses.list.length > 1 ? 'addresses' : 'address'}
          </Text>
        ) : (
          <Text style={[s.empty, { textAlign: 'center', marginTop: 16, marginBottom: 8 }]}>{past.length ? 'No saved addresses yet. You can save one from your past orders below.' : 'No saved addresses yet.'}</Text>
        )}
        {me.addresses.list.map((a) => (
          <View key={a.id} style={s.card}>
            <View style={s.aTop}>
              <Text style={s.aN}>{a.name || 'Delivery address'}</Text>
              {a.isDefault ? (
                <View style={s.badge}>
                  <Text style={s.badgeT}>Default</Text>
                </View>
              ) : null}
            </View>
            <Text style={s.aL}>{[a.address1, a.address2].filter(Boolean).join(', ')}</Text>
            <Text style={s.aL}>
              {[a.city, a.province].filter(Boolean).join(', ')} {a.zip}
            </Text>
            {a.phone ? <Text style={[s.aL, { marginTop: 4 }]}>Phone: {phoneOut(a.phone.startsWith('+') ? a.phone : `+91${a.phone.replace(/\D/g, '').slice(-10)}`)}</Text> : null}
            <View style={s.aAct}>
              <Pressable
                onPress={() =>
                  setForm({ id: a.id, def: a.isDefault, v: toForm(a) })
                }
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text style={s.aBtn}>Edit</Text>
              </Pressable>
              <Pressable onPress={() => remove(a)} hitSlop={8} accessibilityRole="button" disabled={!!busy}>
                <Text style={s.aBtn}>{busy === a.id + 'delete' ? 'Removing' : 'Remove'}</Text>
              </Pressable>
              {!a.isDefault ? (
                <Pressable onPress={() => act('default', a)} hitSlop={8} accessibilityRole="button" disabled={!!busy}>
                  <Text style={s.aBtn}>{busy === a.id + 'default' ? 'Saving' : 'Set as default'}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}
        {past.length ? (
          <>
            <Text style={[s.count, { marginTop: 10 }]}>FROM YOUR PAST ORDERS</Text>
            {past.map((a) => (
              <View key={a.id} style={s.card}>
                <View style={s.aTop}>
                  <Text style={s.aN}>{a.name || 'Delivery address'}</Text>
                  <View style={s.oBadge}>
                    <Text style={s.oBadgeT}>Order {a.fromOrder}</Text>
                  </View>
                </View>
                <Text style={s.aL}>{[a.address1, a.address2].filter(Boolean).join(', ')}</Text>
                <Text style={s.aL}>
                  {[a.city, a.province].filter(Boolean).join(', ')} {a.zip}
                </Text>
                {a.phone ? <Text style={[s.aL, { marginTop: 4 }]}>Phone: {phoneOut(a.phone.startsWith('+') ? a.phone : `+91${a.phone.replace(/\D/g, '').slice(-10)}`)}</Text> : null}
                <View style={s.aAct}>
                  <Pressable onPress={() => setForm({ id: '', def: me.addresses.list.length === 0, v: toForm(a) })} hitSlop={8} accessibilityRole="button">
                    <Text style={s.aBtn}>Save to my addresses</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
      <AddressForm
        open={form}
        onClose={() => setForm(null)}
        onSaved={(m) => {
          setMe(m);
          setForm(null);
        }}
      />
      <ConfirmSheet ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function AddressForm({ open, onClose, onSaved }: { open: { id: string; v: MS.AddressInput; def: boolean } | null; onClose: () => void; onSaved: (m: MS.Me) => void }) {
  const [v, setV] = useState<MS.AddressInput>(EMPTY);
  const [def, setDef] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState(false);
  useEffect(() => {
    if (open) {
      setV(open.v);
      setDef(open.def);
      setErr('');
    }
  }, [open]);
  const set = (k: keyof MS.AddressInput) => (t: string) => setV((x) => ({ ...x, [k]: t }));
  const save = async () => {
    const local = !v.firstName.trim() ? 'name' : !/^[6-9]\d{9}$/.test(v.phone.replace(/\D/g, '').slice(-10)) ? 'phone' : !/^[1-9]\d{5}$/.test(v.zip) ? 'zip' : v.address1.trim().length < 5 ? 'address1' : v.city.trim().length < 2 ? 'city' : !v.provinceCode ? 'state' : '';
    if (local) return setErr(ERR[local]);
    setBusy(true);
    setErr('');
    const r = await MS.saveAddress(open && open.id ? 'edit' : 'add', open ? open.id : '', v, def);
    setBusy(false);
    if (r.ok) onSaved(r.me);
    else setErr(ERR[r.reason] || "That didn't save. Please try again.");
  };
  const state = STATES.find(([c]) => c === v.provinceCode);
  return (
    <Modal visible={!!open} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#fff' }} behavior="padding">
        <View style={s.fHead}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
            <Text style={s.fCancel}>Cancel</Text>
          </Pressable>
          <Text style={s.fTitle}>{open && open.id ? 'Edit address' : 'New address'}</Text>
          <View style={{ width: 52 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={s.two}>
            <Field label="First name" value={v.firstName} onChangeText={set('firstName')} autoComplete="given-name" style={{ flex: 1 }} />
            <Field label="Last name" value={v.lastName} onChangeText={set('lastName')} autoComplete="family-name" style={{ flex: 1 }} />
          </View>
          <Field label="Mobile number" value={v.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" prefix="+91" maxLength={14} />
          <Field label="Pincode" value={v.zip} onChangeText={(t) => set('zip')(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="postal-code" />
          <Field label="House no., building, street" value={v.address1} onChangeText={set('address1')} autoComplete="street-address" />
          <Field label="Area, landmark (optional)" value={v.address2} onChangeText={set('address2')} />
          <Field label="City" value={v.city} onChangeText={set('city')} />
          <Text style={s.fL}>State</Text>
          <Pressable style={s.fIn} onPress={() => setPick(true)} accessibilityRole="button">
            <Text style={[s.fInT, !state && { color: '#9b939f' }]}>{state ? state[1] : 'Choose state'}</Text>
            <Chevron size={7} color="#9b939f" />
          </Pressable>
          <View style={s.defRow}>
            <Text style={s.defT}>Use as my default address</Text>
            <Switch value={def} onValueChange={setDef} trackColor={{ true: RED, false: '#d9d2cc' }} thumbColor="#fff" />
          </View>
          {err ? <Text style={s.err}>{err}</Text> : null}
          <Pressable style={[s.btnP, { alignSelf: 'stretch', marginTop: 8 }, busy && { opacity: 0.7 }]} onPress={save} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnPT}>Save address</Text>}
          </Pressable>
        </ScrollView>
        <Modal visible={pick} transparent animationType="fade" onRequestClose={() => setPick(false)}>
          <Pressable style={s.dim} onPress={() => setPick(false)} />
          <View style={s.sheet}>
            <Text style={s.sheetT}>Choose state</Text>
            <ScrollView>
              {STATES.map(([c, n]) => (
                <Pressable
                  key={c}
                  style={[s.stRow, c === v.provinceCode && { backgroundColor: '#fbeeee' }]}
                  onPress={() => {
                    set('provinceCode')(c);
                    setPick(false);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={[s.stT, c === v.provinceCode && { color: RED, fontWeight: '700' }]}>{n}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, prefix, style, ...rest }: React.ComponentProps<typeof TextInput> & { label: string; prefix?: string }) {
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      <Text style={s.fL}>{label}</Text>
      <View style={s.fIn}>
        {prefix ? <Text style={s.fPre}>{prefix}</Text> : null}
        <TextInput style={s.fInT} placeholderTextColor="#9b939f" {...rest} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  delAcct: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16, marginTop: 2 },
  delAcctT: { fontSize: 13, color: '#8a828f', textDecorationLine: 'underline' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  h: { fontSize: 18, fontWeight: '700', color: INK, textAlign: 'center', marginBottom: 6 },
  p: { fontSize: 14.5, color: SUB, textAlign: 'center', lineHeight: 21, marginBottom: 18 },
  btnP: { backgroundColor: RED, borderRadius: 12, height: 50, paddingHorizontal: 26, alignItems: 'center', justifyContent: 'center' },
  btnPT: { color: '#fff', fontWeight: '700', fontSize: 16 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  sk: { backgroundColor: '#efe9e4', borderRadius: 6 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  av: { width: 56, height: 56, borderRadius: 28, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  avT: { color: '#fff', fontSize: 24, fontWeight: '700' },
  name: { fontSize: 19, fontWeight: '700', color: INK },
  since: { fontSize: 13, color: SUB, marginTop: 2 },
  contact: { marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE, gap: 9 },
  cRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cT: { flex: 1, fontSize: 14.5, color: INK },
  cNone: { color: '#9b939f' },
  pts: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#2a1a1f', borderRadius: 16, padding: 18, marginBottom: 12 },
  ptsK: { color: '#f3d9a4', fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
  ptsV: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 4 },
  ptsU: { fontSize: 15, fontWeight: '600', color: '#e8dcd6' },
  ptsS: { color: '#d9ccc6', fontSize: 13.5, marginTop: 2 },
  ptsGo: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 18, paddingLeft: 12, paddingRight: 6, height: 34 },
  ptsGoT: { color: '#fff', fontWeight: '700', fontSize: 13.5 },
  pend: { marginTop: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 10, padding: 10, alignSelf: 'stretch' },
  pendT: { color: '#f1e7e2', fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  tile: { flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  tileI: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#fbeeee', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileL: { fontSize: 15, fontWeight: '700', color: INK },
  tileS: { fontSize: 12.5, color: SUB, marginTop: 2 },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: LINE },
  rowL: { fontSize: 15, fontWeight: '600', color: INK },
  rowS: { fontSize: 12.5, color: SUB, marginTop: 2 },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 12, borderWidth: 1, borderColor: RED, backgroundColor: '#fff', marginTop: 4 },
  logoutT: { color: RED, fontWeight: '700', fontSize: 15.5 },
  safe: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 },
  safeT: { fontSize: 12.5, color: SUB },
  sec: { fontSize: 12.5, fontWeight: '700', color: SUB, letterSpacing: 0.5, marginBottom: 6 },
  earn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11, gap: 12 },
  earnK: { fontSize: 14.5, fontWeight: '600', color: INK },
  earnV: { flex: 1, fontSize: 14, color: SUB, textAlign: 'right' },
  fine: { fontSize: 12.5, color: SUB, lineHeight: 18, marginTop: 8 },
  hRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  hLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE },
  hT: { fontSize: 14.5, fontWeight: '600', color: INK },
  hS: { fontSize: 12.5, color: SUB, marginTop: 2 },
  hP: { fontSize: 15, fontWeight: '700', color: '#1f8a4c' },
  hX: { color: '#9b939f', textDecorationLine: 'line-through' },
  empty: { fontSize: 14, color: SUB, lineHeight: 20, paddingVertical: 6 },
  bigI: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fbeeee', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  addB: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e6e0db', paddingHorizontal: 16, height: 54, marginBottom: 12 },
  addT: { color: RED, fontWeight: '700', fontSize: 15.5 },
  count: { fontSize: 12.5, fontWeight: '700', color: SUB, letterSpacing: 0.4, marginBottom: 8, marginLeft: 2 },
  aTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  aN: { fontSize: 15.5, fontWeight: '700', color: INK },
  badge: { backgroundColor: '#eaf6ee', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  badgeT: { color: '#1f8a4c', fontSize: 12, fontWeight: '700' },
  oBadge: { backgroundColor: '#f3efec', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  oBadgeT: { color: SUB, fontSize: 12, fontWeight: '600' },
  aL: { fontSize: 14, color: INK, lineHeight: 20 },
  aAct: { flexDirection: 'row', gap: 22, marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE },
  aBtn: { color: RED, fontWeight: '700', fontSize: 14 },
  err: { color: '#b3261e', fontSize: 13.5, marginBottom: 10, lineHeight: 19 },
  fHead: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e6e0db', marginTop: Platform.OS === 'android' ? 24 : 0 },
  fCancel: { color: RED, fontSize: 15.5, fontWeight: '600', width: 52 },
  fTitle: { fontSize: 16.5, fontWeight: '700', color: INK },
  two: { flexDirection: 'row', gap: 12 },
  fL: { fontSize: 13, fontWeight: '600', color: SUB, marginBottom: 6 },
  fIn: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#d9d2cc', borderRadius: 10, height: 50, paddingHorizontal: 12, marginBottom: 12, backgroundColor: '#fff' },
  fPre: { fontSize: 15.5, color: SUB, marginRight: 8 },
  fInT: { flex: 1, fontSize: 15.5, color: INK, paddingVertical: 0 },
  defRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, marginBottom: 8 },
  defT: { fontSize: 15, color: INK, fontWeight: '600' },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '70%', backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: 16, paddingBottom: 24 },
  sheetT: { fontSize: 16.5, fontWeight: '700', color: INK, paddingHorizontal: 18, marginBottom: 8 },
  stRow: { paddingHorizontal: 18, paddingVertical: 13 },
  stT: { fontSize: 15, color: INK },
});

