import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

/**
 * Small header toggle for the common light/dark case. Clicking always sets an
 * explicit mode (never re-enters 'system') — the fuller 3-way + accent picker
 * still lives in Settings → Appearance for users who want that control.
 */
const ThemeToggle = () => {
  const { resolvedDark, setMode } = useTheme();

  return (
    <button
      onClick={() => setMode(resolvedDark ? 'light' : 'dark')}
      aria-label={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="relative grid place-items-center w-9 h-9 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors shrink-0"
    >
      <Sun className={`absolute w-[18px] h-[18px] transition-all duration-300 ${resolvedDark ? 'scale-0 -rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100'}`} />
      <Moon className={`absolute w-[18px] h-[18px] transition-all duration-300 ${resolvedDark ? 'scale-100 rotate-0 opacity-100' : 'scale-0 rotate-90 opacity-0'}`} />
    </button>
  );
};

export default ThemeToggle;
