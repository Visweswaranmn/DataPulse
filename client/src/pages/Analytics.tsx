import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  FileText, CheckCircle, Clock, XCircle, Search, Trash2, Eye,
  ChevronLeft, ChevronRight,
} from 'lucide-react';
import { useAnalytics }  from '../hooks/useAnalytics';
import DashboardLayout   from '../components/common/DashboardLayout';
import EmptyState        from '../components/common/EmptyState';
import ErrorState        from '../components/common/ErrorState';
import { ReportGridSkeleton } from '../components/common/Skeletons';
import { staggerContainer, fadeUpItem } from '../utils/motion';
import type { ReportSummary } from '../types/analytics.types';

const STATUS_META = {
  ready:      { icon: CheckCircle, color: 'text-green-700',  bg: 'bg-green-50',  label: 'Ready'      },
  generating: { icon: Clock,       color: 'text-amber-700',  bg: 'bg-amber-50',  label: 'Generating' },
  failed:     { icon: XCircle,     color: 'text-red-700',    bg: 'bg-red-50',    label: 'Failed'     },
};

const Analytics = () => {
  const navigate = useNavigate();
  const {
    reports, pagination, isLoading, error,
    fetchReports, deleteReport,
  } = useAnalytics();

  const [searchInput, setSearchInput] = useState('');   // raw input (instant)
  const [search,   setSearch]   = useState('');          // debounced (drives fetch)
  const [status,   setStatus]   = useState('');
  const [page,     setPage]     = useState(1);

  // Debounce the search box so we don't fire a request on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadReports = () =>
    fetchReports({ page, limit: 15, status: status || undefined, search: search || undefined });

  useEffect(() => {
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status, search]);

  const handleStatus = (val: string) => { setStatus(val); setPage(1); };

  const firstLoad  = isLoading && reports.length === 0;
  const hardError  = !!error && reports.length === 0 && !isLoading;

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await deleteReport(id);
    toast.success('Report deleted');
  };

  const getUploadName = (r: ReportSummary) => {
    if (typeof r.uploadId === 'object' && r.uploadId !== null) return r.uploadId.originalName;
    return 'CSV file';
  };

  return (
    <DashboardLayout title="Analytics" subtitle="All AI-generated reports">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Search reports…"
            className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-soft focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
          />
        </div>
        <select
          value={status}
          onChange={e => handleStatus(e.target.value)}
          className="bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-700 shadow-soft focus:outline-none focus:border-indigo-500 transition-all"
        >
          <option value="">All statuses</option>
          <option value="ready">Ready</option>
          <option value="generating">Generating</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {firstLoad && <ReportGridSkeleton />}

      {hardError && (
        <ErrorState
          kind="server"
          message={error ?? undefined}
          onRetry={loadReports}
          retrying={isLoading}
        />
      )}

      {!firstLoad && !hardError && reports.length === 0 && (
        <EmptyState
          icon={FileText}
          title="No reports found"
          message={search || status ? 'Try adjusting your search or filters.' : 'Upload a CSV and generate your first AI report.'}
          action={
            !search && !status ? (
              <motion.button
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                onClick={() => navigate('/upload')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 text-white text-sm font-semibold shadow-glow-indigo"
              >
                Upload a dataset
              </motion.button>
            ) : undefined
          }
        />
      )}

      {/* Report cards grid */}
      {!hardError && reports.length > 0 && (
        <motion.div
          variants={staggerContainer(0.05)}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-6"
        >
          {reports.map((r) => {
            const meta = STATUS_META[r.status] ?? STATUS_META.failed;
            const Icon = meta.icon;
            return (
              <motion.div
                key={r._id}
                variants={fadeUpItem}
                onClick={() => r.status === 'ready' && navigate(`/analytics/reports/${r._id}`)}
                className={`group relative card card-interactive shadow-soft p-5 ${
                  r.status === 'ready' ? 'cursor-pointer' : ''
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-3 gap-2">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${meta.color} ${meta.bg}`}>
                    <Icon className="w-3 h-3" /> {meta.label}
                  </span>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {r.status === 'ready' && (
                      <button
                        aria-label="Open report"
                        onClick={e => { e.stopPropagation(); navigate(`/analytics/reports/${r._id}`); }}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      aria-label="Delete report"
                      onClick={e => handleDelete(e, r._id)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="text-gray-900 text-sm font-semibold mb-1 line-clamp-2 group-hover:text-indigo-700 transition-colors">{r.title}</h3>
                <p className="text-gray-400 text-xs mb-3">{getUploadName(r)}</p>

                {r.summary && (
                  <p className="text-gray-600 text-xs leading-relaxed line-clamp-2 mb-3">{r.summary}</p>
                )}

                <p className="text-gray-400 text-xs">
                  {new Date(r.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Pagination */}
      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => setPage(p => p - 1)}
            className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-50 shadow-soft disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-gray-500 text-sm tabular-nums">Page {page} of {pagination.pages}</span>
          <button
            aria-label="Next page"
            disabled={page >= pagination.pages}
            onClick={() => setPage(p => p + 1)}
            className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-50 shadow-soft disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </DashboardLayout>
  );
};

export default Analytics;
