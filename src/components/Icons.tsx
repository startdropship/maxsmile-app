import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Line icons for the account pages, drawn on a 24-unit grid with a 1.8 stroke. */
type P = { size?: number; color?: string };
const base = (size: number, color: string, children: React.ReactNode) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </Svg>
);

export const IconBox = ({ size = 22, color = '#18141d' }: P) =>
  base(size, color, (
    <>
      <Path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
      <Path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
    </>
  ));
export const IconPin = ({ size = 22, color = '#18141d' }: P) =>
  base(size, color, (
    <>
      <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <Circle cx={12} cy={10} r={2.4} />
    </>
  ));
export const IconCoin = ({ size = 22, color = '#18141d' }: P) =>
  base(size, color, (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M9 8.5h6M9 11.5h6M10.5 8.5c2.6 0 3.2 3 0 3l3.5 4" />
    </>
  ));
export const IconChat = ({ size = 22, color = '#18141d' }: P) =>
  base(size, color, (
    <>
      <Path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.2A7.5 7.5 0 1 1 20 12z" />
      <Path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
    </>
  ));
export const IconReturn = ({ size = 22, color = '#18141d' }: P) =>
  base(size, color, (
    <>
      <Path d="M4 9h11a5 5 0 0 1 0 10H8" />
      <Path d="M8 5 4 9l4 4" />
    </>
  ));
export const IconLogout = ({ size = 22, color = '#18141d' }: P) =>
  base(size, color, (
    <>
      <Path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14" />
      <Path d="M10 8l-4 4 4 4M6 12h10" />
    </>
  ));
export const IconPhone = ({ size = 16, color = '#5f5866' }: P) =>
  base(size, color, <Rect x={7} y={3} width={10} height={18} rx={2} />);
export const IconMail = ({ size = 16, color = '#5f5866' }: P) =>
  base(size, color, (
    <>
      <Rect x={3.5} y={5.5} width={17} height={13} rx={2} />
      <Path d="m4 7 8 6 8-6" />
    </>
  ));
export const IconCamera = ({ size = 20, color = '#18141d' }: P) =>
  base(size, color, (
    <>
      <Path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <Circle cx={12} cy={13} r={3.3} />
    </>
  ));
export const IconPlus = ({ size = 18, color = '#ca0914' }: P) => base(size, color, <Path d="M12 5v14M5 12h14" />);
export const IconSend = ({ size = 20, color = '#fff' }: P) =>
  base(size, color, (
    <>
      <Path d="M21 3 10.5 13.5" />
      <Path d="M21 3 14.5 21l-4-7.5L3 9.5z" />
    </>
  ));
export const IconShield = ({ size = 16, color = '#1f8a4c' }: P) =>
  base(size, color, (
    <>
      <Path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z" />
      <Path d="m9 12 2.2 2.2L15.5 10" />
    </>
  ));
