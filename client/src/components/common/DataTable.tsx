import { useMemo, useState, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  Search, ChevronUp, ChevronDown, ChevronsUpDown,
  ChevronLeft, ChevronRight, Download, FileSpreadsheet,
  FileText, X, Check,
} from 'lucide-react';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import { TableSkeleton } from './Skeletons';
import type { LucideIcon } from 'lucide-react';

// ── Column definition ─────────────────────────────────────────────────
export interface Column<T> {
  key:          string;
  header:       string;
  /** Cell renderer. */
  cell:         (row: T) => ReactNode;
  /** Return a comparable value to make this column sortable. Omit to disable. */
  sortValue?:   (row: T) => string | number;
  /** Plain value for CSV/Excel export. Falls back to sortValue, then ''. */
  exportValue?: (row: T) => string | number;
  align?:       'left' | 'right' | 'center';
  headerClassName?: string;
  className?:   string;
  /** Hide this column below the `md` breakpoint (shown in the mobile card instead). */
  hideOnMobile?: boolean;
  width?:       string;
}

type SortDir = 'asc' | 'desc';

/** Enables server-driven pagination: `rows` is treated as already being just
 *  the current page (search/filter already applied server-side too). Client
 *  sort still applies, but only reorders the current page's rows — sorting
 *  the full server-side result set isn't supported. */
export interface ServerPagination {
  page:         number;
  totalPages:   number;
  total:        number;
  onPageChange: (page: number) => void;
}

interface DataTableProps<T> {
  columns:   Column<T>[];
  rows:      T[];
  rowKey:    (row: T) => string;

  loading?:  boolean;
  error?:    string | null;
  onRetry?:  () => void;

  // Global search — client-side by default. Pass onSearchChange to instead
  // forward the (debounced) query to the caller for a server-side search,
  // typically paired with serverPagination.
  searchable?:       boolean;
  searchPlaceholder?: string;
  searchAccessor?:   (row: T) => string;
  onSearchChange?:   (query: string) => void;

  /** When set, pagination is driven by the server — `rows` is just the
   *  current page and internal page-slicing is skipped. */
  serverPagination?: ServerPagination;

  // Column filters rendered inline in the toolbar (server- or client-driven — caller controls)
  toolbar?:          ReactNode;

  // Selection + bulk actions
  selectable?:  boolean;
  bulkActions?: (selected: T[], clearSelection: () => void) => ReactNode;

  // Client-side pagination
  pageSize?:  number;

  // Export
  exportFileName?: string;

  // Row behaviour
  rowActions?:  (row: T) => ReactNode;
  onRowClick?:  (row: T) => void;

  // Empty state
  emptyIcon?:    LucideIcon;
  emptyTitle?:   string;
  emptyMessage?: string;

  /** Mobile card renderer — falls back to a generic stacked layout. */
  mobileCard?:  (row: T) => ReactNode;

  columnCount?: number; // for skeleton sizing
  stickyHeader?: boolean;
}

// ── CSV / Excel builders ──────────────────────────────────────────────
const escapeCsv = (v: string | number) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function buildRows<T>(columns: Column<T>[], rows: T[]) {
  const cols = columns.filter(c => c.exportValue || c.sortValue);
  const header = cols.map(c => c.header);
  const body = rows.map(row =>
    cols.map(c => (c.exportValue ?? c.sortValue)!(row))
  );
  return { header, body };
}

function downloadBlob(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── Component ─────────────────────────────────────────────────────────
function DataTable<T>({
  columns, rows, rowKey,
  loading = false, error = null, onRetry,
  searchable = true, searchPlaceholder = 'Search…', searchAccessor, onSearchChange,
  serverPagination,
  toolbar,
  selectable = false, bulkActions,
  pageSize = 10,
  exportFileName = 'export',
  rowActions, onRowClick,
  emptyIcon, emptyTitle = 'No results', emptyMessage = 'Nothing to display yet.',
  mobileCard,
  columnCount,
  stickyHeader = true,
}: DataTableProps<T>) {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch]           = useState('');
  const [sortKey, setSortKey]         = useState<string | null>(null);
  const [sortDir, setSortDir]         = useState<SortDir>('asc');
  const [page, setPage]               = useState(1);
  const [selected, setSelected]       = useState<Set<string>>(new Set());
  const [exportOpen, setExportOpen]   = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  const isServerPaged = !!serverPagination;

  // Debounce search — either filters locally, or (with onSearchChange) tells
  // the caller to re-fetch server-side.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
      onSearchChange?.(searchInput.trim());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  // Close export menu on outside click
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Filter — skipped when the caller already filtered `rows` server-side.
  const filtered = useMemo(() => {
    if (isServerPaged || onSearchChange) return rows;
    if (!search || !searchAccessor) return rows;
    const q = search.toLowerCase();
    return rows.filter(r => searchAccessor(r).toLowerCase().includes(q));
  }, [rows, search, searchAccessor, isServerPaged, onSearchChange]);

  // Sort — in server-pagination mode this only reorders the current page,
  // since the full result set isn't available client-side.
  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find(c => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = col.sortValue!(a); const bv = col.sortValue!(b);
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
  }, [filtered, sortKey, sortDir, columns]);

  // Paginate — server mode: `rows` IS the current page already, no slicing.
  const totalPages = isServerPaged ? serverPagination.totalPages : Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage   = isServerPaged ? serverPagination.page : Math.min(page, totalPages);
  const totalCount = isServerPaged ? serverPagination.total : sorted.length;
  const pageRows   = useMemo(
    () => isServerPaged ? sorted : sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize, isServerPaged]
  );
  const goToPage = (next: number) => {
    if (isServerPaged) serverPagination.onPageChange(next);
    else setPage(next);
  };

  const toggleSort = useCallback((key: string) => {
    setSortKey(prev => {
      if (prev !== key) { setSortDir('asc'); return key; }
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
      return key;
    });
  }, []);

  const clearSelection = useCallback(() => setSelected(new Set()), []);
  const toggleRow = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const pageIds = pageRows.map(rowKey);
  const allPageSelected = pageIds.length > 0 && pageIds.every(id => selected.has(id));
  const toggleAllPage = () =>
    setSelected(prev => {
      const next = new Set(prev);
      if (allPageSelected) pageIds.forEach(id => next.delete(id));
      else pageIds.forEach(id => next.add(id));
      return next;
    });

  const selectedRows = rows.filter(r => selected.has(rowKey(r)));

  const doExport = (kind: 'csv' | 'excel') => {
    setExportOpen(false);
    const source = selectedRows.length ? selectedRows : sorted;
    const { header, body } = buildRows(columns, source);
    if (kind === 'csv') {
      const csv = [header, ...body].map(r => r.map(escapeCsv).join(',')).join('\n');
      downloadBlob(csv, 'text/csv;charset=utf-8;', `${exportFileName}.csv`);
    } else {
      // Excel-compatible: an HTML table with the .xls extension opens natively in Excel.
      const rowsHtml = [header, ...body]
        .map((r, i) =>
          `<tr>${r.map(c => `<${i === 0 ? 'th' : 'td'}>${String(c ?? '')}</${i === 0 ? 'th' : 'td'}>`).join('')}</tr>`
        ).join('');
      const html = `<html><head><meta charset="utf-8"></head><body><table border="1">${rowsHtml}</table></body></html>`;
      downloadBlob(html, 'application/vnd.ms-excel', `${exportFileName}.xls`);
    }
  };

  const colCount = columnCount ?? columns.length;

  // ── States ──
  if (loading && rows.length === 0) return <TableSkeleton rows={pageSize} cols={colCount} />;
  if (error && rows.length === 0) {
    return <ErrorState kind="server" message={error ?? undefined} onRetry={onRetry} retrying={loading} />;
  }

  const alignCls = (a?: string) => a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left';

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      {(searchable || toolbar) && (
        <div className="flex flex-wrap items-center gap-3">
          {searchable && (
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Search table"
                className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-9 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-soft focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
              />
              {searchInput && (
                <button
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          {toolbar}
          <div className="relative" ref={exportRef}>
            <button
              onClick={() => setExportOpen(v => !v)}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-sm text-gray-700 font-medium shadow-soft transition-colors"
            >
              <Download className="w-4 h-4 text-gray-500" /> Export
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full mt-2 z-30 bg-white border border-gray-100 rounded-xl shadow-lift overflow-hidden min-w-[180px]">
                <p className="px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-wider text-gray-400 font-bold">
                  {selectedRows.length ? `${selectedRows.length} selected` : `All ${sorted.length} rows`}
                </p>
                <button onClick={() => doExport('csv')} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                  <FileText className="w-3.5 h-3.5 text-blue-500" /> Export CSV
                </button>
                <button onClick={() => doExport('excel')} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-green-600" /> Export Excel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk actions bar */}
      {selectable && selectedRows.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-indigo-50 border border-indigo-100"
        >
          <span className="text-sm font-semibold text-indigo-700">{selectedRows.length} selected</span>
          <div className="flex items-center gap-2 ml-auto">
            {bulkActions?.(selectedRows, clearSelection)}
            <button onClick={clearSelection} className="text-indigo-500 hover:text-indigo-700 text-sm flex items-center gap-1">
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
        </motion.div>
      )}

      {/* Empty */}
      {sorted.length === 0 ? (
        emptyIcon
          ? <EmptyState icon={emptyIcon} title={emptyTitle} message={search ? 'Try adjusting your search or filters.' : emptyMessage} />
          : <div className="card shadow-soft p-10 text-center text-sm text-gray-500">{emptyTitle}</div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block card shadow-soft overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className={stickyHeader ? 'sticky top-0 z-10' : ''}>
                  <tr className="bg-gray-50/80 backdrop-blur-sm border-b border-gray-100 text-left text-xs text-gray-500 uppercase tracking-wide">
                    {selectable && (
                      <th className="px-4 py-3 w-10">
                        <button
                          role="checkbox"
                          aria-checked={allPageSelected}
                          aria-label="Select all rows on this page"
                          onClick={toggleAllPage}
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            allPageSelected ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300 hover:border-indigo-400'
                          }`}
                        >
                          {allPageSelected && <Check className="w-3 h-3 text-white" />}
                        </button>
                      </th>
                    )}
                    {columns.map(col => {
                      const sortable = !!col.sortValue;
                      const active = sortKey === col.key;
                      return (
                        <th
                          key={col.key}
                          style={col.width ? { width: col.width } : undefined}
                          className={`px-5 py-3 font-medium ${alignCls(col.align)} ${col.headerClassName ?? ''} ${col.hideOnMobile ? 'hidden lg:table-cell' : ''}`}
                        >
                          {sortable ? (
                            <button
                              onClick={() => toggleSort(col.key)}
                              className="inline-flex items-center gap-1 hover:text-gray-800 transition-colors group"
                              aria-label={`Sort by ${col.header}`}
                            >
                              {col.header}
                              {active
                                ? (sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-indigo-600" /> : <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />)
                                : <ChevronsUpDown className="w-3.5 h-3.5 text-gray-300 group-hover:text-gray-400" />}
                            </button>
                          ) : col.header}
                        </th>
                      );
                    })}
                    {rowActions && <th className="px-5 py-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {pageRows.map((row, i) => {
                    const id = rowKey(row);
                    const isSel = selected.has(id);
                    return (
                      <motion.tr
                        key={id}
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.015 }}
                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                        className={`transition-colors ${onRowClick ? 'cursor-pointer' : ''} ${isSel ? 'bg-indigo-50/40' : 'hover:bg-gray-50'}`}
                      >
                        {selectable && (
                          <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}>
                            <button
                              role="checkbox"
                              aria-checked={isSel}
                              aria-label="Select row"
                              onClick={() => toggleRow(id)}
                              className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                                isSel ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300 hover:border-indigo-400'
                              }`}
                            >
                              {isSel && <Check className="w-3 h-3 text-white" />}
                            </button>
                          </td>
                        )}
                        {columns.map(col => (
                          <td
                            key={col.key}
                            className={`px-5 py-3.5 ${alignCls(col.align)} ${col.className ?? ''} ${col.hideOnMobile ? 'hidden lg:table-cell' : ''}`}
                          >
                            {col.cell(row)}
                          </td>
                        ))}
                        {rowActions && (
                          <td className="px-5 py-3.5 text-right" onClick={e => e.stopPropagation()}>
                            {rowActions(row)}
                          </td>
                        )}
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {pageRows.map(row => {
              const id = rowKey(row);
              const isSel = selected.has(id);
              return (
                <div
                  key={id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`card shadow-soft p-4 ${onRowClick ? 'cursor-pointer' : ''} ${isSel ? 'ring-2 ring-indigo-200' : ''}`}
                >
                  {selectable && (
                    <div className="flex justify-end mb-2" onClick={e => e.stopPropagation()}>
                      <button
                        role="checkbox" aria-checked={isSel} aria-label="Select row"
                        onClick={() => toggleRow(id)}
                        className={`w-4 h-4 rounded border flex items-center justify-center ${isSel ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300'}`}
                      >
                        {isSel && <Check className="w-3 h-3 text-white" />}
                      </button>
                    </div>
                  )}
                  {mobileCard
                    ? mobileCard(row)
                    : columns.filter(c => !c.hideOnMobile).map(col => (
                        <div key={col.key} className="flex justify-between gap-3 py-1.5 border-b border-gray-50 last:border-0">
                          <span className="text-xs text-gray-400 font-medium">{col.header}</span>
                          <span className="text-sm text-gray-800 text-right">{col.cell(row)}</span>
                        </div>
                      ))}
                  {rowActions && (
                    <div className="flex justify-end gap-1.5 mt-3 pt-3 border-t border-gray-100" onClick={e => e.stopPropagation()}>
                      {rowActions(row)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
              <p className="text-xs text-gray-500 tabular-nums">
                Showing {(safePage - 1) * pageSize + 1}–{Math.min((safePage - 1) * pageSize + pageRows.length, totalCount)} of {totalCount}
              </p>
              <div className="flex items-center gap-2">
                <button
                  aria-label="Previous page"
                  disabled={safePage <= 1}
                  onClick={() => goToPage(Math.max(1, safePage - 1))}
                  className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm text-gray-500 tabular-nums px-1">Page {safePage} / {totalPages}</span>
                <button
                  aria-label="Next page"
                  disabled={safePage >= totalPages}
                  onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
                  className="grid place-items-center w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:text-gray-900 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default DataTable;
