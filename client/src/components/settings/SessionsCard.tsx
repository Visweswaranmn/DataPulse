import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Monitor, Smartphone, Tablet, MapPin, Clock, LogOut, ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi, type DeviceSession } from '../../api/auth.api';
import { Skeleton } from '../common/Loader';
import ErrorState from '../common/ErrorState';
import { formatDateTime } from '../../utils/format';

const Shell = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => (
  <div className="card shadow-soft p-6">
    <div className="mb-5 pb-4 border-b border-gray-100 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-gray-900 font-semibold text-base flex items-center gap-2">
          <Monitor className="w-4 h-4 text-indigo-600" /> Active Sessions
        </h2>
        <p className="text-gray-500 text-sm mt-1">
          Devices currently signed in to your account. Sign out any you don't recognise.
        </p>
      </div>
      {action}
    </div>
    {children}
  </div>
);

const deviceIcon = (device: string) => {
  const d = device.toLowerCase();
  if (d.includes('mobile')) return Smartphone;
  if (d.includes('tablet')) return Tablet;
  return Monitor;
};

const relative = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  return `${days}d ago`;
};

const SessionsCard = () => {
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [busy, setBusy]         = useState<string | null>(null); // session id or 'others'

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await authApi.listSessions();
      setSessions(res.data.data.sessions);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e.response?.data?.message ?? 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const revokeOne = async (id: string) => {
    if (!window.confirm('Sign out this device? It will need to log in again.')) return;
    setBusy(id);
    try {
      await authApi.revokeSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      toast.success('Device signed out');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Failed to sign out device');
    } finally {
      setBusy(null);
    }
  };

  const revokeOthers = async () => {
    if (!window.confirm('Sign out all other devices? Only this device will stay signed in.')) return;
    setBusy('others');
    try {
      const res = await authApi.revokeOtherSessions();
      setSessions((prev) => prev.filter((s) => s.current));
      toast.success(res.data.message);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Failed to sign out other devices');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Shell><Skeleton className="h-40 w-full rounded-xl" /></Shell>;
  if (error)   return <Shell><ErrorState kind="server" message={error} onRetry={load} compact /></Shell>;

  const otherCount = sessions.filter((s) => !s.current).length;

  return (
    <Shell
      action={otherCount > 0 ? (
        <button
          onClick={revokeOthers}
          disabled={busy === 'others'}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 text-sm text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 shrink-0"
        >
          {busy === 'others'
            ? <span className="w-3.5 h-3.5 border-2 border-red-300 border-t-red-600 rounded-full animate-spin" />
            : <LogOut className="w-3.5 h-3.5" />}
          Sign out all others
        </button>
      ) : undefined}
    >
      <div className="space-y-2.5">
        {sessions.map((s, i) => {
          const Icon = deviceIcon(s.device);
          return (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
              className={`flex items-center gap-4 px-4 py-3.5 rounded-xl border ${s.current ? 'border-indigo-200 bg-indigo-50/40' : 'border-gray-200'}`}
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${s.current ? 'bg-indigo-100' : 'bg-gray-50 border border-gray-100'}`}>
                <Icon className={`w-5 h-5 ${s.current ? 'text-indigo-600' : 'text-gray-400'}`} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-gray-900 text-sm font-medium">{s.browser}</p>
                  <span className="text-gray-300">·</span>
                  <span className="text-gray-500 text-sm">{s.os}</span>
                  {s.current && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                      <ShieldCheck className="w-3 h-3" /> This device
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-400 flex-wrap">
                  <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{s.ip || 'Unknown IP'}{s.location && s.location !== 'Unknown' ? ` · ${s.location}` : ''}</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Active {relative(s.lastActiveAt)}</span>
                  <span className="hidden sm:inline">Signed in {formatDateTime(s.loginAt)}</span>
                </div>
              </div>

              {!s.current && (
                <button
                  onClick={() => revokeOne(s.id)}
                  disabled={busy === s.id}
                  aria-label="Sign out this device"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors disabled:opacity-50 shrink-0"
                >
                  {busy === s.id
                    ? <span className="w-3.5 h-3.5 border-2 border-gray-300 border-t-gray-500 rounded-full animate-spin" />
                    : <LogOut className="w-3.5 h-3.5" />}
                  Sign out
                </button>
              )}
            </motion.div>
          );
        })}
      </div>
    </Shell>
  );
};

export default SessionsCard;
