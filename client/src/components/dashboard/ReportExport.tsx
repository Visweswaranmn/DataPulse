import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download, Loader2, FileText, FileSpreadsheet,
  ChevronDown, FileJson, File, CheckCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { analyticsApi } from '../../api/analytics.api';
import type { Report } from '../../types/analytics.types';

interface Props { report: Report }

const fileSafe = (t: string) => t.replace(/[^a-z0-9]/gi, '_').toLowerCase();

type ExportFormat = 'pdf' | 'excel' | 'csv' | 'json';

const FORMATS: { key: ExportFormat; label: string; ext: string; icon: React.ElementType; color: string }[] = [
  { key: 'pdf',   label: 'Export as PDF',   ext: 'pdf',  icon: FileText,        color: '#DC2626' },
  { key: 'excel', label: 'Export as Excel', ext: 'xlsx', icon: FileSpreadsheet, color: '#16A34A' },
  { key: 'csv',   label: 'Export as CSV',   ext: 'csv',  icon: File,            color: '#2563EB' },
  { key: 'json',  label: 'Export as JSON',  ext: 'json', icon: FileJson,        color: '#7C3AED' },
];

const ReportExport = ({ report }: Props) => {
  const [exporting, setExporting]   = useState<ExportFormat | null>(null);
  const [menuOpen, setMenuOpen]     = useState(false);
  const [lastDone, setLastDone]     = useState<ExportFormat | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleExport = async (format: ExportFormat) => {
    setMenuOpen(false);
    setExporting(format);
    setLastDone(null);

    try {
      const base = fileSafe(report.title);

      if (format === 'csv') {
        // Build CSV from KPIs + summary client-side
        const rows: string[][] = [['Section', 'Label', 'Value']];
        (report.kpis ?? []).forEach(k => rows.push(['KPI', k.label, k.value]));
        (report.insights ?? []).forEach(i => rows.push(['Insight', i.title, i.description.replace(/"/g, '""')]));
        (report.anomalies ?? []).forEach(a => rows.push(['Anomaly', a.column, a.description.replace(/"/g, '""')]));
        const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a'); a.href = url; a.download = `${base}_report.csv`; a.click();
        URL.revokeObjectURL(url);
      } else if (format === 'json') {
        const payload = {
          title:     report.title,
          status:    report.status,
          industry:  report.industry,
          summary:   report.summary,
          kpis:      report.kpis ?? [],
          insights:  report.insights ?? [],
          anomalies: report.anomalies ?? [],
          charts:    (report.charts ?? []).map(c => ({ type: c.type, title: c.title, rows: c.data.length })),
          exportedAt: new Date().toISOString(),
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a'); a.href = url; a.download = `${base}_report.json`; a.click();
        URL.revokeObjectURL(url);
      } else {
        const res  = await analyticsApi.exportReport(report._id, format);
        const mime = format === 'pdf'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        const blob = new Blob([res.data], { type: mime });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a'); a.href = url; a.download = `${base}_report.${format === 'pdf' ? 'pdf' : 'xlsx'}`; a.click();
        URL.revokeObjectURL(url);
      }

      setLastDone(format);
      toast.success(`${format.toUpperCase()} exported successfully`);
    } catch {
      toast.error(`Failed to export ${format.toUpperCase()}`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setMenuOpen(v => !v)}
        disabled={!!exporting}
        className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-indigo-50 hover:border-indigo-200 text-sm text-gray-700 font-semibold shadow-sm transition-all disabled:opacity-50"
      >
        {exporting
          ? <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          : <Download className="w-4 h-4 text-indigo-600" />}
        Export
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${menuOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 top-full mt-2 z-30 bg-white border border-gray-100 rounded-2xl shadow-xl overflow-hidden min-w-[200px]"
            style={{ boxShadow: '0 16px 48px -12px rgba(16,24,40,0.22)' }}
          >
            <div className="px-3 pt-3 pb-1">
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider px-1">Download report as</p>
            </div>
            {FORMATS.map(f => {
              const FIcon = f.icon;
              const done  = lastDone === f.key;
              return (
                <button
                  key={f.key}
                  onClick={() => handleExport(f.key)}
                  disabled={!!exporting}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  <div className="w-6 h-6 rounded-md flex items-center justify-center" style={{ background: `${f.color}15` }}>
                    <FIcon className="w-3.5 h-3.5" style={{ color: f.color }} />
                  </div>
                  <span className="flex-1 text-left font-medium text-[13px]">{f.label}</span>
                  {done && <CheckCircle className="w-3.5 h-3.5 text-green-500" />}
                </button>
              );
            })}
            <div className="border-t border-gray-100 px-4 py-2.5">
              <p className="text-[10px] text-gray-400 leading-relaxed">
                CSV &amp; JSON are generated client-side.<br />PDF &amp; Excel via server.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ReportExport;
