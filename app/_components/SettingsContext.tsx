'use client';

import type { Appearance, Theme } from '@/prisma/generated/enums';
import { createContext, useContext } from 'react';

export type Settings = {
  theme: Theme;
  appearance: Appearance;
  /** Of the names of titles. */
  language: { name: string; iso_639_1: string | null; iso_639_2: string };
};
const SettingsContext = createContext<Settings | null>(null);

export function SettingsProvider({
  settings,
  children,
}: {
  settings: Settings;
  children: React.ReactNode;
}) {
  return (
    <SettingsContext.Provider value={settings}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
