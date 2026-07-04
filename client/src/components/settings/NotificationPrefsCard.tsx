import { useEffect, useState, useCallback } from 'react';
import { ToggleLeft, ToggleRight, FileText, CreditCard, Users, Shield, Settings as SettingsIcon, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { notificationApi } from '../../api/notification.api';
import { Skeleton } from '../common/Loader';
import ErrorState from '../common/ErrorState';
import type { NotificationCategory, NotificationPreferences } from '../../types/notification.types';

const CATEGORY_META: { key: NotificationCategory; label: string; desc: string; icon: typeof FileText }[] = [
  { key: 'reports',  label: 'Reports',  desc: 'When an analysis finishes or fails',        icon: FileText },
  { key: 'billing',  label: 'Billing',  desc: 'Plan changes and subscription updates',      icon: CreditCard },
  { key: 'team',     label: 'Team',     desc: 'Invites and member activity',                icon: Users },
  { key: 'security', label: 'Security', desc: 'New sign-ins and account security events',    icon: Shield },
  { key: 'system',   label: 'System',   desc: 'Workspace and platform notices',             icon: SettingsIcon },
];

const Toggle = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
  <button onClick={onClick} aria-pressed={on} aria-label={label} className="transition-colors shrink-0">
    {on ? <ToggleRight className="w-8 h-8 text-indigo-600" /> : <ToggleLeft className="w-8 h-8 text-gray-300" />}
  </button>
);

const NotificationPrefsCard = () => {
  const [prefs, setPrefs]     = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await notificationApi.getPreferences();
      setPrefs(res.data.data.channels);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e.response?.data?.message ?? 'Failed to load preferences');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggle = async (cat: NotificationCategory, channel: 'inApp' | 'email') => {
    if (!prefs) return;
    const next = { ...prefs, [cat]: { ...prefs[cat], [channel]: !prefs[cat][channel] } };
    setPrefs(next); // optimistic
    try {
      await notificationApi.updatePreferences({ [cat]: next[cat] });
    } catch {
      setPrefs(prefs); // revert
      toast.error('Could not save preference');
    }
  };

  return (
    <div className="card shadow-soft p-6">
      <div className="mb-5 pb-4 border-b border-gray-100">
        <h2 className="text-gray-900 font-semibold text-base">Notification Preferences</h2>
        <p className="text-gray-500 text-sm mt-1">Choose how you want to be notified for each category.</p>
      </div>

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}</div>
      ) : error || !prefs ? (
        <ErrorState kind="server" message={error ?? undefined} onRetry={load} compact />
      ) : (
        <>
          <div className="hidden sm:flex items-center justify-end gap-8 pr-1 mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            <span className="w-16 text-center">In-app</span>
            <span className="w-16 text-center">Email</span>
          </div>
          <div className="space-y-1">
            {CATEGORY_META.map(({ key, label, desc, icon: Icon }) => (
              <div key={key} className="flex items-center gap-3 py-3 border-b border-gray-50 last:border-0">
                <div className="w-9 h-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-gray-500" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900">{label}</p>
                  <p className="text-xs text-gray-400">{desc}</p>
                </div>
                <div className="flex items-center gap-8">
                  <div className="w-16 flex justify-center"><Toggle on={prefs[key].inApp} onClick={() => toggle(key, 'inApp')} label={`${label} in-app`} /></div>
                  <div className="w-16 flex justify-center"><Toggle on={prefs[key].email} onClick={() => toggle(key, 'email')} label={`${label} email`} /></div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-start gap-2 mt-4 p-3 rounded-xl bg-gray-50 border border-gray-100">
            <Info className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0" />
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Critical security emails (password changes, two-factor updates) are always sent regardless of these settings.
            </p>
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationPrefsCard;
