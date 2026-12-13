import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { useTheme } from '../../theme/ThemeContext';

type Name = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: Name) => ({ color, focused }: { color: import('react-native').ColorValue; focused: boolean }) => (
  <Ionicons name={(focused ? name : `${name}-outline`) as Name} size={22} color={color as string} />
);

export default function TabsLayout() {
  const { theme } = useTheme();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.on.brandText, tabBarInactiveTintColor: '#5c5560', tabBarLabelStyle: { fontSize: 11, fontWeight: '700' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="categories" options={{ title: 'Categories', tabBarIcon: icon('grid') }} />
      <Tabs.Screen name="videos" options={{ title: 'Shop videos', tabBarIcon: icon('play-circle') }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
