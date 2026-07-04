import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, FileSpreadsheet, AlertCircle } from 'lucide-react';

const ACCEPTED = {
  'text/csv':                                                              ['.csv'],
  'application/vnd.ms-excel':                                             ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':   ['.xlsx'],
  'text/plain':                                                            ['.txt'],
};

const MAX_MB   = 25;
const MAX_SIZE = MAX_MB * 1024 * 1024;

interface Props {
  onFile:      (file: File) => void;
  disabled?:   boolean;
  error?:      string | null;
}

const FileDropzone = ({ onFile, disabled, error }: Props) => {
  const onDrop = useCallback((accepted: File[]) => {
    if (accepted[0]) onFile(accepted[0]);
  }, [onFile]);

  const { getRootProps, getInputProps, isDragActive, isDragReject, fileRejections } = useDropzone({
    onDrop,
    accept:   ACCEPTED,
    maxSize:  MAX_SIZE,
    maxFiles: 1,
    disabled,
  });

  const rejection = fileRejections[0]?.errors[0];
  const displayError = error
    ?? (rejection?.code === 'file-too-large'   ? `File exceeds ${MAX_MB} MB limit`   : undefined)
    ?? (rejection?.code === 'file-invalid-type' ? 'Only CSV, XLS, XLSX files allowed' : undefined);

  const borderColor = isDragReject || displayError
    ? '#FCA5A5'
    : isDragActive
    ? '#6366F1'
    : '#D1D5DB';

  const glowColor = isDragActive ? '0 0 0 4px rgba(99,102,241,0.12)' : 'none';

  return (
    <div>
      <div
        {...getRootProps()}
        style={{ borderColor, boxShadow: glowColor }}
        className={`relative group rounded-2xl border-2 border-dashed p-10 sm:p-16 text-center cursor-pointer
          transition-all duration-200 outline-none
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-indigo-400 hover:bg-indigo-50/40'}
          ${isDragActive ? 'bg-indigo-50' : 'bg-gray-50/50'}`}
      >
        <input {...getInputProps()} />

        <motion.div
          animate={{ y: isDragActive ? -4 : 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 22 }}
          className="flex flex-col items-center gap-4 pointer-events-none"
        >
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-colors ${
            isDragActive ? 'bg-indigo-100' : 'bg-white border border-gray-200'
          }`}>
            {isDragActive
              ? <FileSpreadsheet className="w-8 h-8 text-indigo-600" strokeWidth={1.75} />
              : <Upload className="w-8 h-8 text-gray-400 group-hover:text-indigo-600 transition-colors" strokeWidth={1.75} />}
          </div>

          <div>
            <p className="text-gray-900 font-semibold text-base mb-1">
              {isDragActive ? 'Drop to upload' : 'Drag & drop your CSV here'}
            </p>
            <p className="text-gray-500 text-sm">
              or <span className="text-indigo-600 font-medium hover:text-indigo-700">browse files</span>
            </p>
          </div>

          <p className="text-gray-400 text-xs">CSV, XLS, XLSX · max {MAX_MB} MB</p>
        </motion.div>
      </div>

      {/* Error message */}
      <AnimatePresence>
        {displayError && (
          <motion.div
            key="err"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-center gap-2 mt-3 text-red-600 text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            {displayError}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default FileDropzone;
