import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Building2, Ban, CheckCircle2, Trash2, Users, Database, FileText,
} from 'lucide-react';
import { useAdmin } from '../../hooks/useAdmin';
import AdminLayout from '../../components/admin/AdminLayout';
import DataTable, { type Column } from '../../components/common/DataTable';
import { formatDate } from '../../utils/format';
import type { TenantPlan, AdminTenantSummary } from '../../types/admin.types';

const PLAN_OPTIONS: { value: TenantPlan | ''; label: string }[] = [
  { value: '', label: 'All plans' },
  { value: 'free', label: 'Free' },
  { value: 'pro', label: 'Pro' },
  { value: 'enterprise', label: 'Enterprise' },
];

const STATUS_OPTIONS: { value: 'active' | 'suspended' | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
];

const PLAN_BADGE: Record<TenantPlan, string> = {
  free:       'bg-gray-100 text-gray-700',
  pro:        'bg-indigo-50 text-indigo-700',
  enterprise: 'bg-violet-50 text-violet-700',
};

const PAGE_SIZE = 20;

const AdminTenants = () => {
  const {
    tenants, pagination, isLoading, isProcessing, error,
    fetchTenants, suspendTenant, activateTenant, deleteTenant,
  } = useAdmin();

  const [plan, setPlan]     = useState<TenantPlan | ''>('');
  const [status, setStatus] = useState<'active' | 'suspended' | ''>('');
  const [search, setSearch] = useState(''); // set via DataTable's onSearchChange — it already debounces internally
  const [page, setPage]     = useState(1);

  const handleSearchChange = (q: string) => { setSearch(q); setPage(1); };

  // Server-driven: page/search/plan/status are all forwarded to the API —
  // DataTable only ever renders the current page's rows (see serverPagination
  // below). Previously this called fetchTenants() with no page/limit at all,
  // silently relying on the backend's default 20-row limit while DataTable
  // paginated client-side over just those 20 — meaning search/sort/paging
  // beyond the first 20 tenants never actually reached the server.
  const load = () => fetchTenants({ page, limit: PAGE_SIZE, search: search || undefined, plan: plan || undefined, status: status || undefined });

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, plan, status, search]);

  const handlePlan = (val: TenantPlan | '') => { setPlan(val); setPage(1); };
  const handleStatus = (val: 'active' | 'suspended' | '') => { setStatus(val); setPage(1); };

  const handleSuspend = async (id: string, name: string) => {
    const r = await suspendTenant(id);
    if (r.meta.requestStatus === 'fulfilled') toast.success(`${name} suspended`);
    else toast.error('Failed to suspend tenant');
  };
  const handleActivate = async (id: string, name: string) => {
    const r = await activateTenant(id);
    if (r.meta.requestStatus === 'fulfilled') toast.success(`${name} activated`);
    else toast.error('Failed to activate tenant');
  };
  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Permanently delete "${name}" and all its data (users, uploads, reports, billing)? This cannot be undone.`)) return;
    const r = await deleteTenant(id);
    if (r.meta.requestStatus === 'fulfilled') toast.success(`${name} deleted`);
    else toast.error('Failed to delete tenant');
  };

  const iconBtn = 'p-2 rounded-lg transition-colors disabled:opacity-50';

  const columns: Column<AdminTenantSummary>[] = [
    {
      key: 'name',
      header: 'Tenant',
      sortValue: t => t.name.toLowerCase(),
      exportValue: t => t.name,
      cell: t => (
        <div>
          <p className="font-medium text-gray-900">{t.name}</p>
          <p className="text-xs text-gray-400">{t.slug}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      sortValue: t => t.plan,
      exportValue: t => t.plan,
      cell: t => (
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${PLAN_BADGE[t.plan]}`}>
          {t.plan}
        </span>
      ),
    },
    {
      key: 'usage',
      header: 'Usage',
      hideOnMobile: true,
      exportValue: t => `${t.memberCount} members / ${t.uploadCount} uploads / ${t.reportCount} reports`,
      cell: t => (
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" />{t.memberCount}</span>
          <span className="flex items-center gap-1"><Database className="w-3.5 h-3.5" />{t.uploadCount}</span>
          <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5" />{t.reportCount}</span>
        </div>
      ),
    },
    {
      key: 'created',
      header: 'Created',
      hideOnMobile: true,
      sortValue: t => new Date(t.createdAt).getTime(),
      exportValue: t => formatDate(t.createdAt),
      cell: t => <span className="text-xs text-gray-500">{formatDate(t.createdAt)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: t => (t.isActive ? 'active' : 'suspended'),
      exportValue: t => (t.isActive ? 'Active' : 'Suspended'),
      cell: t => (
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
          t.isActive ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
        }`}>
          {t.isActive ? 'Active' : 'Suspended'}
        </span>
      ),
    },
  ];

  const selectCls = 'bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-gray-700 shadow-soft focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all';

  return (
    <AdminLayout title="Tenants" subtitle="Search, filter, and manage every workspace on the platform">
      <DataTable<AdminTenantSummary>
        columns={columns}
        rows={tenants}
        rowKey={t => t.id}
        loading={isLoading}
        error={error}
        onRetry={load}
        searchable
        searchPlaceholder="Search by name or slug…"
        onSearchChange={handleSearchChange}
        serverPagination={pagination ? {
          page: pagination.page,
          totalPages: pagination.totalPages,
          total: pagination.total,
          onPageChange: setPage,
        } : undefined}
        pageSize={PAGE_SIZE}
        exportFileName="tenants"
        emptyIcon={Building2}
        emptyTitle="No tenants found"
        emptyMessage="No workspaces match the current filters."
        selectable
        toolbar={
          <>
            <select value={plan} onChange={e => handlePlan(e.target.value as TenantPlan | '')} className={selectCls} aria-label="Filter by plan">
              {PLAN_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select value={status} onChange={e => handleStatus(e.target.value as typeof status)} className={selectCls} aria-label="Filter by status">
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </>
        }
        bulkActions={(selected, clear) => (
          <>
            <button
              disabled={isProcessing}
              onClick={async () => {
                for (const t of selected) if (t.isActive) await suspendTenant(t.id);
                toast.success(`${selected.length} tenant(s) suspended`);
                clear();
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold transition-colors disabled:opacity-50"
            >
              Suspend
            </button>
            <button
              disabled={isProcessing}
              onClick={async () => {
                for (const t of selected) if (!t.isActive) await activateTenant(t.id);
                toast.success(`${selected.length} tenant(s) activated`);
                clear();
              }}
              className="px-3 py-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 text-xs font-semibold transition-colors disabled:opacity-50"
            >
              Activate
            </button>
          </>
        )}
        rowActions={t => (
          <div className="flex items-center justify-end gap-1.5">
            {t.isActive ? (
              <button disabled={isProcessing} onClick={() => handleSuspend(t.id, t.name)} title="Suspend tenant" aria-label={`Suspend ${t.name}`} className={`${iconBtn} text-amber-600 hover:bg-amber-50`}>
                <Ban className="w-4 h-4" />
              </button>
            ) : (
              <button disabled={isProcessing} onClick={() => handleActivate(t.id, t.name)} title="Activate tenant" aria-label={`Activate ${t.name}`} className={`${iconBtn} text-green-600 hover:bg-green-50`}>
                <CheckCircle2 className="w-4 h-4" />
              </button>
            )}
            <button disabled={isProcessing} onClick={() => handleDelete(t.id, t.name)} title="Delete tenant" aria-label={`Delete ${t.name}`} className={`${iconBtn} text-red-600 hover:bg-red-50`}>
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      />
    </AdminLayout>
  );
};

export default AdminTenants;
