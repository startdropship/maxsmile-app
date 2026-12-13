// WCAG contrast helpers. Every text colour drawn on a theme colour is picked here,
// so no theme can put dark text on a dark background or light text on a light one.
export const INK = '#18141d';
export const WHITE = '#ffffff';

const luminance = (hex: string) => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(h.substr(i, 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** White or ink text, whichever reads better on `bg` (white wins when it passes 4.5:1). */
export const onColor = (bg: string) =>
  contrast(bg, WHITE) >= 4.5 ? WHITE : contrast(bg, INK) >= contrast(bg, WHITE) ? INK : WHITE;

/** First candidate that passes 4.5:1 on `bg`, else ink. Used for coloured text on light surfaces. */
export const textOn = (candidates: string[], bg: string) =>
  candidates.find((c) => contrast(c, bg) >= 4.5) ?? INK;

const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

/**
 * Makes sure white or ink text passes 4.5:1 on `bg`. If neither does (mid-tone colours),
 * the colour is darkened a little at a time until white passes. App Manager colours go
 * through this too, so the team can't pick a colour that makes text hard to read.
 */
export const readable = (bg: string) => {
  let h = bg.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  let [r, g, b] = [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
  let out = `#${h}`;
  for (let i = 0; i < 20 && Math.max(contrast(out, WHITE), contrast(out, INK)) < 4.5; i++) {
    r *= 0.94; g *= 0.94; b *= 0.94;
    out = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
  }
  return out;
};
