import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ScrollText, Download, ChevronLeft, ChevronRight, ShieldAlert, X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { auditApi, type AuditListResult } from '../api/audit.api';
import type { AuditActorOption, AuditFilters } from '../types/audit.types';
import DashboardLayout from '../components/common/DashboardLayout';
import EmptyState      from '../components/common/EmptyState';
import ErrorState      from '../components/common/ErrorState';
import { TableSkeleton } from '../components/common/Skeletons';
import { formatDateTime } from '../utils/format';

// Friendly labels + accent per action; unmapped actions fall back to a prettified string.
const ACTION_META: Record<string, { label: string; color: string }> = {
  'auth.login':                   { label: 'Signed in',              color: '#059669' },
  'auth.logout':                  { label: 'Signed out',             color: '#64748B' },
  'security.password_changed':    { label: 'Password changed',       color: '#DC2626' },
  'security.mfa_enabled':         { label: '2FA enabled',            color: '#059669' },
  'security.mfa_disabled':        { label: '2FA disabled',           color: '#DC2626' },
  'member.role_updated':          { label: 'Member role updated',    color: '#7C3AED' },
  'member.removed':               { label: 'Member removed',         color: '#DC2626' },
  'invite.sent':                  { label: 'Invite sent',            color: '#4F46E5' },
  'invite.revoked':               { label: 'Invite revoked',         color: '#D97706' },
  'workspace.updated':            { label: 'Settings updated',       color: '#4F46E5' },
  'workspace.deactivated':        { label: 'Workspace deactivated',  color: '#DC2626' },
  'billing.plan_changed':         { label: 'Plan changed',           color: '#059669' },
  'billing.subscription_canceled':{ label: 'Subscription canceled',  color: '#D97706' },
  'upload.created':               { label: 'File uploaded',          color: '#4F46E5' },
  'upload.deleted':               { label: 'Upload deleted',         color: '#DC2626' },
  'report.deleted':               { label: 'Report deleted',         color: '#DC2626' },
  'report.exported':              { label: 'Report exported',        color: '#0891B2' },
  'apikey.created':               { label: 'API key created',        color: '#4F46E5' },
  'apikey.revoked':               { label: 'API key revoked',        color: '#D97706' },
  'tenant.suspended':             { label: 'Tenant suspended',       color: '#DC2626' },
  'tenant.activated':             { label: 'Tenant activated',       color: '#059669' },
  'tenant.deleted':               { label: 'Tenant deleted',         color: '#DC2626' },
};

const prettify = (a: string) => a.replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const actionMeta = (a: string) => ACTION_META[a] ?? { label: prettify(a), color: '#64748B' };

const PAGE_SIZE = 20;

const AuditLog = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [data, setData]       = useState<AuditListResult | null>(null);
  const [actions, setActions] = useState<string[]>([]);
  const [actors, setActors]   = useState<AuditActorOption[]>([]);
  const [filters, setFilters] = useState<AuditFilters>({});
  const [page, setPage]       = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await auditApi.list({ ...filters, page, limit: PAGE_SIZE });
      setData(res.data.data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e.response?.data?.message ?? 'Failed to load audit log');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    if (!isAdmin) return;
    auditApi.getFilters()
      .then((r) => { setActions(r.data.data.actions); setActors(r.data.data.actors); })
      .catch(() => null);
  }, [isAdmin]);

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);
  useEffect(() => { setPage(1); }, [filters]);

  const setFilter = (key: keyof AuditFilters, value: string) =>
    setFilters((f) => ({ ...f, [key]: value || undefined }));

  const clearFilters = () => setFilters({});
  const hasFilters = Object.values(filters).some(Boolean);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await auditApi.exportCsv(filters);
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url; a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      URL.revokeObjectURL(url);
      toast.success('Audit log exported');
    } catch {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  };

  const selectCls = 'bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-700 shadow-soft focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all';

  if (!isAdmin) {
    return (
      <DashboardLayout title="Audit Log" subtitle="Workspace activity trail">
        <EmptyState icon={ShieldAlert} title="Admins only" message="The audit log is available to workspace administrators." />
      </DashboardLayout>
    );
  }

  const logs = data?.logs ?? [];

  return (
    <DashboardLayout
      title="Audit Log"
      subtitle="Every security- and data-relevant action in your workspace"
      actions={
        <button onClick={exportCsv} disabled={exporting} className="btn btn-sm btn-secondary">
          {exporting ? <span className="w-4 h-4 border-2 border-gray-300 border-t-gray-500 rounded-full animate-spin" /> : <Download className="w-4 h-4" />}
          Export CSV
        </button>
      }
    >
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 mb-5">
        <select value={filters.action ?? ''} onChange={(e) => setFilter('action', e.target.value)} className={selectCls} aria-label="Filter by action">
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{actionMeta(a).label}</option>)}
        </select>
        <select value={filters.actorId ?? ''} onChange={(e) => setFilter('actorId', e.target.value)} className={selectCls} aria-label="Filter by user">
          <option value="">All users</option>
          {actors.map((a) => <option key={a.id} value={a.id}>{a.fullName}</option>)}
        </select>
        <input type="date" value={filters.fromDate ?? ''} onChange={(e) => setFilter('fromDate', e.target.value)} className={selectCls} aria-label="From date" />
        <input type="date" value={filters.toDate ?? ''} onChange={(e) => setFilter('toDate', e.target.value)} className={selectCls} aria-label="To date" />
        {hasFilters && (
          <button onClick={clearFilters} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 px-2">
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        )}
      </div>

      {loading && <TableSkeleton rows={10} cols={4} />}
      {error && !loading && <ErrorState kind="server" message={error} onRetry={load} />}

      {!loading && !error && logs.length === 0 && (
        <EmptyState icon={ScrollText} title="No activity found" message={hasFilters ? 'Try adjusting your filters.' : 'Actions in your workspace will appear here.'} />
      )}

      {!loading && !error && logs.length > 0 && (
        <div className="card shadow-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-left text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-5 py-3 font-medium">Time</th>
                  <th className="px-5 py-3 font-medium">Actor</th>
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium hidden md:table-cell">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map((l, i) => {
                  const meta = actionMeta(l.action);
                  const actorName = l.actorId?.fullName ?? (l.actorType === 'system' ? 'System' : '—');
                  return (
                    <motion.tr
                      key={l._id}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.015 }}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-5 py-3 text-gray-500 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                      <td className="px-5 py-3">
                        <p className="text-gray-900 font-medium">{actorName}</p>
                        {l.actorId?.email && <p className="text-xs text-gray-400">{l.actorId.email}</p>}
                      </td>
                      <td className="px-5 py-3">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold"
                          style={{ color: meta.color, background: `${meta.color}14` }}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 hidden md:table-cell text-gray-500">
                        {l.targetType ? (
                          <span className="text-xs">{l.targetType}{l.targetId ? ` · ${l.targetId.slice(-6)}` : ''}</span>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {data && data.pagination.pages > 1 && (
        <div className="flex items-center justify-between mt-5">
          <p className="text-xs text-gray-500 tabular-nums">
            {data.pagination.total} total · page {data.pagination.page} of {data.pagination.pages}
          </p>
          <div className="flex items-center gap-2">
            <button aria-label="Previous" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
              className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 disabled:opacity-40 transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button aria-label="Next" disabled={page >= data.pagination.pages} onClick={() => setPage((p) => p + 1)}
              className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 disabled:opacity-40 transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default AuditLog;
