import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  codeIn,
  indianMobile,
  sendWhatsAppCode,
  signInDemo,
  signInWays,
  signInWithGoogle,
  emailOf,
  sendEmailCode,
  verifyCode,
  type Ways,
} from "../lib/msAuth";

type Step = "phone" | "code";
const RED = "#ca0914";
const INK = "#18141d";
const LEN = 6;
const ND = true; // every animation here moves only opacity and transforms

/** Pieces that come in one after another when the sheet opens. */
function useStagger(n: number, still: boolean) {
  const vals = useRef(
    Array.from({ length: n }, () => new Animated.Value(still ? 1 : 0)),
  ).current;
  useEffect(() => {
    if (still) return;
    Animated.stagger(
      55,
      vals.map((v) =>
        Animated.spring(v, {
          toValue: 1,
          useNativeDriver: ND,
          damping: 18,
          stiffness: 170,
          mass: 0.9,
        }),
      ),
    ).start();
  }, [vals, still]);
  return (i: number) => ({
    opacity: vals[i],
    transform: [
      {
        translateY: vals[i].interpolate({
          inputRange: [0, 1],
          outputRange: [14, 0],
        }),
      },
    ],
  });
}

/** One box of the code. Pops when its digit arrives; the box to type in shows a blinking bar. */
function Box({
  ch,
  active,
  done,
  err,
  still,
}: {
  ch: string;
  active: boolean;
  done: boolean;
  err: boolean;
  still: boolean;
}) {
  const pop = useRef(new Animated.Value(1)).current;
  const blink = useRef(new Animated.Value(1)).current;
  const prev = useRef(ch);
  useEffect(() => {
    if (ch && !prev.current && !still) {
      pop.setValue(0.82);
      Animated.spring(pop, {
        toValue: 1,
        useNativeDriver: ND,
        damping: 11,
        stiffness: 260,
      }).start();
    }
    prev.current = ch;
  }, [ch, pop, still]);
  useEffect(() => {
    if (!active || still) {
      blink.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, {
          toValue: 0,
          duration: 480,
          delay: 260,
          useNativeDriver: ND,
        }),
        Animated.timing(blink, {
          toValue: 1,
          duration: 480,
          useNativeDriver: ND,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, blink, still]);
  return (
    <Animated.View
      style={[
        s.box,
        active && s.boxOn,
        !!ch && s.boxFull,
        done && s.boxDone,
        err && s.boxErr,
        { transform: [{ scale: pop }] },
      ]}
    >
      {ch ? (
        <Text style={s.boxT}>{ch}</Text>
      ) : active ? (
        <Animated.View style={[s.caret, { opacity: blink }]} />
      ) : null}
    </Animated.View>
  );
}

/**
 * The store's own sign-in, drawn by the app: a 6-digit code on WhatsApp, or Google.
 * No Shop button and no web page for the phone route. Calls onDone() once signed in.
 */
export default function SignInPanel({ onDone, title = "Sign in to see your orders" }: { onDone: () => void; title?: string }) {
  const DEMO = useRef(signInDemo()).current;
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [busy, setBusy] = useState<"" | "send" | "verify" | "google">("");
  const [note, setNote] = useState("");
  const [wait, setWait] = useState(0);
  const [bad, setBad] = useState(false);
  const [ok, setOk] = useState(false);
  const [canPaste, setCanPaste] = useState(false);
  const [still, setStill] = useState(false);
  const [ways, setWays] = useState<Ways | null>(null);
  const [via, setVia] = useState<"wa" | "mail">("wa");
  const [email, setEmail] = useState("");
  const alive = useRef(true);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((r) => alive.current && setStill(r))
      .catch(() => {});
    if (DEMO) {
      setWays({ whatsapp: true, email: true, google: true });
      if (DEMO === "code") {
        setPhone("9876543210");
        setTicket("demo");
        setWait(30);
        setStep("code");
      }
    } else
      signInWays().then((w) => {
        if (!alive.current) return;
        setWays(w);
        if (!w.whatsapp && w.email) setVia("mail");
      });
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // The sheet rises a little as it opens, then its parts follow one after another.
  const sheet = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(sheet, {
      toValue: 1,
      useNativeDriver: ND,
      damping: 20,
      stiffness: 160,
    }).start();
  }, [sheet]);
  const part = useStagger(6, still);

  // Moving between the number and the code: the old step slides out, the new one glides in.
  const fade = useRef(new Animated.Value(1)).current;
  const slide = useRef(new Animated.Value(0)).current;
  const go = useCallback(
    (to: Step, after?: () => void) => {
      if (still) {
        setStep(to);
        after?.();
        return;
      }
      const dir = to === "code" ? 1 : -1;
      Animated.parallel([
        Animated.timing(fade, {
          toValue: 0,
          duration: 140,
          easing: Easing.out(Easing.quad),
          useNativeDriver: ND,
        }),
        Animated.timing(slide, {
          toValue: -28 * dir,
          duration: 140,
          easing: Easing.out(Easing.quad),
          useNativeDriver: ND,
        }),
      ]).start(() => {
        setStep(to);
        slide.setValue(28 * dir);
        Animated.parallel([
          Animated.timing(fade, {
            toValue: 1,
            duration: 220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: ND,
          }),
          Animated.spring(slide, {
            toValue: 0,
            useNativeDriver: ND,
            damping: 18,
            stiffness: 190,
          }),
        ]).start();
        after?.();
      });
    },
    [fade, slide, still],
  );

  // A wrong code gives the boxes a short shake.
  const shake = useRef(new Animated.Value(0)).current;
  const doShake = useCallback(() => {
    if (still) return;
    shake.setValue(0);
    Animated.sequence(
      [10, -9, 7, -5, 3, 0].map((x) =>
        Animated.timing(shake, {
          toValue: x,
          duration: 45,
          useNativeDriver: ND,
        }),
      ),
    ).start();
  }, [shake, still]);

  const mail = via === "mail";
  const valid = mail ? !!emailOf(email) : !!indianMobile(phone);
  const askFor = mail
    ? "Enter the email you ordered with."
    : "Enter your 10-digit mobile number.";

  const send = useCallback(async () => {
    setNote("");
    if (!valid) {
      setNote(askFor);
      return;
    }
    setBusy("send");
    const r: Awaited<ReturnType<typeof sendWhatsAppCode>> = DEMO
      ? await new Promise((res) =>
          setTimeout(() => res({ ok: true, ticket: "demo" } as never), 700),
        )
      : mail
        ? await sendEmailCode(email)
        : await sendWhatsAppCode(phone);
    if (!alive.current) return;
    setBusy("");
    if (r.ok) {
      setTicket(r.ticket);
      setCode("");
      setBad(false);
      setWait(30);
      if (step === "code") setTimeout(() => codeRef.current?.focus(), 100);
      else go("code", () => setTimeout(() => codeRef.current?.focus(), 120));
    } else if (r.reason === "wait")
      setNote("Too many tries. Please wait a few minutes and try again.");
    else if (r.reason === "phone" || r.reason === "email") setNote(askFor);
    else setNote("We couldn't send the code. Please try again.");
  }, [phone, email, mail, valid, askFor, step, go]);

  // set at once (state updates later), so a paste and an autofill arriving together check the code once
  const checking = useRef(false);
  const verify = useCallback(
    async (c: string) => {
      if (checking.current) return;
      checking.current = true;
      setNote("");
      setBusy("verify");
      const r: Awaited<ReturnType<typeof verifyCode>> = DEMO
        ? await new Promise((res) =>
            setTimeout(
              () =>
                res(
                  (c === "111111"
                    ? { ok: false, reason: "code" }
                    : { ok: true }) as never,
                ),
              800,
            ),
          )
        : await verifyCode(ticket, c);
      checking.current = false;
      if (DEMO && r.ok) {
        setOk(true);
        return;
      }
      if (!alive.current) return;
      setBusy("");
      if (r.ok) {
        setOk(true);
        setTimeout(() => alive.current && onDone(), still ? 0 : 520);
        return;
      }
      setBad(true);
      doShake();
      if (r.reason === "code") {
        setNote(
          mail
            ? "That code isn't right. Check the email and try again."
            : "That code isn't right. Check WhatsApp and try again.",
        );
        setTimeout(() => {
          if (!alive.current) return;
          setCode("");
          setBad(false);
          codeRef.current?.focus();
        }, 650);
      } else if (r.reason === "expired")
        setNote("That code has expired. Ask for a new code.");
      else if (r.reason === "wait")
        setNote("Too many tries. Ask for a new code.");
      else setNote("We couldn't sign you in. Please try again.");
    },
    [ticket, onDone, doShake, still, mail],
  );

  const google = useCallback(async () => {
    setNote("");
    setBusy("google");
    const r = await signInWithGoogle();
    if (!alive.current) return;
    setBusy("");
    if (r.ok) onDone();
    else if (r.reason === "failed")
      setNote("Google sign-in didn't finish. Please try again.");
  }, [onDone]);

  const onCode = useCallback(
    (v: string) => {
      const c = v.replace(/\D/g, "").slice(0, LEN);
      setCode(c);
      setBad(false);
      if (c.length === LEN && busy !== "verify") verify(c);
    },
    [busy, verify],
  );

  // Coming back from WhatsApp with the code copied: Android fills it in by itself; both
  // systems also show a Paste button. iOS asks before an app reads what was copied, so it
  // reads only when the button is pressed.
  const tryClip = useCallback(
    async (fromTap: boolean) => {
      try {
        if (!fromTap && Platform.OS === "ios") {
          setCanPaste(await Clipboard.hasStringAsync());
          return;
        }
        const c = codeIn(await Clipboard.getStringAsync());
        if (!alive.current) return;
        setCanPaste(!!c);
        if (c && (fromTap || code.length === 0)) onCode(c);
        else if (fromTap)
          setNote(
            mail
              ? "Copy the 6-digit code from the email, then tap Paste."
              : "Copy the 6-digit code in WhatsApp, then tap Paste.",
          );
      } catch {
        /* nothing copied, or reading was refused */
      }
    },
    [code.length, onCode, mail],
  );
  useEffect(() => {
    if (step !== "code") return;
    tryClip(false);
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") tryClip(false);
    });
    return () => sub.remove();
  }, [step, tryClip]);

  const cardStyle = useMemo(
    () => ({
      opacity: sheet,
      transform: [
        {
          translateY: sheet.interpolate({
            inputRange: [0, 1],
            outputRange: [22, 0],
          }),
        },
        {
          scale: sheet.interpolate({
            inputRange: [0, 1],
            outputRange: [0.97, 1],
          }),
        },
      ],
    }),
    [sheet],
  );
  const stepStyle = { opacity: fade, transform: [{ translateX: slide }] };
  const shown = mail
    ? emailOf(email)
    : indianMobile(phone).replace("+91", "+91 ");
  const codeWay = !!ways && (ways.whatsapp || ways.email);
  const both = !!ways && ways.whatsapp && ways.email;

  // Mobile or email: a pill slides under the chosen tab.
  const [tabW, setTabW] = useState(0);
  const pill = useRef(new Animated.Value(0)).current;
  const pick = useCallback(
    (v: "wa" | "mail") => {
      if (v === via) return;
      setNote("");
      setVia(v);
      if (still) pill.setValue(v === "mail" ? 1 : 0);
      else
        Animated.spring(pill, {
          toValue: v === "mail" ? 1 : 0,
          useNativeDriver: ND,
          damping: 20,
          stiffness: 220,
        }).start();
    },
    [via, pill, still],
  );

  return (
    <KeyboardAvoidingView
      style={s.wrap}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Animated.View style={[s.card, cardStyle]}>
        <Animated.View style={part(0)}>
          <Image
            source={require("../../assets/logo.png")}
            style={s.logo}
            contentFit="contain"
            accessibilityLabel="MaxSmile"
          />
        </Animated.View>

        {!ways ? (
          <ActivityIndicator color={RED} style={{ marginVertical: 28 }} />
        ) : (
          <Animated.View style={stepStyle}>
            <Animated.View style={part(1)}>
              <Text style={s.h} accessibilityRole="header">
                {step === "phone"
                  ? title
                  : "Enter the 6-digit code"}
              </Text>
            </Animated.View>
            <Animated.View style={part(2)}>
              <Text style={s.p}>
                {!codeWay
                  ? "Use the Google account you ordered with."
                  : step === "code"
                    ? mail
                      ? `Sent to ${shown}`
                      : `Sent on WhatsApp to ${shown}`
                    : mail
                      ? "Use the email you ordered with. We'll send you a 6-digit code."
                      : "Use the mobile number you ordered with. We'll send a code on WhatsApp."}
              </Text>
            </Animated.View>

            {codeWay && step === "phone" ? (
              <Animated.View style={part(3)}>
                {both ? (
                  <View
                    style={s.tabs}
                    onLayout={(e) =>
                      setTabW((e.nativeEvent.layout.width - 8) / 2)
                    }
                    accessibilityRole="tablist"
                  >
                    {tabW > 0 ? (
                      <Animated.View
                        style={[
                          s.thumb,
                          {
                            width: tabW,
                            transform: [
                              {
                                translateX: pill.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0, tabW],
                                }),
                              },
                            ],
                          },
                        ]}
                      />
                    ) : null}
                    {(["wa", "mail"] as const).map((v) => (
                      <Pressable
                        key={v}
                        style={s.tab}
                        onPress={() => pick(v)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: via === v }}
                      >
                        <Text style={[s.tabT, via === v && s.tabOn]}>
                          {v === "wa" ? "Mobile number" : "Email"}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {mail ? (
                  <View style={s.field}>
                    <TextInput
                      style={[s.input, s.inputMail]}
                      value={email}
                      onChangeText={(v) =>
                        setEmail(v.replace(/\s/g, "").slice(0, 120))
                      }
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="Email address"
                      placeholderTextColor="#9a929f"
                      returnKeyType="done"
                      onSubmitEditing={send}
                      accessibilityLabel="Email address"
                    />
                  </View>
                ) : (
                  <View style={s.field}>
                    <Text style={s.cc}>+91</Text>
                    <View style={s.sep} />
                    <TextInput
                      style={s.input}
                      value={phone}
                      onChangeText={(v) =>
                        setPhone(v.replace(/[^\d]/g, "").slice(0, 10))
                      }
                      keyboardType="phone-pad"
                      textContentType="telephoneNumber"
                      autoComplete="tel"
                      placeholder="Mobile number"
                      placeholderTextColor="#9a929f"
                      maxLength={10}
                      returnKeyType="done"
                      onSubmitEditing={send}
                      accessibilityLabel="Mobile number"
                    />
                  </View>
                )}
                <Pressable
                  style={({ pressed }) => [
                    s.btn,
                    (!valid || busy !== "") && s.btnOff,
                    pressed && s.pressed,
                  ]}
                  onPress={send}
                  disabled={busy !== ""}
                  accessibilityRole="button"
                >
                  {busy === "send" ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={s.btnT}>
                      {mail ? "Email me a code" : "Get code on WhatsApp"}
                    </Text>
                  )}
                </Pressable>
              </Animated.View>
            ) : null}

            {codeWay && step === "code" ? (
              <View>
                <Animated.View
                  style={[s.boxes, { transform: [{ translateX: shake }] }]}
                >
                  {Array.from({ length: LEN }, (_, i) => (
                    <Box
                      key={i}
                      ch={code[i] || ""}
                      active={
                        !ok &&
                        busy !== "verify" &&
                        i === Math.min(code.length, LEN - 1) &&
                        code.length < LEN
                      }
                      done={ok}
                      err={bad}
                      still={still}
                    />
                  ))}
                  {/* One real input over the boxes keeps the keyboard's code suggestion working */}
                  <TextInput
                    ref={codeRef}
                    style={s.ghost}
                    value={code}
                    onChangeText={onCode}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="sms-otp"
                    maxLength={LEN}
                    caretHidden
                    autoFocus
                    editable={!ok}
                    accessibilityLabel="6-digit code"
                  />
                </Animated.View>
                <View style={s.status}>
                  {busy === "verify" ? (
                    <View style={s.rowC}>
                      <ActivityIndicator color={RED} size="small" />
                      <Text style={s.statusT}>Checking the code</Text>
                    </View>
                  ) : ok ? (
                    <Text style={[s.statusT, s.okT]}>Signed in</Text>
                  ) : canPaste ? (
                    <Pressable
                      onPress={() => tryClip(true)}
                      style={({ pressed }) => [s.paste, pressed && s.pressed]}
                      accessibilityRole="button"
                    >
                      <Text style={s.pasteT}>Paste code</Text>
                    </Pressable>
                  ) : null}
                </View>
                <View style={s.row}>
                  <Pressable
                    onPress={() => {
                      setNote("");
                      setCode("");
                      go("phone");
                    }}
                    hitSlop={10}
                    accessibilityRole="button"
                  >
                    <Text style={s.link}>
                      {mail ? "Change email" : "Change number"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={send}
                    disabled={wait > 0 || busy !== ""}
                    hitSlop={10}
                    accessibilityRole="button"
                  >
                    <Text style={[s.link, wait > 0 && s.linkOff]}>
                      {wait > 0
                        ? `Resend in 0:${String(wait).padStart(2, "0")}`
                        : "Resend code"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </Animated.View>
        )}

        {note ? <Text style={s.err}>{note}</Text> : null}

        {ways && ways.google && step === "phone" ? (
          <Animated.View style={part(4)}>
            {codeWay ? (
              <View style={s.or}>
                <View style={s.line} />
                <Text style={s.orT}>or</Text>
                <View style={s.line} />
              </View>
            ) : null}
            <Pressable
              style={({ pressed }) => [s.gbtn, pressed && s.pressed]}
              onPress={google}
              disabled={busy !== ""}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
            >
              {busy === "google" ? (
                <ActivityIndicator color={RED} />
              ) : (
                <>
                  <Image
                    source={require("../../assets/icons/google-g.png")}
                    style={s.g}
                    contentFit="contain"
                  />
                  <Text style={s.gT}>Continue with Google</Text>
                </>
              )}
            </Pressable>
          </Animated.View>
        ) : null}
        <Animated.View style={part(5)}>
          <Text style={s.small}>
            Your orders from the app and the website show here.
          </Text>
        </Animated.View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: "#f6f1ec",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#e6e0db",
    shadowColor: "#2a1a10",
    shadowOpacity: 0.08,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  logo: { width: 132, height: 53, alignSelf: "center", marginBottom: 16 },
  h: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    color: INK,
    textAlign: "center",
  },
  p: {
    fontSize: 14.5,
    lineHeight: 21,
    color: "#5f5866",
    textAlign: "center",
    marginTop: 6,
    marginBottom: 20,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#d9d2cc",
    paddingHorizontal: 14,
    backgroundColor: "#fff",
  },
  cc: { fontSize: 16, fontWeight: "600", color: INK },
  sep: {
    width: 1,
    height: 24,
    backgroundColor: "#e6e0db",
    marginHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: INK,
    paddingVertical: 0,
    letterSpacing: 0.4,
  },
  inputMail: { letterSpacing: 0 },
  tabs: {
    flexDirection: "row",
    height: 40,
    borderRadius: 11,
    backgroundColor: "#f3eeea",
    padding: 4,
    marginBottom: 12,
  },
  thumb: {
    position: "absolute",
    top: 4,
    left: 4,
    bottom: 4,
    borderRadius: 8,
    backgroundColor: "#fff",
    shadowColor: "#2a1a10",
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center" },
  tabT: { fontSize: 14, fontWeight: "500", color: "#6f6660" },
  tabOn: { color: INK, fontWeight: "600" },
  boxes: { flexDirection: "row", marginHorizontal: -4, position: "relative" },
  box: {
    flex: 1,
    maxWidth: 54,
    marginHorizontal: 4,
    height: 54,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#d9d2cc",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { borderColor: RED, borderWidth: 1.5 },
  boxFull: { borderColor: "#b9b0a9", backgroundColor: "#fbf9f7" },
  boxDone: { borderColor: "#1f8a4c", backgroundColor: "#f1faf4" },
  boxErr: { borderColor: "#b3261e", backgroundColor: "#fdf3f2" },
  boxT: { fontSize: 22, fontWeight: "700", color: INK },
  caret: { width: 2, height: 22, borderRadius: 1, backgroundColor: RED },
  ghost: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.011,
    color: "transparent",
    fontSize: 1,
  },
  status: {
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  rowC: { flexDirection: "row", alignItems: "center" },
  statusT: { fontSize: 14, color: "#5f5866", marginLeft: 8 },
  okT: { color: "#1f8a4c", fontWeight: "700", marginLeft: 0 },
  paste: {
    paddingHorizontal: 16,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#fbeceb",
    justifyContent: "center",
  },
  pasteT: { color: RED, fontSize: 14, fontWeight: "700" },
  btn: {
    marginTop: 14,
    height: 52,
    borderRadius: 12,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOff: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.92 },
  btnT: { color: "#fff", fontSize: 16, fontWeight: "700" },
  row: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  link: { color: RED, fontSize: 14, fontWeight: "700" },
  linkOff: { color: "#9a929f" },
  err: {
    color: "#b3261e",
    fontSize: 13.5,
    marginTop: 12,
    textAlign: "center",
    lineHeight: 19,
  },
  or: { flexDirection: "row", alignItems: "center", marginVertical: 20 },
  line: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#d9d2cc",
  },
  orT: { marginHorizontal: 12, color: "#7a7280", fontSize: 13.5 },
  gbtn: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#d9d2cc",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  g: { width: 20, height: 20, marginRight: 10 },
  gT: { fontSize: 15.5, fontWeight: "600", color: INK },
  small: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#7a7280",
    textAlign: "center",
    marginTop: 16,
  },
});
