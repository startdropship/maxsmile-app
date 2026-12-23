import { Image } from 'expo-image';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import store from '../../stores/active';
import { useAccount } from '../lib/account';
import type { Order } from '../lib/customerOrders';
import * as MS from '../lib/msAuth';
import { IconCamera, IconSend } from './Icons';

const RED = '#ca0914';
const INK = '#18141d';
const SUB = '#5f5866';
const BG = '#f6f1ec';

/** The same keys as the server's ISSUES (server/api/support.js). */
export const ISSUES: [string, string][] = [
  ['late', 'Not delivered yet'],
  ['damaged', 'Item arrived damaged'],
  ['wrong', 'Wrong item received'],
  ['missing', 'Item missing from the parcel'],
  ['return', 'Return or replace'],
  ['refund', 'Refund not received'],
  ['payment', 'Payment problem'],
  ['cancel', 'Cancel the order'],
  ['address', 'Change address or phone'],
  ['other', 'Something else'],
];
const OTHER: [string, string][] = [
  ['payment', 'Payment problem'],
  ['other', 'A question about a product'],
  ['address', 'Change my account details'],
];
const ASK_PHOTO = new Set(['damaged', 'wrong', 'missing', 'return']);

type Step = 'start' | 'order' | 'issue' | 'details' | 'sending' | 'done' | 'failed';
type Photo = { uri: string; b64: string };

/**
 * Order help as a short chat: pick the order, pick what went wrong, say what happened (with
 * photos if they help), and it goes to the store's support inbox as a ticket with the order's
 * full details. Every answer stays on screen, the way a chat does.
 */
export default function Support({ me, bottom = 0, orderId }: { me: MS.Me; bottom?: number; orderId?: string }) {
  const acct = useAccount();
  const [orders, setOrders] = useState<Order[] | null>(acct.orders ? acct.orders.orders : null);
  const [step, setStep] = useState<Step>(orderId ? 'issue' : 'start');
  const [about, setAbout] = useState<'order' | 'other' | ''>(orderId ? 'order' : '');
  const [order, setOrder] = useState<Order | null>(null);
  const [issue, setIssue] = useState<[string, string] | null>(null);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [ticket, setTicket] = useState('');
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const first = (me.profile.firstName || me.profile.name || '').split(' ')[0];
  // where the team answers: by email when there is one, otherwise on the phone number
  const reach = me.profile.email ? `by email at ${me.profile.email}` : me.profile.phone ? `on ${me.profile.phone}` : 'on your contact details';

  useEffect(() => {
    if (orders) return;
    let live = true;
    MS.fetchOrders().then((r) => live && setOrders(r.ok ? r.data.orders : []));
    return () => {
      live = false;
    };
  }, [orders]);
  useEffect(() => {
    if (orderId && orders && !order) setOrder(orders.find((o) => o.id === orderId) || null);
  }, [orderId, orders, order]);
  // the message box and Send stay in view above the keyboard
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => scroll.current?.scrollToEnd({ animated: true }));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [step, order, issue, photos.length, about]);

  const addPhotos = async () => {
    setNote('');
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return setNote('Allow photo access in Settings to add photos.');
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 3 - photos.length, quality: 1 });
      if (r.canceled) return;
      const out: Photo[] = [];
      let skipped = 0;
      for (const a of r.assets.slice(0, 3 - photos.length)) {
        const w = a.width && a.width < 1400 ? a.width : 1400;
        const m = await ImageManipulator.manipulateAsync(a.uri, [{ resize: { width: w } }], { compress: 0.62, format: ImageManipulator.SaveFormat.JPEG, base64: true });
        let b64 = m.base64 || '';
        let uri = m.uri;
        if (b64.length >= 1_050_000) {
          // a very detailed photo: one smaller copy before giving up on it
          const m2 = await ImageManipulator.manipulateAsync(a.uri, [{ resize: { width: 1000 } }], { compress: 0.45, format: ImageManipulator.SaveFormat.JPEG, base64: true });
          b64 = m2.base64 || '';
          uri = m2.uri;
        }
        if (b64 && b64.length < 1_050_000) out.push({ uri, b64 });
        else skipped++;
      }
      setPhotos((p) => [...p, ...out].slice(0, 3));
      if (skipped) setNote(skipped > 1 ? `${skipped} photos were too large to add. Please try others.` : 'One photo was too large to add. Please try another.');
    } catch {
      setNote("That photo couldn't be added. Please try another.");
    }
  };

  const send = async () => {
    if (text.trim().length < 5) return setNote('Please tell us a little about what happened.');
    if (!issue) return;
    setNote('');
    setStep('sending');
    const r = await MS.sendTicket({ orderId: order ? order.id : about === 'other' ? undefined : orderId || undefined, issue: issue[0], details: text.trim(), photos: photos.map((p) => p.b64) });
    if (r.ok) {
      setTicket(r.ticket);
      setStep('done');
    } else {
      setWhy(r.reason);
      setStep('failed');
    }
  };

  const restart = () => {
    setStep('start');
    setAbout('');
    setOrder(null);
    setIssue(null);
    setText('');
    setPhotos([]);
    setTicket('');
    setWhy('');
  };

  const picked = order ? order.name : about === 'other' ? 'Something else' : '';
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: BG }} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 14, paddingBottom: 24 + bottom }} keyboardShouldPersistTaps="handled">
        <View style={s.hdr}>
          <View style={s.botAv}>
            <Text style={s.botAvT}>{(store.name || 'M').charAt(0)}</Text>
          </View>
          <View>
            <Text style={s.hdrT}>{store.name || 'MaxSmile'} support</Text>
            <Text style={s.hdrS}>Our team replies {reach}</Text>
          </View>
        </View>

        <Bot>{`Hi${first ? ' ' + first : ''}, how can we help you today?`}</Bot>
        {step === 'start' ? (
          <Choices
            items={[
              ['order', 'An issue with an order'],
              ['other', 'Something else'],
            ]}
            onPick={(k) => {
              setAbout(k as 'order' | 'other');
              setStep(k === 'order' ? 'order' : 'issue');
            }}
          />
        ) : (
          <Me_>{about === 'order' ? 'An issue with an order' : 'Something else'}</Me_>
        )}

        {about === 'order' && step !== 'start' ? (
          <>
            <Bot>Which order is it about?</Bot>
            {step === 'order' ? (
              orders === null ? (
                <ActivityIndicator color={RED} style={{ marginVertical: 14 }} />
              ) : orders.length ? (
                <View style={{ gap: 8, marginBottom: 6 }}>
                  {orders.slice(0, 8).map((o) => (
                    <Pressable
                      key={o.id}
                      style={({ pressed }) => [s.oCard, pressed && { opacity: 0.6 }]}
                      onPress={() => {
                        setOrder(o);
                        setStep('issue');
                      }}
                      accessibilityRole="button"
                    >
                      {o.items[0] && /^https:\/\//.test(o.items[0].image) ? <Image source={{ uri: o.items[0].image }} style={s.oImg} contentFit="cover" /> : <View style={[s.oImg, { backgroundColor: '#efe9e4' }]} />}
                      <View style={{ flex: 1 }}>
                        <Text style={s.oN}>
                          Order {o.name} · {o.total}
                        </Text>
                        <Text style={s.oI} numberOfLines={1}>
                          {o.items[0] ? o.items[0].name : ''}
                          {o.items.length > 1 ? ` +${o.items.length - 1} more` : ''}
                        </Text>
                        <Text style={s.oD}>
                          {o.date} · {o.status.label}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                  <Pressable
                    style={s.chip}
                    onPress={() => {
                      setAbout('other');
                      setStep('issue');
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={s.chipT}>My order isn't listed</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <Bot>We couldn't find orders on this account. Tell us your order number in the message and we'll find it.</Bot>
                  <Choices items={[['x', 'Continue']]} onPick={() => (setAbout('other'), setStep('issue'))} />
                </>
              )
            ) : order ? (
              <Me_>{`Order ${order.name}`}</Me_>
            ) : null}
          </>
        ) : null}

        {step !== 'start' && step !== 'order' ? (
          <>
            <Bot>{order ? `What went wrong with order ${order.name}?` : 'What is it about?'}</Bot>
            {step === 'issue' ? (
              <Choices
                items={order || about === 'order' ? ISSUES : OTHER}
                onPick={(k, l) => {
                  setIssue([k, l]);
                  setStep('details');
                }}
              />
            ) : issue ? (
              <Me_>{issue[1]}</Me_>
            ) : null}
          </>
        ) : null}

        {issue && step !== 'issue' && step !== 'start' && step !== 'order' ? (
          <Bot>
            {ASK_PHOTO.has(issue[0])
              ? 'Sorry about that. Tell us what happened, and add photos of the item and the parcel. It helps us sort it out faster.'
              : 'Tell us what happened. Add anything that helps, like dates or the courier message you got.'}
          </Bot>
        ) : null}

        {step === 'details' ? (
          <View style={s.compose}>
            <TextInput
              style={s.input}
              value={text}
              onChangeText={setText}
              placeholder="Type your message"
              placeholderTextColor="#9b939f"
              multiline
              maxLength={2000}
              textAlignVertical="top"
              accessibilityLabel="Your message"
            />
            {photos.length ? (
              <View style={s.thumbs}>
                {photos.map((p, i) => (
                  <View key={p.uri}>
                    <Image source={{ uri: p.uri }} style={s.thumb} contentFit="cover" />
                    <Pressable style={s.thumbX} onPress={() => setPhotos((x) => x.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel="Remove photo" accessibilityRole="button">
                      <Text style={s.thumbXT}>×</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={s.cBar}>
              {photos.length < 3 ? (
                <Pressable style={s.cam} onPress={addPhotos} accessibilityRole="button">
                  <IconCamera size={19} color={INK} />
                  <Text style={s.camT}>{photos.length ? 'Add more' : 'Add photos'}</Text>
                </Pressable>
              ) : (
                <Text style={s.camT}>3 photos added</Text>
              )}
              <Pressable style={[s.sendB, text.trim().length < 5 && { opacity: 0.5 }]} onPress={send} accessibilityRole="button" accessibilityLabel="Send to support">
                <Text style={s.sendT}>Send</Text>
                <IconSend size={17} />
              </Pressable>
            </View>
            {note ? <Text style={s.note}>{note}</Text> : null}
          </View>
        ) : null}

        {step === 'sending' || step === 'done' || step === 'failed' ? (
          <>
            <View style={s.meB}>
              <Text style={s.meT}>{text.trim()}</Text>
              {photos.length ? (
                <View style={[s.thumbs, { marginTop: 8 }]}>
                  {photos.map((p) => (
                    <Image key={p.uri} source={{ uri: p.uri }} style={s.thumbS} contentFit="cover" />
                  ))}
                </View>
              ) : null}
            </View>
            {step === 'sending' ? (
              <View style={s.typing}>
                <ActivityIndicator color={SUB} size="small" />
                <Text style={s.typingT}>Sending to our support team</Text>
              </View>
            ) : null}
            {step === 'done' ? (
              <>
                <Bot>{`Thanks${first ? ', ' + first : ''}. Your request is with our support team. Ticket ${ticket}.`}</Bot>
                <Bot>{`They have ${picked ? picked + ', ' : ''}your contact details and everything you sent, and they'll reply ${reach}.`}</Bot>
                <Choices items={[['new', 'Raise another issue']]} onPick={restart} />
              </>
            ) : null}
            {step === 'failed' ? (
              <>
                <Bot>
                  {why === 'notReady'
                    ? "Our support inbox isn't connected to the app yet, so this couldn't be sent from here."
                    : why === 'wait'
                      ? "You've sent a few requests just now. Please try again a little later."
                      : why === 'offline'
                        ? "There's no connection right now. Please check your internet and try again."
                        : "Your message didn't send. Please try again."}
                </Bot>
                <Choices
                  items={why === 'notReady' ? [['contact', 'Open the contact page']] : [['retry', 'Try again']]}
                  onPick={(k) => (k === 'contact' ? Linking.openURL(`https://${store.domain}/pages/contact`).catch(() => {}) : send())}
                />
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Bot = ({ children }: { children: string }) => (
  <View style={s.botB}>
    <Text style={s.botT}>{children}</Text>
  </View>
);
const Me_ = ({ children }: { children: string }) => (
  <View style={s.meB}>
    <Text style={s.meT}>{children}</Text>
  </View>
);
function Choices({ items, onPick }: { items: [string, string][]; onPick: (k: string, l: string) => void }) {
  return (
    <View style={s.chips}>
      {items.map(([k, l]) => (
        <Pressable key={k + l} style={({ pressed }) => [s.chip, pressed && { backgroundColor: '#fbeeee' }]} onPress={() => onPick(k, l)} accessibilityRole="button">
          <Text style={s.chipT}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  hdr: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  botAv: { width: 40, height: 40, borderRadius: 20, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  botAvT: { color: '#fff', fontWeight: '800', fontSize: 17 },
  hdrT: { fontSize: 15.5, fontWeight: '700', color: INK },
  hdrS: { fontSize: 12.5, color: SUB, marginTop: 1 },
  botB: { alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: '#fff', borderRadius: 16, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  botT: { fontSize: 15, color: INK, lineHeight: 21 },
  meB: { alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: RED, borderRadius: 16, borderTopRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12 },
  meT: { fontSize: 15, color: '#fff', lineHeight: 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderColor: RED, borderRadius: 20, paddingHorizontal: 14, height: 38, justifyContent: 'center', backgroundColor: '#fff', alignSelf: 'flex-start' },
  chipT: { color: RED, fontWeight: '600', fontSize: 14 },
  oCard: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 12, padding: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e6e0db' },
  oImg: { width: 54, height: 54, borderRadius: 8 },
  oN: { fontSize: 14.5, fontWeight: '700', color: INK },
  oI: { fontSize: 13.5, color: INK, marginTop: 2 },
  oD: { fontSize: 12.5, color: SUB, marginTop: 2 },
  compose: { backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#e6e0db', marginTop: 4 },
  input: { minHeight: 96, maxHeight: 200, fontSize: 15.5, color: INK, lineHeight: 21, padding: 4 },
  thumbs: { flexDirection: 'row', gap: 8, marginTop: 6 },
  thumb: { width: 64, height: 64, borderRadius: 10 },
  thumbS: { width: 52, height: 52, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  thumbX: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  thumbXT: { color: '#fff', fontSize: 15, lineHeight: 17, fontWeight: '700' },
  cBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ece6e1' },
  cam: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#f4efeb' },
  camT: { fontSize: 14, fontWeight: '600', color: INK },
  sendB: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: RED, borderRadius: 10, height: 40, paddingHorizontal: 16 },
  sendT: { color: '#fff', fontWeight: '700', fontSize: 15 },
  note: { color: '#b3261e', fontSize: 13, marginTop: 8 },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 6 },
  typingT: { fontSize: 13.5, color: SUB },
});
