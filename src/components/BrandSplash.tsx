import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

// The branded opening screen, shown while the shop page loads behind it.
// It never holds the app back: it fades out as soon as the page is ready, and after
// 2.5 seconds at the most even if the page is still loading. The native splash
// (app.json, expo-splash-screen) uses the same red and logo, so there is no white flash.
const BRAND = '#ca0914';
const LOGO = require('../../assets/logo-w.png');

export function BrandSplash({ ready, tagline }: { ready: boolean; tagline?: string }) {
  const [gone, setGone] = useState(false);
  const logo = useRef(new Animated.Value(0)).current;
  const smile = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const shownAt = useRef(Date.now());
  const started = useRef(false);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logo, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.timing(smile, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    const cap = setTimeout(() => out(), 2500);
    return () => clearTimeout(cap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return;
    // let the logo finish its pop (at most ~0.5 s after launch), then hand over
    const wait = Math.max(0, 520 - (Date.now() - shownAt.current));
    const t = setTimeout(() => out(), wait);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  function out() {
    if (started.current) return;
    started.current = true;
    Animated.timing(fade, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => setGone(true));
  }

  if (gone) return null;
  const scale = logo.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] });
  return (
    <Animated.View pointerEvents="none" style={[s.root, { opacity: fade }]} testID="brand-splash">
      <Animated.View style={{ opacity: logo, transform: [{ scale }] }}>
        <Image source={LOGO} style={s.logo} contentFit="contain" />
      </Animated.View>
      <Animated.View style={{ opacity: smile, transform: [{ translateY: smile.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
        <Text style={s.tag}>{tagline || 'Everyday deals, delivered with a smile'}</Text>
      </Animated.View>
      <View style={s.foot}>
        <View style={s.dot} />
        <View style={[s.dot, { opacity: 0.7 }]} />
        <View style={[s.dot, { opacity: 0.4 }]} />
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: BRAND, alignItems: 'center', justifyContent: 'center', zIndex: 50 },
  logo: { width: 220, height: 88 },
  tag: { color: '#fff', opacity: 0.92, fontSize: 14, fontWeight: '600', marginTop: 14, letterSpacing: 0.2 },
  foot: { position: 'absolute', bottom: 64, flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
});
