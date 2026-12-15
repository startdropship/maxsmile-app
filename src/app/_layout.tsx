import { Stack } from 'expo-router';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { startSeasonIcon } from '../lib/seasonIcon';

export default function RootLayout() {
  // Seasonal home-screen icon (store builds only; a no-op in Expo Go and on the web).
  useEffect(() => startSeasonIcon(), []);
  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f6f1ec' } }} />
    </SafeAreaProvider>
  );
}
