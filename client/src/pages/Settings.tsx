import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Building2, User as UserIcon, Bell, Shield, Key, CreditCard, Save,
  ToggleLeft, ToggleRight, AlertTriangle, ArrowRight, Lock, Eye, EyeOff,
  Link2, Monitor, Palette,
} from 'lucide-react';
import { useTeam } from '../hooks/useTeam';
import { useAuth } from '../hooks/useAuth';
import DashboardLayout from '../components/common/DashboardLayout';
import { Skeleton } from '../components/common/Loader';
import RoleBadge from '../components/team/RoleBadge';
import ConnectionsCard from '../components/settings/ConnectionsCard';
import TwoFactorCard from '../components/settings/TwoFactorCard';
import SessionsCard from '../components/settings/SessionsCard';
import NotificationPrefsCard from '../components/settings/NotificationPrefsCard';
import ApiKeysCard from '../components/settings/ApiKeysCard';
import AppearanceCard from '../components/settings/AppearanceCard';
import { authApi } from '../api/auth.api';

const TIMEZONES = [
  'UTC', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Europe/Berlin',
  'Asia/Kolkata', 'Asia/Tokyo', 'Asia/Shanghai', 'Australia/Sydney',
];

type TabKey = 'general' | 'profile' | 'appearance' | 'notifications' | 'security' | 'sessions' | 'connections' | 'apikeys' | 'billing';

const TABS: { key: TabKey; label: string; icon: typeof Building2 }[] = [
  { key: 'general',       label: 'General',       icon: Building2 },
  { key: 'profile',       label: 'Profile',       icon: UserIcon },
  { key: 'appearance',    label: 'Appearance',    icon: Palette },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'security',      label: 'Security',      icon: Shield },
  { key: 'sessions',      label: 'Sessions',      icon: Monitor },
  { key: 'connections',   label: 'Connections',   icon: Link2 },
  { key: 'apikeys',       label: 'API Keys',      icon: Key },
  { key: 'billing',       label: 'Billing',       icon: CreditCard },
];

// ── Reusable bits ─────────────────────────────────────────────────

const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="card shadow-soft p-6">
    <h2 className="text-gray-900 font-semibold text-base mb-5 pb-4 border-b border-gray-100">{title}</h2>
    {children}
  </div>
);

const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 py-3.5 border-b border-gray-50 last:border-0">
    <div className="sm:w-56 shrink-0">
      <p className="text-gray-900 text-sm font-medium">{label}</p>
      {hint && <p className="text-gray-400 text-xs mt-0.5">{hint}</p>}
    </div>
    <div className="flex-1 max-w-md">{children}</div>
  </div>
);

const inputCls = `w-full bg-white border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900
  placeholder-gray-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

const Toggle = ({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) => (
  <div className="flex items-center gap-3">
    <button onClick={() => onChange(!checked)} aria-pressed={checked} className="transition-colors">
      {checked ? <ToggleRight className="w-8 h-8 text-indigo-600" /> : <ToggleLeft className="w-8 h-8 text-gray-300" />}
    </button>
    <span className="text-gray-600 text-sm">{label}</span>
  </div>
);

// ── Change password form ─────────────────────────────────────────

const ChangePasswordCard = () => {
  const [current, setCurrent]   = useState('');
  const [next,    setNext]      = useState('');
  const [confirm, setConfirm]   = useState('');
  const [show,    setShow]      = useState(false);
  const [saving,  setSaving]    = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirm) { toast.error('New passwords do not match'); return; }
    if (next.length < 8)  { toast.error('New password must be at least 8 characters'); return; }

    setSaving(true);
    try {
      await authApi.changePassword(current, next);
      toast.success('Password changed successfully');
      setCurrent(''); setNext(''); setConfirm('');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      toast.error(e2.response?.data?.message ?? 'Failed to change password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Change Password">
      <form onSubmit={handleSubmit} className="space-y-1">
        <Field label="Current password">
          <div className="relative">
            <input
              type={show ? 'text' : 'password'} value={current} onChange={e => setCurrent(e.target.value)}
              className={inputCls + ' pr-10'} placeholder="••••••••" autoComplete="current-password"
            />
            <button type="button" onClick={() => setShow(v => !v)} aria-label="Toggle visibility" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </Field>
        <Field label="New password">
          <input
            type={show ? 'text' : 'password'} value={next} onChange={e => setNext(e.target.value)}
            className={inputCls} placeholder="••••••••" autoComplete="new-password"
          />
        </Field>
        <Field label="Confirm new password">
          <input
            type={show ? 'text' : 'password'} value={confirm} onChange={e => setConfirm(e.target.value)}
            className={inputCls + (confirm && confirm !== next ? ' border-red-400' : '')} placeholder="••••••••" autoComplete="new-password"
          />
          {confirm && confirm !== next && <p className="text-xs text-red-600 mt-1">Passwords don't match</p>}
        </Field>
        <div className="pt-4">
          <button
            type="submit" disabled={saving || !current || !next || !confirm}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Lock className="w-4 h-4" />}
            Update password
          </button>
        </div>
      </form>
    </Card>
  );
};

const Settings = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tenant, isLoading, isSaving, error, fetchTeam, updateTenant, clearError } = useTeam();

  const [tab, setTab] = useState<TabKey>('general');
  const [searchParams, setSearchParams] = useSearchParams();

  // Deep-link support — /settings?tab=security opens that tab directly.
  // Used by global search results (and shareable/bookmarkable on its own).
  useEffect(() => {
    const requested = searchParams.get('tab') as TabKey | null;
    if (requested && TABS.some((t) => t.key === requested)) setTab(requested);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const selectTab = (key: TabKey) => {
    setTab(key);
    setSearchParams(key === 'general' ? {} : { tab: key }, { replace: true });
  };

  const [name,     setName]    = useState('');
  const [logoUrl,  setLogoUrl] = useState('');
  const [timezone, setTz]      = useState('UTC');
  const [publicReports, setPublicReports] = useState(false);
  const [retentionDays, setRetentionDays] = useState(90);

  const isAdmin = user?.role === 'admin';

  useEffect(() => { if (!tenant) fetchTeam(); /* eslint-disable-next-line */ }, []);

  useEffect(() => {
    if (tenant) {
      setName(tenant.name);
      setLogoUrl(tenant.logoUrl ?? '');
      setTz(tenant.settings.timezone);
      setPublicReports(tenant.settings.allowPublicReports);
      setRetentionDays(tenant.settings.defaultReportRetentionDays);
    }
  }, [tenant]);

  useEffect(() => { if (error) { toast.error(error); clearError(); } /* eslint-disable-next-line */ }, [error]);

  const handleSaveWorkspace = async () => {
    const result = await updateTenant({
      name: name.trim() || undefined,
      logoUrl: logoUrl.trim() || undefined,
      settings: { timezone, allowPublicReports: publicReports, defaultReportRetentionDays: retentionDays },
    });
    if (result.meta.requestStatus === 'fulfilled') toast.success('Workspace settings saved');
  };

  const SaveBtn = () => (
    <button
      onClick={handleSaveWorkspace}
      disabled={isSaving || !isAdmin}
      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {isSaving ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Save className="w-4 h-4" />}
      Save changes
    </button>
  );

  if (isLoading && !tenant) {
    return (
      <DashboardLayout title="Settings" subtitle="Workspace configuration and preferences">
        <div className="flex flex-col lg:flex-row gap-8">
          <nav className="lg:w-56 shrink-0 space-y-1">
            {TABS.map((t) => <Skeleton key={t.key} className="h-9 w-full rounded-lg" />)}
          </nav>
          <div className="flex-1 min-w-0">
            <div className="card shadow-soft p-6 space-y-4">
              <Skeleton className="h-5 w-40 mb-2" />
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex flex-col sm:flex-row gap-4 py-2">
                  <Skeleton className="h-4 w-40 sm:w-52 shrink-0" />
                  <Skeleton className="h-9 flex-1 max-w-md rounded-xl" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Settings" subtitle="Workspace configuration and preferences">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Tab rail */}
        <nav className="lg:w-56 shrink-0">
          <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
            {TABS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => selectTab(key)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  tab === key ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${tab === key ? 'text-indigo-600' : 'text-gray-400'}`} />
                {label}
              </button>
            ))}
          </div>
        </nav>

        {/* Tab content */}
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="flex-1 min-w-0 space-y-6"
        >
          {/* ── General ── */}
          {tab === 'general' && (
            <>
              <Card title="Workspace">
                <Field label="Workspace name" hint="Visible to all members">
                  <input type="text" value={name} onChange={e => setName(e.target.value)} disabled={!isAdmin} className={inputCls} placeholder="Acme Corp" />
                </Field>
                <Field label="Workspace slug" hint="URL-safe identifier (read-only)">
                  <input type="text" value={tenant?.slug ?? ''} readOnly className={inputCls + ' bg-gray-50 text-gray-500 cursor-not-allowed'} />
                </Field>
                <Field label="Logo URL" hint="Link to your company logo">
                  <input type="url" value={logoUrl} onChange={e => setLogoUrl(e.target.value)} disabled={!isAdmin} className={inputCls} placeholder="https://example.com/logo.png" />
                </Field>
                <Field label="Timezone" hint="Used for report date ranges">
                  <select value={timezone} onChange={e => setTz(e.target.value)} disabled={!isAdmin} className={inputCls}>
                    {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                  </select>
                </Field>
                <Field label="Report retention" hint="Days to keep reports">
                  <div className="flex items-center gap-3">
                    <input type="number" value={retentionDays} onChange={e => setRetentionDays(Number(e.target.value))} disabled={!isAdmin} min={7} max={365} className={inputCls + ' w-28'} />
                    <span className="text-gray-500 text-sm">days</span>
                  </div>
                </Field>
                <Field label="Public reports" hint="Allow viewing without login">
                  <Toggle checked={publicReports} onChange={isAdmin ? setPublicReports : () => {}} label={publicReports ? 'Enabled' : 'Disabled'} />
                </Field>
                {isAdmin && <div className="pt-4"><SaveBtn /></div>}
              </Card>

              {!isAdmin && (
                <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                  <Shield className="w-5 h-5 text-amber-600 shrink-0" />
                  <p className="text-amber-800 text-sm">You need <strong>Admin</strong> role to change workspace settings.</p>
                </div>
              )}

              {isAdmin && (
                <div className="card shadow-soft border-red-200 p-6">
                  <div className="flex items-center gap-2.5 mb-4">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                    <h2 className="text-red-600 font-semibold text-sm">Danger Zone</h2>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-gray-900 text-sm font-medium">Deactivate workspace</p>
                      <p className="text-gray-500 text-xs mt-1">Permanently deactivates this workspace and removes all member access. This cannot be undone.</p>
                    </div>
                    <button onClick={() => toast.error('Contact support to deactivate your workspace')} className="shrink-0 px-4 py-2 rounded-xl border border-red-300 text-red-600 text-sm hover:bg-red-50 transition-colors">
                      Deactivate
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── Profile ── */}
          {tab === 'profile' && (
            <Card title="Your Account">
              <div className="flex items-center gap-4 pb-5 mb-2 border-b border-gray-100">
                <div className="w-14 h-14 rounded-full brand-gradient flex items-center justify-center text-white text-lg font-semibold">
                  {user?.fullName?.charAt(0).toUpperCase() ?? 'U'}
                </div>
                <div>
                  <p className="text-gray-900 font-semibold">{user?.fullName}</p>
                  <p className="text-gray-500 text-sm">{user?.email}</p>
                </div>
              </div>
              <Field label="Full name"><p className="text-gray-700 text-sm py-1">{user?.fullName}</p></Field>
              <Field label="Email"><p className="text-gray-700 text-sm py-1">{user?.email}</p></Field>
              <Field label="Your role"><div className="py-1">{user?.role && <RoleBadge role={user.role} />}</div></Field>
              <Field label="Workspace ID"><p className="text-gray-400 text-xs font-mono py-1.5">{user?.tenantId}</p></Field>
            </Card>
          )}

          {/* ── Appearance ── */}
          {tab === 'appearance' && <AppearanceCard />}

          {/* ── Notifications ── */}
          {tab === 'notifications' && <NotificationPrefsCard />}

          {/* ── Security ── */}
          {tab === 'security' && (
            <div className="space-y-6">
              <ChangePasswordCard />
              <TwoFactorCard />
            </div>
          )}

          {/* ── Sessions / Devices ── */}
          {tab === 'sessions' && <SessionsCard />}

          {/* ── Connections (OAuth) ── */}
          {tab === 'connections' && <ConnectionsCard />}

          {/* ── API Keys ── */}
          {tab === 'apikeys' && <ApiKeysCard isAdmin={isAdmin} />}

          {/* ── Billing (link out) ── */}
          {tab === 'billing' && (
            <Card title="Billing">
              <p className="text-gray-600 text-sm mb-5">Manage your subscription, payment method, and usage on the billing page.</p>
              <button onClick={() => navigate('/billing')} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors">
                Go to Billing <ArrowRight className="w-4 h-4" />
              </button>
            </Card>
          )}
        </motion.div>
      </div>
    </DashboardLayout>
  );
};

export default Settings;
