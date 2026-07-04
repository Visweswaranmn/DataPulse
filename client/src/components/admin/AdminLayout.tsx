import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Menu } from 'lucide-react';
import AdminSidebar from './AdminSidebar';
import ThemeToggle from '../common/ThemeToggle';
import { useTheme } from '../../hooks/useTheme';
import { pageVariants } from '../../utils/motion';

interface Props {
  title:     string;
  subtitle?: string;
  actions?:  ReactNode;
  children:  ReactNode;
}

const AdminLayout = ({ title, subtitle, actions, children }: Props) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { resolvedDark, accent, highContrast } = useTheme();

  return (
    <div
      data-accent={accent}
      className={`flex min-h-screen bg-[var(--bg-app)] ${resolvedDark ? 'dark' : ''} ${highContrast ? 'high-contrast' : ''}`}
    >
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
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
            <ThemeToggle />
            {actions}
          </div>
        </header>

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
    </div>
  );
};

export default AdminLayout;
