import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck, ShieldOff, Copy, Download, Check, KeyRound, RefreshCw, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi, type MfaStatus, type MfaSetup } from '../../api/auth.api';
import { Skeleton } from '../common/Loader';
import ErrorState from '../common/ErrorState';

type Phase = 'idle' | 'setup' | 'recovery';

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="card shadow-soft p-6">
    <div className="mb-5 pb-4 border-b border-gray-100">
      <h2 className="text-gray-900 font-semibold text-base flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-indigo-600" /> Two-Factor Authentication
      </h2>
      <p className="text-gray-500 text-sm mt-1">
        Add a second step to sign-in using a TOTP authenticator app (Google Authenticator, Authy, 1Password…).
      </p>
    </div>
    {children}
  </div>
);

const inputCls = `w-full bg-white border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 text-center tracking-[0.3em] font-semibold
  placeholder-gray-300 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

const RecoveryCodes = ({ codes, onDone }: { codes: string[]; onDone: () => void }) => {
  const [copied, setCopied] = useState(false);

  const copyAll = () => {
    navigator.clipboard.writeText(codes.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const download = () => {
    const blob = new Blob([`DataPulse recovery codes\nKeep these somewhere safe — each can be used once.\n\n${codes.join('\n')}\n`], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'datapulse-recovery-codes.txt'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="flex items-start gap-2 mb-4 p-3 rounded-xl bg-amber-50 border border-amber-100">
        <KeyRound className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="text-amber-800 text-xs leading-relaxed">
          Save these recovery codes now — they're shown <strong>only once</strong>. Each code works a single
          time if you lose access to your authenticator app.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4">
        {codes.map((c) => (
          <code key={c} className="bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 text-sm font-mono text-gray-800 text-center tracking-wide">
            {c}
          </code>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button onClick={copyAll} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
          {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy'}
        </button>
        <button onClick={download} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
          <Download className="w-3.5 h-3.5" /> Download
        </button>
        <button onClick={onDone} className="ml-auto px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors">
          I've saved these
        </button>
      </div>
    </div>
  );
};

const TwoFactorCard = () => {
  const [status, setStatus]     = useState<MfaStatus | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [phase, setPhase]       = useState<Phase>('idle');
  const [busy, setBusy]         = useState(false);
  const [setupData, setSetup]   = useState<MfaSetup | null>(null);
  const [code, setCode]         = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [action, setAction]     = useState<'disable' | 'regenerate' | null>(null); // inline code prompt for enabled state

  const loadStatus = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await authApi.mfaStatus();
      setStatus(res.data.data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e.response?.data?.message ?? 'Failed to load 2FA status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const err = (e: unknown, fallback: string) => {
    const x = e as { response?: { data?: { message?: string } } };
    toast.error(x.response?.data?.message ?? fallback);
  };

  const beginSetup = async () => {
    setBusy(true);
    try {
      const res = await authApi.mfaSetup();
      setSetup(res.data.data);
      setPhase('setup');
      setCode('');
    } catch (e) { err(e, 'Failed to start 2FA setup'); }
    finally { setBusy(false); }
  };

  const confirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authApi.mfaEnable(code.trim());
      setRecoveryCodes(res.data.data.recoveryCodes);
      setPhase('recovery');
      setCode('');
      toast.success('Two-factor authentication enabled');
    } catch (e) { err(e, 'Invalid code'); }
    finally { setBusy(false); }
  };

  const submitInlineAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (action === 'disable') {
        await authApi.mfaDisable(code.trim());
        toast.success('Two-factor authentication disabled');
        setAction(null); setCode('');
        await loadStatus();
      } else if (action === 'regenerate') {
        const res = await authApi.mfaRegenerateCodes(code.trim());
        setRecoveryCodes(res.data.data.recoveryCodes);
        setAction(null); setCode('');
        setPhase('recovery');
        toast.success('New recovery codes generated');
      }
    } catch (e) { err(e, 'Invalid code'); }
    finally { setBusy(false); }
  };

  const finishRecovery = async () => {
    setPhase('idle'); setRecoveryCodes([]);
    await loadStatus();
  };

  // ── Render ──
  if (loading) {
    return <Shell><Skeleton className="h-24 w-full rounded-xl" /></Shell>;
  }
  if (error || !status) {
    return <Shell><ErrorState kind="server" message={error ?? undefined} onRetry={loadStatus} compact /></Shell>;
  }

  // Recovery-codes reveal (after enable or regenerate)
  if (phase === 'recovery') {
    return <Shell><RecoveryCodes codes={recoveryCodes} onDone={finishRecovery} /></Shell>;
  }

  // Setup (QR + confirm)
  if (phase === 'setup' && setupData) {
    return (
      <Shell>
        <div className="flex flex-col sm:flex-row gap-6">
          <div className="shrink-0 text-center">
            <img src={setupData.qrDataUrl} alt="2FA QR code" className="w-40 h-40 rounded-xl border border-gray-100 mx-auto" />
            <p className="text-[11px] text-gray-400 mt-2">Scan with your authenticator app</p>
          </div>
          <div className="flex-1">
            <p className="text-sm text-gray-600 mb-2">Can't scan? Enter this key manually:</p>
            <code className="block bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 text-xs font-mono text-gray-800 break-all mb-4">
              {setupData.secret}
            </code>
            <form onSubmit={confirmEnable} className="space-y-3">
              <label className="block text-xs font-medium text-gray-700">Enter the 6-digit code to confirm</label>
              <input
                autoFocus value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456" className={inputCls} inputMode="numeric" autoComplete="one-time-code"
              />
              <div className="flex items-center gap-2">
                <button type="submit" disabled={busy || code.length < 6}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors disabled:opacity-50">
                  {busy ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  Verify &amp; enable
                </button>
                <button type="button" onClick={() => { setPhase('idle'); setCode(''); }}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      </Shell>
    );
  }

  // Idle — enabled or disabled
  return (
    <Shell>
      {status.enabled ? (
        <div>
          <div className="flex items-center gap-3 p-4 rounded-xl bg-green-50 border border-green-100 mb-4">
            <ShieldCheck className="w-5 h-5 text-green-600 shrink-0" />
            <div className="flex-1">
              <p className="text-green-800 text-sm font-semibold">Two-factor authentication is on</p>
              <p className="text-green-700 text-xs mt-0.5">{status.recoveryCodesRemaining} recovery code{status.recoveryCodesRemaining === 1 ? '' : 's'} remaining</p>
            </div>
          </div>

          {action ? (
            <motion.form initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} onSubmit={submitInlineAction} className="space-y-3">
              <label className="block text-xs font-medium text-gray-700">
                Enter a current 6-digit code {action === 'disable' ? 'to disable 2FA' : 'to regenerate recovery codes'}
              </label>
              <input autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9a-zA-Z-]/g, '').slice(0, 14))}
                placeholder="123456" className={inputCls} autoComplete="one-time-code" />
              <div className="flex items-center gap-2">
                <button type="submit" disabled={busy || code.trim().length < 6}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-colors disabled:opacity-50 ${action === 'disable' ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
                  {busy ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : action === 'disable' ? <ShieldOff className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
                  {action === 'disable' ? 'Disable 2FA' : 'Regenerate codes'}
                </button>
                <button type="button" onClick={() => { setAction(null); setCode(''); }}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                  <X className="w-3.5 h-3.5" /> Cancel
                </button>
              </div>
            </motion.form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => { setAction('regenerate'); setCode(''); }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                <RefreshCw className="w-4 h-4 text-gray-400" /> Regenerate recovery codes
              </button>
              <button onClick={() => { setAction('disable'); setCode(''); }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 text-sm text-red-600 hover:bg-red-50 transition-colors">
                <ShieldOff className="w-4 h-4" /> Disable
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
              <ShieldOff className="w-5 h-5 text-gray-400" />
            </div>
            <div>
              <p className="text-gray-900 text-sm font-medium">2FA is off</p>
              <p className="text-gray-500 text-xs">Protect your account with an authenticator app.</p>
            </div>
          </div>
          <button onClick={beginSetup} disabled={busy}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors disabled:opacity-50 shrink-0">
            {busy ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            Enable two-factor
          </button>
        </div>
      )}
    </Shell>
  );
};

export default TwoFactorCard;
