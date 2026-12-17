import { Image } from "expo-image";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  indianMobile,
  sendWhatsAppCode,
  signInWays,
  signInWithGoogle,
  verifyWhatsAppCode,
} from "../lib/msAuth";

type Step = "phone" | "code";
const RED = "#ca0914";

/**
 * The store's own sign-in, drawn by the app: a 6-digit code on WhatsApp, or Google.
 * No Shop button and no web page for the phone route. Calls onDone() once signed in.
 */
export default function SignInPanel({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [busy, setBusy] = useState<"" | "send" | "verify" | "google">("");
  const [note, setNote] = useState("");
  const [wait, setWait] = useState(0);
  const alive = useRef(true);
  const [ways, setWays] = useState<{
    whatsapp: boolean;
    google: boolean;
  } | null>(null);
  useEffect(() => {
    signInWays().then((w) => alive.current && setWays(w));
  }, []);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const valid = !!indianMobile(phone);

  const send = useCallback(async () => {
    setNote("");
    if (!indianMobile(phone)) {
      setNote("Enter your 10-digit mobile number.");
      return;
    }
    setBusy("send");
    const r = await sendWhatsAppCode(phone);
    if (!alive.current) return;
    setBusy("");
    if (r.ok) {
      setTicket(r.ticket);
      setCode("");
      setStep("code");
      setWait(30);
      setTimeout(() => codeRef.current?.focus(), 250);
    } else if (r.reason === "wait")
      setNote("Too many tries. Please wait a few minutes and try again.");
    else if (r.reason === "phone")
      setNote("Enter your 10-digit mobile number.");
    else setNote("We couldn't send the code. Please try again.");
  }, [phone]);

  const verify = useCallback(
    async (c: string) => {
      setNote("");
      setBusy("verify");
      const r = await verifyWhatsAppCode(ticket, c);
      if (!alive.current) return;
      setBusy("");
      if (r.ok) onDone();
      else if (r.reason === "code")
        setNote("That code isn't right. Check WhatsApp and try again.");
      else if (r.reason === "wait")
        setNote("Too many tries. Ask for a new code.");
      else setNote("We couldn't sign you in. Please try again.");
    },
    [ticket, onDone],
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

  const onCode = (v: string) => {
    const c = v.replace(/\D/g, "").slice(0, 6);
    setCode(c);
    if (c.length === 6 && busy !== "verify") verify(c);
  };

  return (
    <KeyboardAvoidingView
      style={s.wrap}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={s.card}>
        <Image
          source={require("../../assets/logo.png")}
          style={s.logo}
          contentFit="contain"
          accessibilityLabel="MaxSmile"
        />
        <Text style={s.h}>
          {step === "phone" ? "Sign in to see your orders" : "Enter the code"}
        </Text>
        {!ways ? (
          <ActivityIndicator color={RED} style={{ marginVertical: 24 }} />
        ) : !ways.whatsapp ? (
          <Text style={s.p}>
            Sign in with the Google account you use for MaxSmile orders.
          </Text>
        ) : (
          <>
            <Text style={s.p}>
              {step === "phone"
                ? "Use the mobile number you order with. We send a 6-digit code on WhatsApp."
                : `We sent a 6-digit code on WhatsApp to ${indianMobile(phone).replace("+91", "+91 ")}.`}
            </Text>

            {step === "phone" ? (
              <>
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
                <Pressable
                  style={[s.btn, (!valid || busy !== "") && s.btnOff]}
                  onPress={send}
                  disabled={busy !== ""}
                  accessibilityRole="button"
                >
                  {busy === "send" ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={s.btnT}>Get code on WhatsApp</Text>
                  )}
                </Pressable>
              </>
            ) : (
              <>
                <TextInput
                  ref={codeRef}
                  style={[s.field, s.code]}
                  value={code}
                  onChangeText={onCode}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="sms-otp"
                  placeholder="6-digit code"
                  placeholderTextColor="#9a929f"
                  maxLength={6}
                  accessibilityLabel="6-digit code"
                />
                <Pressable
                  style={[
                    s.btn,
                    (code.length !== 6 || busy !== "") && s.btnOff,
                  ]}
                  onPress={() => verify(code)}
                  disabled={code.length !== 6 || busy !== ""}
                  accessibilityRole="button"
                >
                  {busy === "verify" ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={s.btnT}>Verify and sign in</Text>
                  )}
                </Pressable>
                <View style={s.row}>
                  <Pressable
                    onPress={() => (setStep("phone"), setNote(""))}
                    hitSlop={10}
                    accessibilityRole="button"
                  >
                    <Text style={s.link}>Change number</Text>
                  </Pressable>
                  <Pressable
                    onPress={send}
                    disabled={wait > 0 || busy !== ""}
                    hitSlop={10}
                    accessibilityRole="button"
                  >
                    <Text style={[s.link, wait > 0 && s.linkOff]}>
                      {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </>
        )}

        {note ? <Text style={s.err}>{note}</Text> : null}

        {ways && ways.whatsapp && ways.google ? (
          <View style={s.or}>
            <View style={s.line} />
            <Text style={s.orT}>or</Text>
            <View style={s.line} />
          </View>
        ) : null}
        {ways && ways.google ? (
          <Pressable
            style={s.gbtn}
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
        ) : null}
        <Text style={s.small}>
          Your orders from the app and the website show here.
        </Text>
      </View>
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
    borderRadius: 18,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#e6e0db",
  },
  logo: { width: 132, height: 53, alignSelf: "center", marginBottom: 14 },
  h: { fontSize: 20, fontWeight: "700", color: "#18141d", textAlign: "center" },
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
  cc: { fontSize: 16, fontWeight: "600", color: "#18141d" },
  sep: {
    width: 1,
    height: 24,
    backgroundColor: "#e6e0db",
    marginHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: "#18141d",
    paddingVertical: 0,
    letterSpacing: 0.4,
  },
  code: {
    fontSize: 20,
    letterSpacing: 6,
    textAlign: "center",
    color: "#18141d",
    fontWeight: "600",
  },
  btn: {
    marginTop: 14,
    height: 52,
    borderRadius: 12,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOff: { opacity: 0.5 },
  btnT: { color: "#fff", fontSize: 16, fontWeight: "700" },
  row: { flexDirection: "row", justifyContent: "space-between", marginTop: 14 },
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
  gT: { fontSize: 15.5, fontWeight: "600", color: "#18141d" },
  small: {
    fontSize: 12.5,
    color: "#7a7280",
    textAlign: "center",
    marginTop: 16,
  },
});
