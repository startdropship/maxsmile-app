import React from 'react';
import { View } from 'react-native';

/** Small line icons drawn with plain views, so no icon font has to load. */
export function Chevron({ dir = 'right', size = 9, color = '#1c1b1f', w = 2 }: { dir?: 'left' | 'right'; size?: number; color?: string; w?: number }) {
  return (
    <View style={{ width: size + 6, height: size + 6, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          borderLeftWidth: w,
          borderBottomWidth: w,
          borderColor: color,
          transform: [{ translateX: dir === 'left' ? 2 : -2 }, { rotate: dir === 'left' ? '45deg' : '-135deg' }],
        }}
      />
    </View>
  );
}

export function Tick({ color = '#fff' }: { color?: string }) {
  return <View style={{ width: 4, height: 7, borderRightWidth: 1.6, borderBottomWidth: 1.6, borderColor: color, transform: [{ translateY: -1 }, { rotate: '45deg' }] }} />;
}

export function Cross({ color = '#fff' }: { color?: string }) {
  const bar = { position: 'absolute' as const, width: 8, height: 1.6, backgroundColor: color };
  return (
    <View style={{ width: 8, height: 8, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[bar, { transform: [{ rotate: '45deg' }] }]} />
      <View style={[bar, { transform: [{ rotate: '-45deg' }] }]} />
    </View>
  );
}
