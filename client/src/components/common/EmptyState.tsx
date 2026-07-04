import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  icon:     LucideIcon;
  title:    string;
  message:  string;
  action?:  ReactNode;
}

/** Minimal, reusable empty state. */
const EmptyState = ({ icon: Icon, title, message, action }: Props) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
    className="card shadow-soft px-8 py-14 text-center"
  >
    <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-50 mb-5">
      <Icon className="w-7 h-7 text-indigo-600" strokeWidth={1.75} />
    </div>
    <h3 className="text-gray-900 font-semibold text-lg mb-1.5">{title}</h3>
    <p className="text-gray-500 text-sm max-w-md mx-auto leading-relaxed">{message}</p>
    {action && <div className="mt-6 flex justify-center">{action}</div>}
  </motion.div>
);

export default EmptyState;
