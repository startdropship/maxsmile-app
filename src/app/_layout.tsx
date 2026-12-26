import { Stack } from 'expo-router';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { startAppSettings } from '../lib/appSettings';
import { startSeasonIcon } from '../lib/seasonIcon';
import { trackAppOpen } from '../lib/analytics';
import { startPush } from '../lib/push';

export default function RootLayout() {
  useEffect(() => {
    // Settings from Shopify admin (theme, banners, home sections, festivals): the copy kept on
    // the phone at once, then a fresh one. Without a Storefront token the app runs on defaults.
    const stopSettings = startAppSettings();
    // Seasonal home-screen icon (store builds only; a no-op in Expo Go and on the web).
    const stopIcon = startSeasonIcon();
    // Firebase analytics and order notifications (store builds only; no-ops in Expo Go).
    trackAppOpen();
    startPush();
    return () => {
      stopSettings();
      stopIcon();
    };
  }, []);
  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f6f1ec' } }} />
    </SafeAreaProvider>
  );
}
