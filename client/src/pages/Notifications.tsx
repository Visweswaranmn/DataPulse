import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Bell, FileText, CreditCard, Users, Shield, Settings as SettingsIcon,
  CheckCheck, Archive, Trash2, Inbox, ChevronLeft, ChevronRight, ArchiveRestore,
} from 'lucide-react';
import { notificationApi, type ListNotificationsResult } from '../api/notification.api';
import { useNotifications } from '../hooks/useNotifications';
import DashboardLayout from '../components/common/DashboardLayout';
import EmptyState      from '../components/common/EmptyState';
import ErrorState      from '../components/common/ErrorState';
import { RowsSkeleton } from '../components/common/Skeletons';
import type { NotificationItem, NotificationCategory } from '../types/notification.types';

const CATEGORY_META: Record<NotificationCategory, { label: string; icon: typeof FileText; color: string; bg: string }> = {
  reports:  { label: 'Reports',  icon: FileText,     color: '#4F46E5', bg: '#EEF2FF' },
  billing:  { label: 'Billing',  icon: CreditCard,   color: '#059669', bg: '#ECFDF5' },
  team:     { label: 'Team',     icon: Users,        color: '#7C3AED', bg: '#F5F3FF' },
  security: { label: 'Security', icon: Shield,       color: '#DC2626', bg: '#FEF2F2' },
  system:   { label: 'System',   icon: SettingsIcon, color: '#64748B', bg: '#F1F5F9' },
};

const CATEGORIES = Object.keys(CATEGORY_META) as NotificationCategory[];

const timeAgo = (iso: string) => {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

const PAGE_SIZE = 15;

const Notifications = () => {
  const navigate = useNavigate();
  const { fetchUnreadCount } = useNotifications();

  const [data, setData]         = useState<ListNotificationsResult | null>(null);
  const [category, setCategory] = useState<NotificationCategory | 'all'>('all');
  const [archived, setArchived] = useState(false);
  const [page, setPage]         = useState(1);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [busy, setBusy]         = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await notificationApi.list({
        page, limit: PAGE_SIZE, archived,
        category: category === 'all' ? undefined : category,
      });
      setData(res.data.data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e.response?.data?.message ?? 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [page, archived, category]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [category, archived]);

  const items      = data?.notifications ?? [];
  const counts     = data?.categoryCounts ?? {};
  const totalUnread = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  const afterMutation = () => { load(); fetchUnreadCount(); };

  const onClick = async (n: NotificationItem) => {
    if (!n.isRead) { await notificationApi.markAsRead(n._id).catch(() => null); fetchUnreadCount(); }
    if (n.link) navigate(n.link);
  };

  const doArchive = async (n: NotificationItem) => {
    setBusy(n._id);
    try { await notificationApi.archive(n._id, !archived); afterMutation(); toast.success(archived ? 'Restored' : 'Archived'); }
    catch { toast.error('Action failed'); }
    finally { setBusy(null); }
  };

  const doDelete = async (id: string) => {
    setBusy(id);
    try { await notificationApi.remove(id); afterMutation(); toast.success('Deleted'); }
    catch { toast.error('Delete failed'); }
    finally { setBusy(null); }
  };

  const markAll = async () => {
    await notificationApi.markAllAsRead().catch(() => null);
    afterMutation(); toast.success('All marked as read');
  };

  const archiveRead = async () => {
    await notificationApi.archiveAllRead().catch(() => null);
    afterMutation(); toast.success('Read notifications archived');
  };

  return (
    <DashboardLayout
      title="Notifications"
      subtitle={archived ? 'Archived notifications' : 'Your notification center'}
      actions={
        <div className="flex items-center gap-2">
          {!archived && (
            <>
              <button onClick={markAll} className="btn btn-sm btn-secondary"><CheckCheck className="w-4 h-4" /> Mark all read</button>
              <button onClick={archiveRead} className="btn btn-sm btn-secondary"><Archive className="w-4 h-4" /> Archive read</button>
            </>
          )}
          <button onClick={() => setArchived((v) => !v)} className="btn btn-sm btn-secondary">
            {archived ? <><Bell className="w-4 h-4" /> Inbox</> : <><Archive className="w-4 h-4" /> Archived</>}
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-6">
        {/* Category rail */}
        <aside className="space-y-1">
          <button
            onClick={() => setCategory('all')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${category === 'all' ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            <span className="flex items-center gap-2.5"><Inbox className="w-4 h-4" /> All</span>
            {totalUnread > 0 && <span className="text-xs font-bold bg-indigo-600 text-white rounded-full px-1.5 min-w-5 text-center">{totalUnread}</span>}
          </button>
          {CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const Icon = meta.icon;
            const n = counts[cat] ?? 0;
            return (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${category === cat ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                <span className="flex items-center gap-2.5"><Icon className="w-4 h-4" style={{ color: meta.color }} /> {meta.label}</span>
                {n > 0 && <span className="text-xs font-bold text-gray-500 bg-gray-100 rounded-full px-1.5 min-w-5 text-center">{n}</span>}
              </button>
            );
          })}
        </aside>

        {/* List */}
        <div>
          {loading && <RowsSkeleton rows={6} />}
          {error && !loading && <ErrorState kind="server" message={error} onRetry={load} />}

          {!loading && !error && items.length === 0 && (
            <EmptyState
              icon={archived ? Archive : Bell}
              title={archived ? 'No archived notifications' : 'You’re all caught up'}
              message={archived ? 'Notifications you archive will appear here.' : 'New notifications will show up here as they arrive.'}
            />
          )}

          {!loading && !error && items.length > 0 && (
            <div className="card shadow-soft divide-y divide-gray-100 overflow-hidden">
              <AnimatePresence initial={false}>
                {items.map((n) => {
                  const meta = CATEGORY_META[n.category] ?? CATEGORY_META.system;
                  const Icon = meta.icon;
                  return (
                    <motion.div
                      key={n._id}
                      layout
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}
                      className={`group flex items-start gap-3 px-4 py-3.5 hover:bg-gray-50 transition-colors ${!n.isRead ? 'bg-indigo-50/40' : ''}`}
                    >
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: meta.bg }}>
                        <Icon className="w-4 h-4" style={{ color: meta.color }} />
                      </div>

                      <button onClick={() => onClick(n)} className="min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-2">
                          {!n.isRead && <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />}
                          <p className="text-sm font-medium text-gray-900 truncate">{n.title}</p>
                        </div>
                        <p className="text-xs text-gray-500 line-clamp-2 mt-0.5">{n.message}</p>
                        <p className="text-[11px] text-gray-400 mt-1">{timeAgo(n.createdAt)} · {meta.label}</p>
                      </button>

                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          onClick={() => doArchive(n)} disabled={busy === n._id}
                          aria-label={archived ? 'Restore' : 'Archive'}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                        >
                          {archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => doDelete(n._id)} disabled={busy === n._id}
                          aria-label="Delete"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          {/* Pagination */}
          {data && data.pagination.pages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-5">
              <button
                aria-label="Previous" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
                className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 disabled:opacity-40 transition-colors"
              ><ChevronLeft className="w-4 h-4" /></button>
              <span className="text-sm text-gray-500 tabular-nums">Page {page} of {data.pagination.pages}</span>
              <button
                aria-label="Next" disabled={page >= data.pagination.pages} onClick={() => setPage((p) => p + 1)}
                className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 disabled:opacity-40 transition-colors"
              ><ChevronRight className="w-4 h-4" /></button>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Notifications;
