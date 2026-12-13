import React, { createContext, useContext, useMemo, useState } from 'react';
import { THEMES, Theme, autoTheme } from './themes';

/**
 * Which theme is live. In the live app `mode`, `manualTheme`, `lead` and the Mega Deals
 * window come from the App Manager metaobject `app_settings` (read through the Storefront API).
 */
type Settings = { mode: 'auto' | 'manual'; manualTheme: string; lead: number; megaLive: boolean; previewDate?: string };

type Ctx = { theme: Theme; settings: Settings; setSettings: (s: Partial<Settings>) => void };

const ThemeCtx = createContext<Ctx | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [settings, set] = useState<Settings>({ mode: 'auto', manualTheme: 'default', lead: 15, megaLive: false });
  const value = useMemo<Ctx>(() => {
    const now = settings.previewDate ? new Date(`${settings.previewDate}T09:00:00`) : new Date();
    const id = settings.megaLive ? 'mega' : settings.mode === 'auto' ? autoTheme(now, settings.lead) : settings.manualTheme;
    return { theme: THEMES[id] ?? THEMES.default, settings, setSettings: (s) => set((o) => ({ ...o, ...s })) };
  }, [settings]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => {
  const c = useContext(ThemeCtx);
  if (!c) throw new Error('useTheme must be used inside ThemeProvider');
  return c;
};
