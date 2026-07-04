import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, XCircle, Loader, CheckCheck } from 'lucide-react';
import type { Upload } from '../../types/upload.types';

interface Props {
  file:     File | null;
  progress: number;
  upload:   Upload | null;
  error:    string | null;
  onReset:  () => void;
}

const STEPS = [
  { label: 'Uploading file',        threshold: 10 },
  { label: 'Reading dataset',       threshold: 30 },
  { label: 'Cleaning data',         threshold: 50 },
  { label: 'Detecting columns',     threshold: 65 },
  { label: 'Running AI analysis',   threshold: 80 },
  { label: 'Generating KPIs',       threshold: 88 },
  { label: 'Creating charts',       threshold: 94 },
  { label: 'Finalizing report',     threshold: 100 },
];

const UploadProgress = ({ file, progress, upload, error, onReset }: Props) => {
  if (!file) return null;

  const isDone   = !!upload;
  const isFail   = !!error;
  const isActive = !isDone && !isFail;

  const effectiveProgress = isDone ? 100 : progress;

  // Which step is active?
  const currentStep = isDone
    ? STEPS.length
    : STEPS.findIndex(s => effectiveProgress < s.threshold);
  const activeStep = currentStep === -1 ? STEPS.length : currentStep;

  const statusColor = isDone ? '#059669' : isFail ? '#DC2626' : '#6366F1';

  return (
    <AnimatePresence>
      <motion.div
        key="progress"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        className="mt-4"
      >
        {/* File card */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0">
              {isDone  && <CheckCircle className="w-5 h-5 text-green-600" />}
              {isFail  && <XCircle    className="w-5 h-5 text-red-600" />}
              {isActive && <Loader   className="w-5 h-5 text-indigo-600 animate-spin" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-gray-900 text-sm font-semibold truncate">{file.name}</p>
              <p className="text-gray-400 text-xs">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
            <span className="text-sm font-bold tabular-nums" style={{ color: statusColor }}>
              {isDone ? '100%' : isFail ? 'Failed' : `${effectiveProgress}%`}
            </span>
          </div>

          {/* Main progress bar */}
          <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden mb-5">
            <motion.div
              className="h-full rounded-full"
              style={{ background: `linear-gradient(90deg, ${statusColor}, ${isDone ? '#34d399' : statusColor})` }}
              initial={{ width: 0 }}
              animate={{ width: `${effectiveProgress}%` }}
              transition={{ ease: 'easeOut', duration: 0.4 }}
            />
          </div>

          {/* Step list */}
          {(isActive || isDone) && (
            <div className="space-y-2.5">
              {STEPS.map((step, i) => {
                const done    = i < activeStep;
                const active  = i === activeStep && isActive;
                const pending = !done && !active;

                return (
                  <motion.div
                    key={step.label}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: pending ? 0.4 : 1, x: 0 }}
                    transition={{ delay: i * 0.04, duration: 0.25 }}
                    className="flex items-center gap-3"
                  >
                    <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                      {done && (
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
                          <CheckCheck className="w-4 h-4 text-green-500" />
                        </motion.div>
                      )}
                      {active && (
                        <span className="w-3 h-3 rounded-full border-2 border-indigo-400 border-t-indigo-700 animate-spin block" />
                      )}
                      {pending && (
                        <span className="w-2.5 h-2.5 rounded-full bg-gray-200 block" />
                      )}
                    </div>
                    <span
                      className="text-[12px] font-medium transition-colors"
                      style={{ color: done ? '#059669' : active ? '#4F46E5' : '#9CA3AF' }}
                    >
                      {step.label}
                      {active && '…'}
                    </span>
                    {done && (
                      <span className="text-[10px] text-green-400 font-semibold ml-auto">Done</span>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Done summary */}
          {isDone && upload && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-5 pt-4 border-t border-gray-100"
            >
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
                <span className="flex items-center gap-1 text-green-600 font-semibold">
                  <CheckCircle className="w-3.5 h-3.5" /> Upload complete
                </span>
                {upload.rowCount    !== undefined && <span className="text-gray-500">{upload.rowCount.toLocaleString()} rows</span>}
                {upload.columnCount !== undefined && <span className="text-gray-500">{upload.columnCount} columns</span>}
                {upload.columns && (
                  <span className="text-gray-400 truncate max-w-xs">
                    {upload.columns.map(c => c.name).join(', ')}
                  </span>
                )}
              </div>
            </motion.div>
          )}

          {/* Error */}
          {isFail && (
            <div className="mt-4 rounded-xl bg-red-50 border border-red-100 p-3">
              <p className="text-red-600 text-xs font-medium">{error}</p>
            </div>
          )}

          {/* Reset link */}
          {(isDone || isFail) && (
            <button
              onClick={onReset}
              className="mt-4 text-xs text-indigo-600 hover:text-indigo-700 transition-colors font-semibold underline underline-offset-2"
            >
              Upload another file
            </button>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

export default UploadProgress;
