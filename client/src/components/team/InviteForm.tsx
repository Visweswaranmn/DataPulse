import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, X } from 'lucide-react';
import type { MemberRole } from '../../types/team.types';

interface Props {
  onSend:   (email: string, role: MemberRole) => Promise<void>;
  onCancel: () => void;
}

const InviteForm = ({ onSend, onCancel }: Props) => {
  const [email,   setEmail]   = useState('');
  const [role,    setRole]    = useState<MemberRole>('viewer');
  const [sending, setSending] = useState(false);
  const [err,     setErr]     = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim())                       { setErr('Email is required'); return; }
    if (!/^\S+@\S+\.\S+$/.test(email))      { setErr('Enter a valid email'); return; }
    setSending(true);
    setErr('');
    try {
      await onSend(email.trim().toLowerCase(), role);
      setEmail('');
    } catch (ex: unknown) {
      const e = ex as { response?: { data?: { message?: string } } };
      setErr(e.response?.data?.message ?? 'Failed to send invite');
    } finally {
      setSending(false);
    }
  };

  const inputCls = `w-full bg-white border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900
    placeholder-gray-400 focus:outline-none focus:border-indigo-500 focus:ring-2
    focus:ring-indigo-100 transition-all`;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="card shadow-soft p-5"
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-gray-900 font-semibold text-sm">Invite team member</h3>
        <button onClick={onCancel} aria-label="Cancel" className="text-gray-400 hover:text-gray-900 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col sm:flex-row gap-3">
        <input
          type="email"
          value={email}
          onChange={e => { setEmail(e.target.value); setErr(''); }}
          placeholder="colleague@company.com"
          className={inputCls + ' flex-1'}
          autoFocus
        />

        <select
          value={role}
          onChange={e => setRole(e.target.value as MemberRole)}
          className={inputCls + ' sm:w-36'}
        >
          <option value="viewer">Viewer</option>
          <option value="editor">Editor</option>
          <option value="admin">Admin</option>
        </select>

        <button
          type="submit"
          disabled={sending}
          className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600
            hover:bg-indigo-700 text-white text-sm font-semibold
            shadow-soft transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          {sending
            ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            : <Send className="w-4 h-4" />}
          {sending ? 'Sending…' : 'Send Invite'}
        </button>
      </form>

      <AnimatePresence>
        {err && (
          <motion.p
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="text-red-600 text-xs mt-2"
          >
            {err}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Role descriptions */}
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-400">
        <span><strong className="text-gray-600">Viewer</strong> — read-only access</span>
        <span><strong className="text-gray-600">Editor</strong> — can upload & analyze</span>
        <span><strong className="text-gray-600">Admin</strong> — full workspace control</span>
      </div>
    </motion.div>
  );
};

export default InviteForm;
