import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Check, BarChart3, ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { PASSWORD_RULES, getPasswordStrength, DEMO_CREDENTIALS } from '../utils/constants';
import OAuthButtons from '../components/auth/OAuthButtons';
import toast from 'react-hot-toast';

const Register = () => {
  const navigate = useNavigate();
  const { register, login, isLoading, error, clearError, isAuthenticated } = useAuth();

  const [form, setForm] = useState({ fullName: '', email: '', companyName: '', password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [shake, setShake] = useState(false);
  const shakeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const strength = getPasswordStrength(form.password);

  useEffect(() => { if (isAuthenticated) navigate('/dashboard', { replace: true }); }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      setShake(true);
      shakeTimeout.current = setTimeout(() => { setShake(false); clearError(); }, 600);
    }
    return () => { if (shakeTimeout.current) clearTimeout(shakeTimeout.current); };
  }, [error, clearError]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const validate = () => {
    if (!form.fullName || !form.email || !form.companyName || !form.password || !form.confirmPassword) { toast.error('Please fill in all fields'); return false; }
    if (form.password !== form.confirmPassword) { toast.error('Passwords do not match'); return false; }
    if (strength.score < 75) { toast.error('Please use a stronger password'); return false; }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) { setShake(true); setTimeout(() => setShake(false), 600); return; }
    const result = await register(form);
    if (result.meta.requestStatus === 'fulfilled') { toast.success('Account created! Welcome aboard.'); navigate('/dashboard'); }
  };

  const handleDemoLogin = async () => {
    const result = await login({ email: DEMO_CREDENTIALS.email, password: DEMO_CREDENTIALS.password, rememberMe: false });
    if (result.meta.requestStatus === 'fulfilled') navigate('/dashboard');
  };

  const inputClass = `w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 text-sm
     focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

  return (
    <div className="min-h-screen w-full flex bg-white">
      {/* ── Left brand panel ── */}
      <div className="relative hidden lg:flex lg:w-[44%] flex-col justify-between brand-gradient overflow-hidden p-12">
        <div className="absolute inset-0 dot-grid opacity-40" />
        <div className="relative flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold text-white tracking-tight">DataPulse</span>
        </div>

        <div className="relative">
          <h1 className="text-4xl font-bold text-white leading-tight mb-4 tracking-tight">
            Start turning data into revenue.
          </h1>
          <p className="text-indigo-100 text-base mb-10 leading-relaxed max-w-md">
            Join 2,400+ companies using DataPulse to unlock AI-powered insights from their business data.
          </p>
          <ul className="space-y-3.5">
            {['Free 14-day trial — no card required', 'Upload any CSV: sales, inventory, users', 'Gemini insights in under 30 seconds'].map(f => (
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
            <div key={l}><p className="text-2xl font-bold tracking-tight">{s}</p><p className="text-indigo-200 text-xs">{l}</p></div>
          ))}
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div className="w-full lg:w-[56%] flex items-center justify-center bg-[#F8FAFC] p-6 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className={`w-full max-w-md py-6 ${shake ? 'shake' : ''}`}
        >
          <div className="lg:hidden flex items-center gap-2.5 mb-8 justify-center">
            <div className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gray-900 tracking-tight">DataPulse</span>
          </div>

          <div className="card shadow-card p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-1 tracking-tight">Create your account</h2>
              <p className="text-gray-500 text-sm">Start your free 14-day trial</p>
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

            <div className="mb-6">
              <OAuthButtons label="Sign up with" />
            </div>

            <div className="flex items-center gap-4 mb-6">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-gray-400 text-xs whitespace-nowrap">or sign up with email</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Full name</label>
                <input type="text" name="fullName" value={form.fullName} onChange={handleChange} placeholder="Jane Smith" className={inputClass} autoComplete="name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Work email</label>
                <input type="email" name="email" value={form.email} onChange={handleChange} placeholder="jane@company.com" className={inputClass} autoComplete="email" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Company name</label>
                <input type="text" name="companyName" value={form.companyName} onChange={handleChange} placeholder="Acme Corp" className={inputClass} autoComplete="organization" />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Password</label>
                <div className="relative">
                  <input type={showPassword ? 'text' : 'password'} name="password" value={form.password} onChange={handleChange} placeholder="Create a strong password" className={inputClass + ' pr-12'} autoComplete="new-password" />
                  <button type="button" onClick={() => setShowPassword(v => !v)} aria-label="Toggle password" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {form.password.length > 0 && (
                  <div className="mt-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-gray-400">Password strength</span>
                      <span className="text-xs font-medium" style={{ color: strength.color }}>{strength.label}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                      <motion.div className="h-full rounded-full" style={{ backgroundColor: strength.color, width: `${strength.score}%` }} initial={{ width: 0 }} animate={{ width: `${strength.score}%` }} />
                    </div>
                  </div>
                )}

                {form.password.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    {PASSWORD_RULES.map(rule => {
                      const met = rule.test(form.password);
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
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Confirm password</label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'} name="confirmPassword" value={form.confirmPassword} onChange={handleChange} placeholder="Repeat your password"
                    className={inputClass + ' pr-12' + (form.confirmPassword && form.confirmPassword !== form.password ? ' border-red-400' : form.confirmPassword && form.confirmPassword === form.password ? ' border-green-400' : '')}
                    autoComplete="new-password"
                  />
                  <button type="button" onClick={() => setShowConfirm(v => !v)} aria-label="Toggle password" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors">
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {form.confirmPassword && form.confirmPassword !== form.password && (
                  <p className="text-xs text-red-600 mt-1">Passwords don't match</p>
                )}
              </div>

              <p className="text-xs text-gray-400 text-center">
                By creating an account you agree to our <span className="text-indigo-600 cursor-pointer hover:text-indigo-700">Terms</span> and <span className="text-indigo-600 cursor-pointer hover:text-indigo-700">Privacy Policy</span>.
              </p>

              <button
                type="submit" disabled={isLoading}
                className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoading ? <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <>Create free account <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>

            <p className="text-center text-sm text-gray-500 mt-6">
              Already have an account? <Link to="/login" className="text-indigo-600 hover:text-indigo-700 font-semibold">Sign in</Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Register;
