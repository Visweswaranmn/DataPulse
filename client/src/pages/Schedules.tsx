import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  CalendarClock, Plus, Play, Trash2, ToggleLeft, ToggleRight, X,
  FileText, FileSpreadsheet, File, Mail, CheckCircle2, XCircle,
} from 'lucide-react';
import { scheduleApi } from '../api/schedule.api';
import { useUpload } from '../hooks/useUpload';
import DashboardLayout from '../components/common/DashboardLayout';
import EmptyState      from '../components/common/EmptyState';
import ErrorState      from '../components/common/ErrorState';
import { RowsSkeleton } from '../components/common/Skeletons';
import { formatDateTime } from '../utils/format';
import type { ReportSchedule, ScheduleFrequency, ExportFormat, CreateScheduleInput } from '../types/schedule.types';

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FORMAT_META: Record<ExportFormat, { label: string; icon: typeof FileText; color: string }> = {
  pdf:   { label: 'PDF',   icon: FileText,        color: '#DC2626' },
  excel: { label: 'Excel', icon: FileSpreadsheet, color: '#16A34A' },
  csv:   { label: 'CSV',   icon: File,            color: '#2563EB' },
};

const cadenceText = (s: ReportSchedule) => {
  const h = `${String(s.hourUtc).padStart(2, '0')}:00 UTC`;
  if (s.frequency === 'daily')  return `Daily at ${h}`;
  if (s.frequency === 'weekly') return `Weekly on ${DOW[s.dayOfWeek]} at ${h}`;
  return `Monthly on day ${s.dayOfMonth} at ${h}`;
};

const uploadName = (u: ReportSchedule['uploadId']) =>
  typeof u === 'object' && u ? u.originalName : 'Dataset';

const emptyForm = (): CreateScheduleInput => ({
  name: '', uploadId: '', frequency: 'weekly', hourUtc: 8, dayOfWeek: 1, dayOfMonth: 1, formats: ['pdf'], recipients: [],
});

const Schedules = () => {
  const { uploads, fetchUploads } = useUpload();
  const [schedules, setSchedules] = useState<ReportSchedule[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [showForm, setShowForm]   = useState(false);
  const [busyId, setBusyId]       = useState<string | null>(null);
  const [saving, setSaving]       = useState(false);

  const [form, setForm]           = useState<CreateScheduleInput>(emptyForm());
  const [recipientsRaw, setRecipientsRaw] = useState('');

  const load = async () => {
    setLoading(true); setError(null);
    try { const res = await scheduleApi.list(); setSchedules(res.data.data.schedules); }
    catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e.response?.data?.message ?? 'Failed to load schedules');
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); fetchUploads({ limit: 100 }); /* eslint-disable-next-line */ }, []);

  const completedUploads = uploads.filter((u) => u.status === 'completed');

  const toggleFormat = (f: ExportFormat) =>
    setForm((p) => ({ ...p, formats: p.formats.includes(f) ? p.formats.filter((x) => x !== f) : [...p.formats, f] }));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const recipients = recipientsRaw.split(/[,\n]/).map((r) => r.trim()).filter(Boolean);
    if (!form.name.trim())   { toast.error('Enter a schedule name'); return; }
    if (!form.uploadId)      { toast.error('Choose a dataset'); return; }
    if (form.formats.length === 0) { toast.error('Select at least one format'); return; }
    if (recipients.length === 0)   { toast.error('Add at least one recipient email'); return; }

    setSaving(true);
    try {
      await scheduleApi.create({ ...form, recipients });
      toast.success('Schedule created');
      setShowForm(false); setForm(emptyForm()); setRecipientsRaw('');
      await load();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Failed to create schedule');
    } finally { setSaving(false); }
  };

  const runNow = async (id: string) => {
    setBusyId(id);
    try { await scheduleApi.run(id); toast.success('Report generated and emailed'); await load(); }
    catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Run failed');
    } finally { setBusyId(null); }
  };

  const toggleEnabled = async (s: ReportSchedule) => {
    setBusyId(s._id);
    try { await scheduleApi.update(s._id, { enabled: !s.enabled }); await load(); }
    catch { toast.error('Could not update schedule'); }
    finally { setBusyId(null); }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this schedule? It will stop delivering reports.')) return;
    setBusyId(id);
    try { await scheduleApi.remove(id); toast.success('Schedule deleted'); await load(); }
    catch { toast.error('Delete failed'); }
    finally { setBusyId(null); }
  };

  const inputCls = 'w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all';

  return (
    <DashboardLayout
      title="Scheduled Reports"
      subtitle="Automatically generate and email reports on a recurring schedule"
      actions={
        <button onClick={() => setShowForm((v) => !v)} className="btn btn-sm btn-primary">
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? 'Cancel' : 'New Schedule'}
        </button>
      }
    >
      {/* Create form */}
      <AnimatePresence>
        {showForm && (
          <motion.form
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            onSubmit={handleCreate}
            className="card shadow-soft p-6 mb-6 overflow-hidden"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Schedule name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Weekly sales summary" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Dataset</label>
                <select value={form.uploadId} onChange={(e) => setForm({ ...form, uploadId: e.target.value })} className={inputCls}>
                  <option value="">Select a dataset…</option>
                  {completedUploads.map((u) => <option key={u._id} value={u._id}>{u.originalName}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Frequency</label>
                <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as ScheduleFrequency })} className={inputCls}>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">Hour (UTC)</label>
                  <input type="number" min={0} max={23} value={form.hourUtc} onChange={(e) => setForm({ ...form, hourUtc: Math.min(23, Math.max(0, Number(e.target.value))) })} className={inputCls} />
                </div>
                {form.frequency === 'weekly' && (
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Day of week</label>
                    <select value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })} className={inputCls}>
                      {DOW.map((d, i) => <option key={d} value={i}>{d}</option>)}
                    </select>
                  </div>
                )}
                {form.frequency === 'monthly' && (
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Day of month (1–28)</label>
                    <input type="number" min={1} max={28} value={form.dayOfMonth} onChange={(e) => setForm({ ...form, dayOfMonth: Math.min(28, Math.max(1, Number(e.target.value))) })} className={inputCls} />
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-medium text-gray-700 mb-2">Formats</label>
              <div className="flex gap-2">
                {(Object.keys(FORMAT_META) as ExportFormat[]).map((f) => {
                  const meta = FORMAT_META[f]; const Icon = meta.icon; const on = form.formats.includes(f);
                  return (
                    <button type="button" key={f} onClick={() => toggleFormat(f)}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm transition-colors ${on ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                      <Icon className="w-3.5 h-3.5" style={{ color: on ? undefined : meta.color }} /> {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Recipients (comma-separated emails)</label>
              <input value={recipientsRaw} onChange={(e) => setRecipientsRaw(e.target.value)} placeholder="team@company.com, cfo@company.com" className={inputCls} />
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button type="submit" disabled={saving} className="btn btn-sm btn-primary">
                {saving ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <CalendarClock className="w-4 h-4" />}
                Create schedule
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn btn-sm btn-secondary">Cancel</button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {loading && <RowsSkeleton rows={4} />}
      {error && !loading && <ErrorState kind="server" message={error} onRetry={load} />}

      {!loading && !error && schedules.length === 0 && (
        <EmptyState
          icon={CalendarClock}
          title="No schedules yet"
          message="Create a schedule to automatically generate a report and email it to your team on a recurring basis."
          action={<button onClick={() => setShowForm(true)} className="btn btn-sm btn-primary"><Plus className="w-4 h-4" /> New Schedule</button>}
        />
      )}

      {!loading && !error && schedules.length > 0 && (
        <div className="space-y-3">
          {schedules.map((s) => (
            <motion.div key={s._id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className={`card shadow-soft p-5 ${!s.enabled ? 'opacity-70' : ''}`}>
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0">
                  <CalendarClock className="w-5 h-5 text-indigo-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-gray-900 font-semibold text-sm">{s.name}</p>
                    {!s.enabled && <span className="text-[10px] font-semibold uppercase text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">Paused</span>}
                    {s.lastStatus === 'ok'     && <span className="flex items-center gap-1 text-[11px] text-green-600"><CheckCircle2 className="w-3 h-3" /> last run OK</span>}
                    {s.lastStatus === 'failed' && <span className="flex items-center gap-1 text-[11px] text-red-600"   title={s.lastError ?? ''}><XCircle className="w-3 h-3" /> last run failed</span>}
                  </div>
                  <p className="text-gray-500 text-xs mt-0.5">{uploadName(s.uploadId)} · {cadenceText(s)}</p>

                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {s.formats.map((f) => {
                      const m = FORMAT_META[f];
                      return <span key={f} className="text-[10px] font-medium px-1.5 py-0.5 rounded" style={{ color: m.color, background: `${m.color}14` }}>{m.label}</span>;
                    })}
                    <span className="flex items-center gap-1 text-[11px] text-gray-400 ml-1"><Mail className="w-3 h-3" />{s.recipients.length} recipient{s.recipients.length === 1 ? '' : 's'}</span>
                  </div>

                  <p className="text-[11px] text-gray-400 mt-2">
                    Next run {formatDateTime(s.nextRunAt)}{s.lastRunAt ? ` · last ran ${formatDateTime(s.lastRunAt)}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => runNow(s._id)} disabled={busyId === s._id} title="Run now" aria-label="Run schedule now"
                    className="p-2 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors disabled:opacity-50">
                    <Play className={`w-4 h-4 ${busyId === s._id ? 'animate-pulse' : ''}`} />
                  </button>
                  <button onClick={() => toggleEnabled(s)} disabled={busyId === s._id} title={s.enabled ? 'Pause' : 'Resume'}
                    aria-label={s.enabled ? 'Pause schedule' : 'Resume schedule'} aria-pressed={s.enabled}
                    className="p-1 rounded-lg text-gray-400 hover:text-gray-700 transition-colors disabled:opacity-50">
                    {s.enabled ? <ToggleRight className="w-7 h-7 text-indigo-600" /> : <ToggleLeft className="w-7 h-7" />}
                  </button>
                  <button onClick={() => remove(s._id)} disabled={busyId === s._id} title="Delete" aria-label="Delete schedule"
                    className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
};

export default Schedules;
