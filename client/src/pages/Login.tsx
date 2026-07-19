import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, ArrowRight, BarChart3, Check, ShieldCheck, ArrowLeft, Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import OAuthButtons from '../components/auth/OAuthButtons';
import { DEMO_CREDENTIALS } from '../utils/constants';
import toast from 'react-hot-toast';

const FEATURES = [
  'AI-powered insights from any CSV',
  'Real-time anomaly detection',
  'Multi-team collaboration with RBAC',
];

const Login = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { login, verifyMfaLogin, isLoading, error, clearError, isAuthenticated, user } = useAuth();

  const [form, setForm] = useState({ email: '', password: '', rememberMe: false });
  const [showPassword, setShowPassword] = useState(false);
  const [shake, setShake] = useState(false);
  const shakeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 2FA challenge step
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode]   = useState('');

  useEffect(() => {
    if (isAuthenticated) navigate(user?.isSuperAdmin ? '/admin/dashboard' : '/dashboard', { replace: true });
  }, [isAuthenticated, user, navigate]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      setShake(true);
      shakeTimeout.current = setTimeout(() => { setShake(false); clearError(); }, 600);
    }
    return () => { if (shakeTimeout.current) clearTimeout(shakeTimeout.current); };
  }, [error, clearError]);

  useEffect(() => {
    if (searchParams.get('error') === 'oauth_failed') {
      const provider = searchParams.get('provider');
      const message  = searchParams.get('message');
      toast.error(message || `${provider ? provider.charAt(0).toUpperCase() + provider.slice(1) + ' ' : ''}sign-in failed`);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, checked, type } = e.target;
    setForm(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.password) {
      toast.error('Please fill in all fields');
      setShake(true); setTimeout(() => setShake(false), 600);
      return;
    }
    const result = await login({ email: form.email, password: form.password, rememberMe: form.rememberMe });
    if (result.meta.requestStatus === 'fulfilled') {
      const payload = result.payload as
        | { mfaRequired: true; mfaToken: string }
        | { mfaRequired: false; user?: { isSuperAdmin?: boolean } };
      if (payload.mfaRequired) {
        setMfaToken(payload.mfaToken);   // switch to the 2FA challenge step
        return;
      }
      navigate(payload.user?.isSuperAdmin ? '/admin/dashboard' : '/dashboard');
    }
  };

  const handleDemoLogin = async () => {
    const result = await login({ email: DEMO_CREDENTIALS.email, password: DEMO_CREDENTIALS.password, rememberMe: false });
    if (result.meta.requestStatus === 'fulfilled') {
      const payload = result.payload as
        | { mfaRequired: true; mfaToken: string }
        | { mfaRequired: false; user?: { isSuperAdmin?: boolean } };
      if (payload.mfaRequired) { setMfaToken(payload.mfaToken); return; }
      navigate(payload.user?.isSuperAdmin ? '/admin/dashboard' : '/dashboard');
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken || mfaCode.trim().length < 6) {
      toast.error('Enter the 6-digit code from your authenticator app');
      setShake(true); setTimeout(() => setShake(false), 600);
      return;
    }
    const result = await verifyMfaLogin({ mfaToken, code: mfaCode.trim(), rememberMe: form.rememberMe });
    if (result.meta.requestStatus === 'fulfilled') {
      const loggedInUser = (result.payload as { user?: { isSuperAdmin?: boolean } } | undefined)?.user;
      navigate(loggedInUser?.isSuperAdmin ? '/admin/dashboard' : '/dashboard');
    }
  };

  const cancelMfa = () => { setMfaToken(null); setMfaCode(''); clearError(); };

  const inputClass = `w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 text-sm
     focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

  return (
    <div className="min-h-screen w-full flex bg-white">
      {/* ── Left brand panel ── */}
      <div className="relative hidden lg:flex lg:w-[44%] flex-col justify-between brand-gradient overflow-hidden p-12">
        <div className="absolute inset-0 dot-grid opacity-40" />
        {/* Brand */}
        <div className="relative flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold text-white tracking-tight">DataPulse</span>
        </div>

        {/* Headline + features */}
        <div className="relative">
          <h1 className="text-4xl font-bold text-white leading-tight mb-4 tracking-tight">
            Turn your data into intelligence.
          </h1>
          <p className="text-indigo-100 text-base mb-10 leading-relaxed max-w-md">
            The AI analytics platform for modern teams. Upload, analyze, and act on insights in seconds.
          </p>
          <ul className="space-y-3.5">
            {FEATURES.map(f => (
              <li key={f} className="flex items-center gap-3 text-indigo-50">
                <span className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 text-white" strokeWidth={3} />
                </span>
                <span className="text-sm">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex gap-8 text-white">
          {[['2,400+', 'Companies'], ['99.9%', 'Uptime'], ['10x', 'Faster']].map(([s, l]) => (
            <div key={l}>
              <p className="text-2xl font-bold tracking-tight">{s}</p>
              <p className="text-indigo-200 text-xs">{l}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div className="w-full lg:w-[56%] flex items-center justify-center bg-[#F8FAFC] p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className={`w-full max-w-md ${shake ? 'shake' : ''}`}
        >
          {/* Mobile brand */}
          <div className="lg:hidden flex items-center gap-2.5 mb-8 justify-center">
            <div className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gray-900 tracking-tight">DataPulse</span>
          </div>

          <div className="card shadow-card p-8">
            <AnimatePresence mode="wait">
            {!mfaToken ? (
            <motion.div key="password" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mb-7">
              <h2 className="text-2xl font-bold text-gray-900 mb-1 tracking-tight">Welcome back</h2>
              <p className="text-gray-500 text-sm">Sign in to your workspace</p>
            </div>

            {/* Demo login — skip signup entirely, for recruiters/reviewers */}
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 h-11 rounded-xl mb-6
                bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700
                text-white font-semibold text-sm shadow-soft transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <><Sparkles className="w-4 h-4" /> Demo Login — Explore Instantly</>}
            </button>
            <p className="text-center text-xs text-gray-400 -mt-4 mb-6">No signup required — great for a quick look</p>

            {/* OAuth */}
            <div className="mb-6">
              <OAuthButtons label="Continue with" />
            </div>

            <div className="flex items-center gap-4 mb-6">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-gray-400 text-xs whitespace-nowrap">or continue with email</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Email</label>
                <input type="email" name="email" value={form.email} onChange={handleChange} placeholder="you@company.com" className={inputClass} autoComplete="email" />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-gray-700">Password</label>
                  <Link to="/forgot-password" className="text-xs text-indigo-600 hover:text-indigo-700 font-medium">Forgot password?</Link>
                </div>
                <div className="relative">
                  <input type={showPassword ? 'text' : 'password'} name="password" value={form.password} onChange={handleChange} placeholder="••••••••" className={inputClass + ' pr-12'} autoComplete="current-password" />
                  <button type="button" onClick={() => setShowPassword(v => !v)} aria-label="Toggle password" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" name="rememberMe" checked={form.rememberMe} onChange={handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500" />
                <span className="text-sm text-gray-600">Remember me for 30 days</span>
              </label>

              <button
                type="submit" disabled={isLoading}
                className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors disabled:opacity-60 disabled:cursor-not-allowed mt-2"
              >
                {isLoading ? <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <>Sign in <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>

            <p className="text-center text-sm text-gray-500 mt-6">
              Don't have an account? <Link to="/register" className="text-indigo-600 hover:text-indigo-700 font-semibold">Create one free</Link>
            </p>
            </motion.div>
            ) : (
            <motion.div key="mfa" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
              <div className="mb-6 text-center">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center mx-auto mb-4">
                  <ShieldCheck className="w-6 h-6 text-indigo-600" />
                </div>
                <h2 className="text-2xl font-bold text-gray-900 mb-1 tracking-tight">Two-factor verification</h2>
                <p className="text-gray-500 text-sm">Enter the 6-digit code from your authenticator app, or a recovery code.</p>
              </div>

              <form onSubmit={handleVerifyMfa} noValidate className="space-y-4">
                <input
                  type="text"
                  inputMode="text"
                  autoFocus
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/[^0-9a-zA-Z-]/g, '').slice(0, 14))}
                  placeholder="123456"
                  aria-label="Authentication code"
                  className={inputClass + ' text-center text-lg tracking-[0.3em] font-semibold'}
                  autoComplete="one-time-code"
                />
                <button
                  type="submit" disabled={isLoading}
                  className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isLoading ? <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <>Verify &amp; sign in <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>

              <button
                onClick={cancelMfa}
                className="w-full flex items-center justify-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 mt-5 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> Back to sign in
              </button>
            </motion.div>
            )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Login;
