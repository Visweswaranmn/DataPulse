import { createContext, useContext } from 'react';

export type ThemeMode    = 'light' | 'dark' | 'system';
export type AccentColor  = 'indigo' | 'blue' | 'violet' | 'emerald' | 'rose' | 'amber';

export const ACCENT_COLORS: AccentColor[] = ['indigo', 'blue', 'violet', 'emerald', 'rose', 'amber'];

export interface ThemePrefs {
  mode:         ThemeMode;
  accent:       AccentColor;
  highContrast: boolean;
}

export interface ThemeContextValue extends ThemePrefs {
  /** The actually-applied dark/light state, resolving 'system' against the OS preference. */
  resolvedDark:    boolean;
  setMode:         (mode: ThemeMode) => void;
  setAccent:       (accent: AccentColor) => void;
  setHighContrast: (value: boolean) => void;
}

export const STORAGE_KEY = 'dp_theme_prefs';
export const DEFAULT_PREFS: ThemePrefs = { mode: 'system', accent: 'indigo', highContrast: false };

export const loadThemePrefs = (): ThemePrefs => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<ThemePrefs>;
    return {
      mode:         (['light', 'dark', 'system'] as ThemeMode[]).includes(parsed.mode as ThemeMode) ? parsed.mode! : 'system',
      accent:       ACCENT_COLORS.includes(parsed.accent as AccentColor) ? parsed.accent! : 'indigo',
      highContrast: !!parsed.highContrast,
    };
  } catch {
    return DEFAULT_PREFS;
  }
};

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
};
