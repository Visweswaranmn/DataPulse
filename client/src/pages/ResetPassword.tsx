import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, ArrowLeft, Eye, EyeOff, Check, CheckCircle2, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../api/auth.api';
import { PASSWORD_RULES, getPasswordStrength } from '../utils/constants';

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword]   = useState('');
  const [confirm,  setConfirm]    = useState('');
  const [showPw,   setShowPw]     = useState(false);
  const [isLoading, setLoading]   = useState(false);
  const [done,     setDone]       = useState(false);

  const strength = getPasswordStrength(password);

  const inputClass = `w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 text-sm
     focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { toast.error('Passwords do not match'); return; }
    if (strength.score < 75)  { toast.error('Please use a stronger password'); return; }

    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
      toast.success('Password reset — you can now sign in');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      toast.error(e2.response?.data?.message ?? 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#F8FAFC] p-6">
        <div className="w-full max-w-md card shadow-card p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-gray-900 mb-1.5">Invalid reset link</h2>
          <p className="text-gray-500 text-sm mb-6">This password reset link is missing its token. Request a new one.</p>
          <Link to="/forgot-password" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">Request new link</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#F8FAFC] p-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md"
      >
        <div className="flex items-center gap-2.5 mb-8 justify-center">
          <div className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold text-gray-900 tracking-tight">DataPulse</span>
        </div>

        <div className="card shadow-card p-8">
          {!done ? (
            <>
              <h2 className="text-2xl font-bold text-gray-900 mb-1 tracking-tight">Set a new password</h2>
              <p className="text-gray-500 text-sm mb-7">Choose a strong password for your account.</p>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">New password</label>
                  <div className="relative">
                    <input
                      type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••" className={inputClass + ' pr-12'} autoFocus
                    />
                    <button type="button" onClick={() => setShowPw(v => !v)} aria-label="Toggle password" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {password.length > 0 && (
                    <>
                      <div className="mt-2">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs text-gray-400">Password strength</span>
                          <span className="text-xs font-medium" style={{ color: strength.color }}>{strength.label}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                          <motion.div className="h-full rounded-full" style={{ backgroundColor: strength.color, width: `${strength.score}%` }} initial={{ width: 0 }} animate={{ width: `${strength.score}%` }} />
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-1.5">
                        {PASSWORD_RULES.map(rule => {
                          const met = rule.test(password);
                          return (
                            <div key={rule.label} className="flex items-center gap-1.5">
                              <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${met ? 'bg-green-600' : 'bg-gray-200'}`}>
                                {met && <Check className="w-2 h-2 text-white" strokeWidth={3} />}
                              </span>
                              <span className={`text-xs ${met ? 'text-gray-700' : 'text-gray-400'}`}>{rule.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">Confirm password</label>
                  <input
                    type={showPw ? 'text' : 'password'} value={confirm} onChange={e => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    className={inputClass + (confirm && confirm !== password ? ' border-red-400' : confirm && confirm === password ? ' border-green-400' : '')}
                  />
                  {confirm && confirm !== password && <p className="text-xs text-red-600 mt-1">Passwords don't match</p>}
                </div>

                <button
                  type="submit" disabled={isLoading}
                  className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors disabled:opacity-60"
                >
                  {isLoading ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : 'Reset password'}
                </button>
              </form>
            </>
          ) : (
            <div className="text-center py-4">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-green-50 mb-4">
                <CheckCircle2 className="w-7 h-7 text-green-600" strokeWidth={1.75} />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-1.5">Password reset</h2>
              <p className="text-gray-500 text-sm mb-6">Your password has been updated successfully.</p>
              <button onClick={() => navigate('/login')} className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
                Continue to sign in
              </button>
            </div>
          )}

          {!done && (
            <Link to="/login" className="flex items-center justify-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 mt-6 transition-colors">
              <ArrowLeft className="w-4 h-4" /> Back to sign in
            </Link>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ResetPassword;
