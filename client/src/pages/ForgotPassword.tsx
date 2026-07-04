import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, ArrowLeft, MailCheck, ArrowRight, Info } from 'lucide-react';
import { authApi } from '../api/auth.api';

const ForgotPassword = () => {
  const [email, setEmail]       = useState('');
  const [sent, setSent]         = useState(false);
  const [isLoading, setLoading] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState(true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return;

    setLoading(true);
    try {
      const res = await authApi.forgotPassword(email);
      setEmailConfigured(res.data.data.emailConfigured);
    } finally {
      // Always show the confirmation screen — the backend intentionally
      // responds the same way whether or not the email is registered, so
      // the UI must not reveal which branch happened either.
      setLoading(false);
      setSent(true);
    }
  };

  const inputClass = `w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 text-sm
     focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all`;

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
          {!sent ? (
            <>
              <h2 className="text-2xl font-bold text-gray-900 mb-1 tracking-tight">Reset your password</h2>
              <p className="text-gray-500 text-sm mb-7">Enter your email and we'll send you a reset link.</p>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">Email</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" className={inputClass} autoFocus />
                </div>
                <button
                  type="submit" disabled={isLoading}
                  className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-soft transition-colors disabled:opacity-60"
                >
                  {isLoading ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <>Send reset link <ArrowRight className="w-4 h-4" /></>}
                </button>
              </form>
            </>
          ) : (
            <div className="text-center py-4">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-green-50 mb-4">
                <MailCheck className="w-7 h-7 text-green-600" strokeWidth={1.75} />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-1.5">Check your inbox</h2>
              <p className="text-gray-500 text-sm">
                If an account exists for <span className="font-medium text-gray-700">{email}</span>, you'll receive a password reset link shortly.
              </p>

              {!emailConfigured && (
                <div className="flex items-start gap-2.5 text-left mt-5 p-3.5 bg-cyan-50 border border-cyan-200 rounded-xl">
                  <Info className="w-4 h-4 text-cyan-600 shrink-0 mt-0.5" />
                  <p className="text-cyan-800 text-xs leading-relaxed">
                    <strong>Demo mode:</strong> this deployment has no live email provider configured,
                    so the reset link won't actually arrive by email. Ask the site admin to check the
                    server logs for the link, or set up a real email provider to enable delivery.
                  </p>
                </div>
              )}
            </div>
          )}

          <Link to="/login" className="flex items-center justify-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 mt-6 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to sign in
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

export default ForgotPassword;
