import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ThemeContext, loadThemePrefs, type ThemeContextValue, type ThemePrefs, STORAGE_KEY } from './useTheme';

/**
 * Theme preferences are intentionally client-only (localStorage), the same
 * as virtually every SaaS dashboard — no backend model needed. Mounted once
 * at the app root so the context is available everywhere, but the resulting
 * .dark / [data-accent] / .high-contrast classes are only ever applied to
 * the authenticated app shell (DashboardLayout / AdminLayout), not public
 * marketing/auth pages — see index.css's THEME SYSTEM section.
 */
export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [prefs, setPrefs] = useState<ThemePrefs>(loadThemePrefs);
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs]);

  const resolvedDark = prefs.mode === 'dark' || (prefs.mode === 'system' && systemDark);

  const value = useMemo<ThemeContextValue>(() => ({
    ...prefs,
    resolvedDark,
    setMode:         (mode) => setPrefs((p) => ({ ...p, mode })),
    setAccent:       (accent) => setPrefs((p) => ({ ...p, accent })),
    setHighContrast: (highContrast) => setPrefs((p) => ({ ...p, highContrast })),
  }), [prefs, resolvedDark]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
