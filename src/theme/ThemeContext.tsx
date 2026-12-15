import React, { createContext, useContext, useMemo, useState } from 'react';
import { THEMES, Theme } from './themes';
import { themeOn, useHomeSettings } from '../lib/appSettings';

/**
 * Which theme is live for the native screens. In auto mode it follows the same rule as the
 * shopper page: "Theme to show" from the Shopify `app_settings` entry while it applies, else the
 * festival calendar (built-in dates plus `app_festival` entries), else the season. `manualTheme`,
 * `megaLive` and `previewDate` are for test builds only.
 */
type Settings = { mode: 'auto' | 'manual'; manualTheme: string; lead: number; megaLive: boolean; previewDate?: string };

type Ctx = { theme: Theme; settings: Settings; setSettings: (s: Partial<Settings>) => void };

const ThemeCtx = createContext<Ctx | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [settings, set] = useState<Settings>({ mode: 'auto', manualTheme: 'default', lead: 15, megaLive: false });
  const home = useHomeSettings();
  const value = useMemo<Ctx>(() => {
    const now = settings.previewDate ? new Date(`${settings.previewDate}T09:00:00`) : new Date();
    const id = settings.megaLive ? 'mega' : settings.mode === 'auto' ? themeOn(now, home, settings.lead) : settings.manualTheme;
    return { theme: THEMES[id] ?? THEMES.default, settings, setSettings: (s) => set((o) => ({ ...o, ...s })) };
  }, [settings, home]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => {
  const c = useContext(ThemeCtx);
  if (!c) throw new Error('useTheme must be used inside ThemeProvider');
  return c;
};
