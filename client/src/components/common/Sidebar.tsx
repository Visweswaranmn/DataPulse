import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Upload, BarChart3, Users, CreditCard, Settings, LogOut, X, Bell, ScrollText, CalendarClock,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

const NAV_ITEMS = [
  { to: '/dashboard',     label: 'Dashboard',     icon: LayoutDashboard },
  { to: '/upload',        label: 'Upload',        icon: Upload },
  { to: '/analytics',     label: 'Analytics',     icon: BarChart3 },
  { to: '/schedules',     label: 'Schedules',     icon: CalendarClock },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/team',          label: 'Team',          icon: Users },
  { to: '/billing',       label: 'Billing',       icon: CreditCard },
  { to: '/audit',         label: 'Audit Log',     icon: ScrollText, adminOnly: true },
  { to: '/settings',      label: 'Settings',      icon: Settings },
];

interface Props {
  open:    boolean;
  onClose: () => void;
}

const Sidebar = ({ open, onClose }: Props) => {
  const { user, logout } = useAuth();

  return (
    <>
      {/* Mobile overlay */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-gray-900/30 backdrop-blur-sm z-30 lg:hidden"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      <aside
        className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-40 w-64 h-screen
          bg-white border-r border-gray-200 flex flex-col
          transition-transform duration-300 ease-out
          ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-gray-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg brand-gradient flex items-center justify-center shadow-soft">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <span className="text-[17px] font-bold text-gray-900 tracking-tight">DataPulse</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden text-gray-400 hover:text-gray-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'admin').map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'text-indigo-700 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-bar"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-indigo-600"
                      transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                    />
                  )}
                  <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-indigo-600' : 'text-gray-400 group-hover:text-gray-600'}`} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User footer */}
        <div className="border-t border-gray-200 p-3">
          <div className="flex items-center gap-3 px-2 py-2 mb-0.5">
            <div className="w-8 h-8 rounded-full brand-gradient flex items-center justify-center text-white text-xs font-semibold shrink-0">
              {user?.fullName?.charAt(0).toUpperCase() ?? 'U'}
            </div>
            <div className="min-w-0">
              <p className="text-gray-900 text-sm font-medium truncate">{user?.fullName ?? 'User'}</p>
              <p className="text-gray-400 text-xs truncate capitalize">{user?.role ?? 'member'}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-600 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut className="w-[18px] h-[18px]" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
