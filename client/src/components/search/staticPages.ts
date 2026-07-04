import {
  LayoutDashboard, Upload, BarChart3, CalendarClock, Bell, Users, CreditCard,
  ScrollText, Settings, Building2, UserIcon, Shield, Monitor, Link2, Key,
  ShieldCheck, BadgeDollarSign, Palette,
} from 'lucide-react';
import type { SearchResultItem } from '../../types/search.types';

interface StaticPage {
  title:      string;
  subtitle:   string;
  link:       string;
  icon:       typeof LayoutDashboard;
  keywords:   string[];        // extra terms that should also match
  adminOnly?: boolean;         // tenant admin
  superAdminOnly?: boolean;    // platform super admin
}

// Every navigable page + Settings tab, searched client-side (instant, no
// network round-trip needed for pure navigation).
export const STATIC_PAGES: StaticPage[] = [
  { title: 'Dashboard',     subtitle: 'Overview & widgets', link: '/dashboard',     icon: LayoutDashboard, keywords: ['home', 'overview'] },
  { title: 'Upload',        subtitle: 'Upload a dataset',   link: '/upload',        icon: Upload,          keywords: ['csv', 'excel', 'import', 'file'] },
  { title: 'Analytics',     subtitle: 'AI reports',         link: '/analytics',     icon: BarChart3,       keywords: ['reports', 'insights'] },
  { title: 'Schedules',     subtitle: 'Automated reports',  link: '/schedules',     icon: CalendarClock,   keywords: ['recurring', 'automation', 'cron'] },
  { title: 'Notifications', subtitle: 'Notification center', link: '/notifications', icon: Bell,           keywords: ['alerts', 'inbox'] },
  { title: 'Team',          subtitle: 'Members & invites',  link: '/team',          icon: Users,           keywords: ['members', 'invite', 'roles'] },
  { title: 'Billing',       subtitle: 'Plan & usage',       link: '/billing',       icon: CreditCard,      keywords: ['plan', 'subscription', 'invoice'] },
  { title: 'Audit Log',     subtitle: 'Workspace activity', link: '/audit',         icon: ScrollText,      keywords: ['logs', 'history', 'security'], adminOnly: true },

  // Settings + tabs (deep-linked via ?tab=)
  { title: 'Settings',                    subtitle: 'Workspace configuration', link: '/settings',                  icon: Settings,        keywords: [] },
  { title: 'General Settings',            subtitle: 'Workspace name, timezone', link: '/settings?tab=general',      icon: Building2,       keywords: ['workspace', 'timezone', 'logo'] },
  { title: 'Profile Settings',            subtitle: 'Your account',             link: '/settings?tab=profile',      icon: UserIcon,        keywords: ['account', 'avatar'] },
  { title: 'Appearance Settings',         subtitle: 'Theme, accent color & contrast', link: '/settings?tab=appearance', icon: Palette,       keywords: ['dark mode', 'light mode', 'theme', 'accent', 'contrast', 'color'] },
  { title: 'Notification Settings',       subtitle: 'Email & in-app preferences', link: '/settings?tab=notifications', icon: Bell,          keywords: ['preferences', 'email'] },
  { title: 'Security Settings',           subtitle: 'Password & two-factor',    link: '/settings?tab=security',     icon: Shield,          keywords: ['password', '2fa', 'mfa', 'two-factor'] },
  { title: 'Active Sessions',             subtitle: 'Devices & sign-ins',       link: '/settings?tab=sessions',     icon: Monitor,         keywords: ['devices', 'logout', 'sign in'] },
  { title: 'Connected Accounts',          subtitle: 'Google, Microsoft, GitHub', link: '/settings?tab=connections', icon: Link2,           keywords: ['oauth', 'google', 'microsoft', 'github', 'sso'] },
  { title: 'API Keys',                    subtitle: 'Programmatic access',      link: '/settings?tab=apikeys',      icon: Key,             keywords: ['api', 'token', 'integration'] },
  { title: 'Billing Settings',            subtitle: 'Manage subscription',      link: '/settings?tab=billing',      icon: BadgeDollarSign, keywords: ['plan', 'upgrade'] },

  // Platform admin (super-admin only)
  { title: 'Platform Overview',  subtitle: 'Cross-tenant metrics', link: '/admin/dashboard', icon: ShieldCheck, keywords: ['admin'], superAdminOnly: true },
  { title: 'All Tenants',        subtitle: 'Manage workspaces',    link: '/admin/tenants',   icon: Building2,   keywords: ['admin', 'workspaces'], superAdminOnly: true },
  { title: 'Revenue Analytics',  subtitle: 'Platform MRR',         link: '/admin/revenue',   icon: BadgeDollarSign, keywords: ['admin', 'mrr', 'revenue'], superAdminOnly: true },
];

export const searchStaticPages = (
  query: string,
  opts: { isAdmin: boolean; isSuperAdmin: boolean }
): SearchResultItem[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  return STATIC_PAGES
    .filter((p) => (!p.adminOnly || opts.isAdmin) && (!p.superAdminOnly || opts.isSuperAdmin))
    .filter((p) =>
      p.title.toLowerCase().includes(q) ||
      p.subtitle.toLowerCase().includes(q) ||
      p.keywords.some((k) => k.toLowerCase().includes(q))
    )
    .slice(0, 6)
    .map((p) => ({
      id: p.link, category: 'page' as const, title: p.title, subtitle: p.subtitle, link: p.link, icon: p.icon,
    }));
};
