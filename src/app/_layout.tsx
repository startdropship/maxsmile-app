import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CartProvider } from '../lib/cart';
import { DeliveryProvider } from '../lib/delivery';
import { ThemeProvider } from '../theme/ThemeContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DeliveryProvider>
          <CartProvider>
            <StatusBar style="auto" />
            <Stack screenOptions={{ headerTintColor: '#1d1a20', headerTitleStyle: { fontWeight: '800' }, headerBackTitle: 'Back' }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="product/[id]" options={{ title: '' }} />
              <Stack.Screen name="category/[id]" options={{ title: 'Category' }} />
              <Stack.Screen name="cart" options={{ title: 'My cart' }} />
              <Stack.Screen name="checkout" options={{ title: 'Secure checkout' }} />
              <Stack.Screen name="search" options={{ title: 'Search' }} />
              <Stack.Screen name="points" options={{ title: 'MaxSmile points' }} />
              <Stack.Screen name="return-policy" options={{ title: 'Returns and replacement' }} />
              <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
              <Stack.Screen name="refer" options={{ title: 'Refer and earn' }} />
            </Stack>
          </CartProvider>
        </DeliveryProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
