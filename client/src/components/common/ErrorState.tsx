import { motion } from 'framer-motion';
import { AlertTriangle, RefreshCw, WifiOff, ServerCrash, Lock } from 'lucide-react';

type ErrorKind = 'generic' | 'network' | 'server' | 'forbidden';

interface Props {
  kind?:      ErrorKind;
  title?:     string;
  message?:   string;
  onRetry?:   () => void;
  retrying?:  boolean;
  compact?:   boolean;
}

const KIND_META: Record<ErrorKind, { Icon: typeof AlertTriangle; title: string; message: string; color: string; bg: string }> = {
  generic: {
    Icon: AlertTriangle, color: '#DC2626', bg: '#FEF2F2',
    title: 'Something went wrong',
    message: 'We hit an unexpected error while loading this content. Please try again.',
  },
  network: {
    Icon: WifiOff, color: '#D97706', bg: '#FFFBEB',
    title: "You're offline",
    message: 'Check your internet connection and try again.',
  },
  server: {
    Icon: ServerCrash, color: '#DC2626', bg: '#FEF2F2',
    title: 'Server unavailable',
    message: 'Our servers are taking longer than usual to respond. Please retry in a moment.',
  },
  forbidden: {
    Icon: Lock, color: '#7C3AED', bg: '#F5F3FF',
    title: 'Access denied',
    message: "You don't have permission to view this. Contact your workspace admin if you think this is a mistake.",
  },
};

/** Reusable inline error state with a retry action — for failed API calls / data loads. */
const ErrorState = ({ kind = 'generic', title, message, onRetry, retrying = false, compact = false }: Props) => {
  const meta = KIND_META[kind];
  const { Icon } = meta;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      role="alert"
      className={`card shadow-soft text-center ${compact ? 'px-6 py-8' : 'px-8 py-14'}`}
    >
      <div
        className={`inline-flex items-center justify-center rounded-2xl mb-5 ${compact ? 'w-11 h-11' : 'w-14 h-14'}`}
        style={{ backgroundColor: meta.bg }}
      >
        <Icon className={compact ? 'w-5 h-5' : 'w-7 h-7'} style={{ color: meta.color }} strokeWidth={1.75} />
      </div>
      <h3 className="text-gray-900 font-semibold text-lg mb-1.5">{title ?? meta.title}</h3>
      <p className="text-gray-500 text-sm max-w-md mx-auto leading-relaxed">{message ?? meta.message}</p>
      {onRetry && (
        <div className="mt-6 flex justify-center">
          <button
            onClick={onRetry}
            disabled={retrying}
            className="btn btn-sm btn-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Retrying…' : 'Try again'}
          </button>
        </div>
      )}
    </motion.div>
  );
};

export default ErrorState;
