import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, Eye, EyeOff, Check, ShieldAlert, Building2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { teamApi, type InvitePreview } from '../api/team.api';
import { PASSWORD_RULES, getPasswordStrength } from '../utils/constants';
import RoleBadge from '../components/team/RoleBadge';
import Loader from '../components/common/Loader';

type VerifyState = 'loading' | 'valid' | 'invalid';

const AcceptInvite = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { acceptInvite, isLoading, isAuthenticated } = useAuth();
  const token = searchParams.get('token') ?? '';

  const [verifyState, setVerifyState] = useState<VerifyState>('loading');
  const [invite, setInvite]           = useState<InvitePreview | null>(null);
  const [invalidMessage, setInvalidMessage] = useState('This invitation link is invalid.');

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [showPw,   setShowPw]   = useState(false);

  const strength = getPasswordStrength(password);

  useEffect(() => { if (isAuthenticated) navigate('/dashboard', { replace: true }); }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (!token) { setVerifyState('invalid'); setInvalidMessage('This invitation link is missing its token.'); return; }
    teamApi.verifyInvite(token)
      .then(res => { setInvite(res.data.data.invite); setVerifyState('valid'); })
      .catch((err: unknown) => {
        const e = err as { response?: { data?: { message?: string } } };
        setInvalidMessage(e.response?.data?.message ?? 'This invitation link has expired or already been used.');
        setVerifyState('invalid');
      });
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) { toast.error('Please enter your name'); return; }
    if (password !== confirm) { toast.error('Passwords do not match'); return; }
    if (strength.score < 75) { toast.error('Please use a stronger password'); return; }

    const result = await acceptInvite({ token, fullName: fullName.trim(), password });
    if (result.meta.requestStatus === 'fulfilled') {
      toast.success(`Welcome to ${invite?.tenant?.name ?? 'the workspace'}!`);
      navigate('/dashboard');
    } else {
      toast.error((result as { payload?: string }).payload ?? 'Failed to accept invite');
    }
  };

  const inputClass = `w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 text-sm
     focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

  if (verifyState === 'loading') {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#F8FAFC]">
        <Loader fullPage label="Checking your invitation…" />
      </div>
    );
  }

  if (verifyState === 'invalid') {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#F8FAFC] p-6">
        <div className="w-full max-w-md card shadow-card p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-gray-900 mb-1.5">Invalid invitation</h2>
          <p className="text-gray-500 text-sm mb-6">{invalidMessage}</p>
          <Link to="/login" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">Back to sign in</Link>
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
          <div className="mb-6">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
              <Building2 className="w-6 h-6 text-indigo-600" strokeWidth={1.75} />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-1 tracking-tight">
              Join {invite?.tenant?.name ?? 'the workspace'}
            </h2>
            <p className="text-gray-500 text-sm">
              {invite?.invitedBy} invited <span className="font-medium text-gray-700">{invite?.email}</span> to join as
            </p>
            {invite && <div className="mt-2"><RoleBadge role={invite.role} /></div>}
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Full name</label>
              <input
                type="text" value={fullName} onChange={e => setFullName(e.target.value)}
                placeholder="Jane Smith" className={inputClass} autoComplete="name" autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Set a password</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="Create a strong password" className={inputClass + ' pr-12'} autoComplete="new-password"
                />
                <button type="button" onClick={() => setShowPw(v => !v)} aria-label="Toggle password visibility" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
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
                          <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${met ? 'bg-green-600' : 'bg-gray-200'}`}>
                            {met && <Check className="w-2 h-2 text-white" strokeWidth={3} />}
                          </span>
                          <span className={`text-xs transition-colors ${met ? 'text-gray-700' : 'text-gray-400'}`}>{rule.label}</span>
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
                placeholder="Repeat your password"
                className={inputClass + (confirm && confirm !== password ? ' border-red-400' : confirm && confirm === password ? ' border-green-400' : '')}
                autoComplete="new-password"
              />
              {confirm && confirm !== password && <p className="text-xs text-red-600 mt-1">Passwords don't match</p>}
            </div>

            <button
              type="submit" disabled={isLoading}
              className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : 'Accept invitation & join'}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            Already have an account? <Link to="/login" className="text-indigo-600 hover:text-indigo-700 font-semibold">Sign in</Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default AcceptInvite;
