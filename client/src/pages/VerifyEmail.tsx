import { useEffect, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { authApi } from '../api/auth.api';

type Status = 'verifying' | 'success' | 'error';

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const token    = searchParams.get('token');
  const navigate = useNavigate();
  const [status, setStatus]   = useState<Status>('verifying');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) { setStatus('error'); setMessage('Missing verification token'); return; }

    authApi.verifyEmail(token)
      .then(() => setStatus('success'))
      .catch((err: unknown) => {
        const e = err as { response?: { data?: { message?: string } } };
        setStatus('error');
        setMessage(e.response?.data?.message ?? 'This verification link is invalid or has expired.');
      });
  }, [token]);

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

        <div className="card shadow-card p-8 text-center">
          {status === 'verifying' && (
            <>
              <Loader2 className="w-10 h-10 text-indigo-600 mx-auto mb-4 animate-spin" />
              <h2 className="text-xl font-bold text-gray-900 mb-1.5">Verifying your email…</h2>
              <p className="text-gray-500 text-sm">This will only take a moment.</p>
            </>
          )}

          {status === 'success' && (
            <>
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-green-50 mb-4">
                <CheckCircle2 className="w-7 h-7 text-green-600" strokeWidth={1.75} />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-1.5">Email verified</h2>
              <p className="text-gray-500 text-sm mb-6">Your email address has been confirmed.</p>
              <button onClick={() => navigate('/dashboard')} className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
                Continue to dashboard
              </button>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-red-50 mb-4">
                <XCircle className="w-7 h-7 text-red-600" strokeWidth={1.75} />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-1.5">Verification failed</h2>
              <p className="text-gray-500 text-sm mb-6">{message}</p>
              <Link to="/login" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">Back to sign in</Link>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default VerifyEmail;
