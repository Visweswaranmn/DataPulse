import { motion } from 'framer-motion';
import { Sun, Moon, Monitor, Check, ToggleLeft, ToggleRight, Eye } from 'lucide-react';
import { useTheme, ACCENT_COLORS, type ThemeMode, type AccentColor } from '../../hooks/useTheme';

const MODE_OPTIONS: { key: ThemeMode; label: string; icon: typeof Sun; hint: string }[] = [
  { key: 'light',  label: 'Light',  icon: Sun,     hint: 'Always light' },
  { key: 'dark',   label: 'Dark',   icon: Moon,    hint: 'Always dark' },
  { key: 'system', label: 'System', icon: Monitor, hint: 'Match your device' },
];

const ACCENT_META: Record<AccentColor, { label: string; hex: string }> = {
  indigo:  { label: 'Indigo',  hex: '#4F46E5' },
  blue:    { label: 'Blue',    hex: '#2563EB' },
  violet:  { label: 'Violet',  hex: '#7C3AED' },
  emerald: { label: 'Emerald', hex: '#059669' },
  rose:    { label: 'Rose',    hex: '#E11D48' },
  amber:   { label: 'Amber',   hex: '#D97706' },
};

const AppearanceCard = () => {
  const { mode, accent, highContrast, resolvedDark, setMode, setAccent, setHighContrast } = useTheme();

  return (
    <div className="card shadow-soft p-6">
      <div className="mb-5 pb-4 border-b border-gray-100">
        <h2 className="text-gray-900 font-semibold text-base">Appearance</h2>
        <p className="text-gray-500 text-sm mt-1">
          Applies to the app — sign-in and marketing pages keep the standard light look.
        </p>
      </div>

      {/* Theme mode */}
      <div className="mb-6">
        <p className="text-xs font-medium text-gray-700 mb-2.5">Theme</p>
        <div className="grid grid-cols-3 gap-2.5">
          {MODE_OPTIONS.map(({ key, label, icon: Icon, hint }) => {
            const active = mode === key;
            return (
              <button
                key={key}
                onClick={() => setMode(key)}
                aria-pressed={active}
                className={`flex flex-col items-center gap-1.5 px-3 py-3.5 rounded-xl border transition-colors ${
                  active ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-sm font-medium">{label}</span>
                <span className="text-[10px] text-gray-400">{hint}</span>
              </button>
            );
          })}
        </div>
        {mode === 'system' && (
          <p className="text-[11px] text-gray-400 mt-2">
            Currently resolves to <strong className="text-gray-600">{resolvedDark ? 'Dark' : 'Light'}</strong> based on your device.
          </p>
        )}
      </div>

      {/* Accent color */}
      <div className="mb-6">
        <p className="text-xs font-medium text-gray-700 mb-2.5">Accent color</p>
        <div className="flex flex-wrap gap-3">
          {ACCENT_COLORS.map((key) => {
            const meta = ACCENT_META[key];
            const active = accent === key;
            return (
              <button
                key={key}
                onClick={() => setAccent(key)}
                aria-pressed={active}
                aria-label={meta.label}
                title={meta.label}
                className="relative w-9 h-9 rounded-full flex items-center justify-center transition-transform hover:scale-110"
                style={{ backgroundColor: meta.hex }}
              >
                {active && (
                  <motion.span
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="absolute inset-0 rounded-full ring-2 ring-offset-2 ring-gray-900"
                  />
                )}
                {active && <Check className="w-4 h-4 text-white relative z-10" strokeWidth={3} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* High contrast */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-start gap-2.5">
          <Eye className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-gray-900">High contrast</p>
            <p className="text-xs text-gray-400">Stronger text contrast, thicker borders and focus rings.</p>
          </div>
        </div>
        <button onClick={() => setHighContrast(!highContrast)} aria-pressed={highContrast} aria-label="Toggle high contrast" className="shrink-0">
          {highContrast ? <ToggleRight className="w-8 h-8 text-indigo-600" /> : <ToggleLeft className="w-8 h-8 text-gray-300" />}
        </button>
      </div>
    </div>
  );
};

export default AppearanceCard;
