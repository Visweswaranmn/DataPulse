import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Menu, Search } from 'lucide-react';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import ThemeToggle from './ThemeToggle';
import CommandPalette from '../search/CommandPalette';
import { useTheme } from '../../hooks/useTheme';
import { pageVariants } from '../../utils/motion';

interface Props {
  title:     string;
  subtitle?: string;
  actions?:  ReactNode;
  children:  ReactNode;
}

const DashboardLayout = ({ title, subtitle, actions, children }: Props) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { resolvedDark, accent, highContrast } = useTheme();

  // Global Cmd/Ctrl+K — opens the command palette from anywhere in the app.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  return (
    <div
      data-accent={accent}
      className={`flex min-h-screen bg-[var(--bg-app)] ${resolvedDark ? 'dark' : ''} ${highContrast ? 'high-contrast' : ''}`}
    >
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar — clean white, hairline border */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-8 flex items-center justify-between gap-4 bg-white/85 backdrop-blur-sm border-b border-gray-200">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden grid place-items-center w-9 h-9 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold text-gray-900 truncate">{title}</h1>
              {subtitle && <p className="text-xs text-gray-500 truncate">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setPaletteOpen(true)}
              aria-label="Open search"
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-colors text-xs"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Search…</span>
              <kbd className="px-1.5 py-0.5 rounded border border-gray-200 bg-white font-mono text-[10px] text-gray-400">
                {navigator.platform?.toUpperCase().includes('MAC') ? '⌘K' : 'Ctrl K'}
              </kbd>
            </button>
            <button
              onClick={() => setPaletteOpen(true)}
              aria-label="Open search"
              className="sm:hidden grid place-items-center w-9 h-9 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
            <ThemeToggle />
            <NotificationBell />
            {actions}
          </div>
        </header>

        {/* Page content */}
        <motion.main
          key={title}
          variants={pageVariants}
          initial="hidden"
          animate="visible"
          className="flex-1 px-5 sm:px-8 lg:px-10 py-8 sm:py-10 overflow-x-hidden"
        >
          <div className="container-app">{children}</div>
        </motion.main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
};

export default DashboardLayout;
