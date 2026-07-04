import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Key, Plus, Copy, Check, Trash2, Clock, RefreshCw, Shield, AlertTriangle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiKeyApi } from '../../api/apiKey.api';
import type { ApiKey, CreatedApiKey, ApiKeyScope } from '../../types/apiKey.types';
import { formatDate } from '../../utils/format';

const SCOPES: { key: ApiKeyScope; label: string }[] = [
  { key: 'analytics:read',  label: 'Read analytics' },
  { key: 'analytics:write', label: 'Generate reports' },
  { key: 'uploads:read',    label: 'Read uploads' },
  { key: 'uploads:write',   label: 'Create / delete uploads' },
  { key: 'reports:read',    label: 'Export reports' },
];

const EXPIRY_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Never',    value: null },
  { label: '30 days',  value: 30 },
  { label: '90 days',  value: 90 },
  { label: '1 year',   value: 365 },
];

const inputCls = `w-full bg-white border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900
  placeholder-gray-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

const isExpired = (k: ApiKey) => !!k.expiresAt && new Date(k.expiresAt).getTime() < Date.now();

const RevealBanner = ({ raw, onDismiss }: { raw: string; onDismiss: () => void }) => {
  const [copied, setCopied] = useState(false);
  const copy = () => { navigator.clipboard.writeText(raw); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
      className="card shadow-soft border-amber-300 bg-amber-50/50 p-5 mb-5">
      <p className="text-amber-900 text-sm font-semibold mb-1">Copy your key now</p>
      <p className="text-amber-700 text-xs mb-3">This is the only time it will be shown. Store it somewhere safe.</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 bg-white border border-amber-200 rounded-lg px-3 py-2 text-xs font-mono text-gray-800 overflow-x-auto whitespace-nowrap">{raw}</code>
        <button onClick={copy} className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition-colors">
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <button onClick={onDismiss} className="text-amber-700 text-xs mt-3 hover:text-amber-900">Dismiss</button>
    </motion.div>
  );
};

const ApiKeysCard = ({ isAdmin }: { isAdmin: boolean }) => {
  const [keys, setKeys]         = useState<ApiKey[]>([]);
  const [loading, setLoading]   = useState(true);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId]     = useState<string | null>(null);
  const [revealed, setRevealed] = useState<CreatedApiKey | null>(null);

  // create form
  const [name, setName]         = useState('');
  const [scopes, setScopes]     = useState<ApiKeyScope[]>(SCOPES.map((s) => s.key));
  const [expiry, setExpiry]     = useState<number | null>(90);
  const [rateLimit, setRate]    = useState(60);

  const load = async () => {
    setLoading(true);
    try { const res = await apiKeyApi.list(); setKeys(res.data.data.keys); }
    catch { toast.error('Failed to load API keys'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const toggleScope = (s: ApiKeyScope) =>
    setScopes((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (scopes.length === 0) { toast.error('Select at least one scope'); return; }
    setCreating(true);
    try {
      const res = await apiKeyApi.create({ name: name.trim(), scopes, expiresInDays: expiry, rateLimitPerMin: rateLimit });
      setRevealed(res.data.data.key);
      setName('');
      await load();
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      toast.error(e2.response?.data?.message ?? 'Failed to create API key');
    } finally { setCreating(false); }
  };

  const handleRotate = async (id: string) => {
    if (!window.confirm('Rotate this key? The current secret stops working immediately and a new one is issued.')) return;
    setBusyId(id);
    try { const res = await apiKeyApi.rotate(id); setRevealed(res.data.data.key); await load(); toast.success('Key rotated'); }
    catch { toast.error('Failed to rotate key'); }
    finally { setBusyId(null); }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm('Revoke this key? Applications using it will stop working.')) return;
    setBusyId(id);
    try { await apiKeyApi.revoke(id); toast.success('API key revoked'); await load(); }
    catch { toast.error('Failed to revoke key'); }
    finally { setBusyId(null); }
  };

  if (!isAdmin) {
    return (
      <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
        <Shield className="w-5 h-5 text-amber-600 shrink-0" />
        <p className="text-amber-800 text-sm">You need <strong>Admin</strong> role to manage API keys.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {revealed && <RevealBanner raw={revealed.rawKey} onDismiss={() => setRevealed(null)} />}

      {/* Create */}
      <div className="card shadow-soft p-6">
        <h2 className="text-gray-900 font-semibold text-base mb-1">Create API Key</h2>
        <p className="text-gray-500 text-sm mb-5">
          Grant programmatic access with <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">Authorization: Bearer dp_live_…</code>. Scope it to the minimum it needs.
        </p>
        <form onSubmit={handleCreate} className="space-y-4">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Key name, e.g. CI pipeline" className={inputCls} />

          <div>
            <p className="text-xs font-medium text-gray-700 mb-2">Scopes</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SCOPES.map(({ key, label }) => (
                <label key={key} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${scopes.includes(key) ? 'border-indigo-200 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                  <input type="checkbox" checked={scopes.includes(key)} onChange={() => toggleScope(key)} className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                  <span className="text-sm text-gray-700">{label}</span>
                  <code className="ml-auto text-[10px] text-gray-400 font-mono">{key}</code>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Expiration</label>
              <select value={expiry === null ? 'never' : String(expiry)} onChange={(e) => setExpiry(e.target.value === 'never' ? null : Number(e.target.value))} className={inputCls}>
                {EXPIRY_OPTIONS.map((o) => <option key={o.label} value={o.value === null ? 'never' : o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Rate limit (req/min, 0 = unlimited)</label>
              <input type="number" min={0} max={10000} value={rateLimit} onChange={(e) => setRate(Math.max(0, Number(e.target.value)))} className={inputCls} />
            </div>
          </div>

          <button type="submit" disabled={creating || !name.trim()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors disabled:opacity-50">
            {creating ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Plus className="w-4 h-4" />}
            Create key
          </button>
        </form>
      </div>

      {/* List */}
      <div className="card shadow-soft p-6">
        <h2 className="text-gray-900 font-semibold text-base mb-4">Active Keys</h2>
        {loading ? (
          <div className="space-y-2">{Array.from({ length: 2 }).map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
        ) : keys.length === 0 ? (
          <p className="text-gray-400 text-sm text-center py-6">No API keys yet.</p>
        ) : (
          <div className="space-y-2.5">
            {keys.map((k) => {
              const expired = isExpired(k);
              return (
                <div key={k._id} className={`rounded-xl border p-4 ${k.revoked || expired ? 'border-gray-100 bg-gray-50' : 'border-gray-200'}`}>
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0">
                      <Key className="w-4 h-4 text-indigo-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-gray-900 text-sm font-medium truncate">{k.name}</p>
                        {k.revoked && <span className="text-[10px] font-semibold uppercase text-gray-500 bg-gray-200 px-1.5 py-0.5 rounded">Revoked</span>}
                        {!k.revoked && expired && <span className="text-[10px] font-semibold uppercase text-red-600 bg-red-50 px-1.5 py-0.5 rounded">Expired</span>}
                      </div>
                      <p className="text-gray-400 text-xs font-mono mt-0.5">{k.keyPrefix}…</p>

                      {/* Scope badges */}
                      <div className="flex flex-wrap gap-1 mt-2">
                        {k.scopes.map((s) => (
                          <span key={s} className="text-[10px] font-medium text-indigo-600 bg-indigo-50 border border-indigo-100 rounded px-1.5 py-0.5">{s}</span>
                        ))}
                      </div>

                      {/* Meta */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-gray-400">
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{k.lastUsedAt ? `Used ${formatDate(k.lastUsedAt)}` : 'Never used'}</span>
                        <span>{k.usageCount.toLocaleString()} calls</span>
                        <span>{k.rateLimitPerMin > 0 ? `${k.rateLimitPerMin}/min` : 'Unlimited'}</span>
                        <span className="flex items-center gap-1">
                          {k.expiresAt ? <>{expired ? <AlertTriangle className="w-3 h-3 text-red-400" /> : null}Expires {formatDate(k.expiresAt)}</> : 'No expiry'}
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    {!k.revoked && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => handleRotate(k._id)} disabled={busyId === k._id} title="Rotate key"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors disabled:opacity-50">
                          <RefreshCw className={`w-4 h-4 ${busyId === k._id ? 'animate-spin' : ''}`} />
                        </button>
                        <button onClick={() => handleRevoke(k._id)} disabled={busyId === k._id} title="Revoke key" aria-label="Revoke key"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ApiKeysCard;
