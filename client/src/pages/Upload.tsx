import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Sparkles, FileText, Clock, CheckCircle, XCircle,
  Trash2, ExternalLink, Database, RefreshCw,
} from 'lucide-react';
import { useUpload }    from '../hooks/useUpload';
import { analyticsApi } from '../api/analytics.api';
import DashboardLayout  from '../components/common/DashboardLayout';
import FileDropzone     from '../components/upload/FileDropzone';
import UploadProgress   from '../components/upload/UploadProgress';
import { RowsSkeleton } from '../components/common/Skeletons';
import type { Upload }  from '../types/upload.types';

const STATUS_ICON = {
  completed:  <CheckCircle className="w-4 h-4 text-green-600" />,
  processing: <Clock       className="w-4 h-4 text-amber-500 animate-pulse" />,
  pending:    <Clock       className="w-4 h-4 text-gray-400" />,
  failed:     <XCircle     className="w-4 h-4 text-red-600" />,
};

const fmt = (bytes: number) =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;

const Upload_ = () => {
  const navigate  = useNavigate();
  const { uploads, isUploading, uploadProgress, currentUpload, isLoading, error,
          uploadFile, fetchUploads, deleteUpload, clearCurrent, clearError } = useUpload();
  const [selectedFile, setSelectedFile]       = useState<File | null>(null);
  const [generatingId, setGeneratingId]       = useState<string | null>(null);

  useEffect(() => { fetchUploads({ limit: 20 }); }, []);

  const handleFile = async (file: File) => {
    setSelectedFile(file);
    clearError();
    const result = await uploadFile(file);
    if (result.meta.requestStatus === 'fulfilled') {
      toast.success('File uploaded and parsed successfully');
    } else {
      toast.error((result as { error?: { message?: string } }).error?.message ?? 'Upload failed');
    }
  };

  const handleAnalyze = async (upload: Upload, force = false) => {
    if (!upload._id) return;
    setGeneratingId(upload._id);
    try {
      const res = await analyticsApi.generateReport(upload._id, force);
      const { report, reused } = res.data.data;
      toast.success(reused ? 'Report already exists — opening…' : 'AI analysis complete');
      navigate(`/analytics/reports/${report._id}`);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Analysis failed');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteUpload(id);
    toast.success('Upload deleted');
    if (currentUpload?._id === id) clearCurrent();
  };

  const resetDropzone = () => {
    setSelectedFile(null);
    clearCurrent();
    clearError();
  };

  return (
    <DashboardLayout
      title="Upload Data"
      subtitle="Drag & drop a CSV or Excel (.xlsx) file to generate AI-powered insights"
    >
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Drop zone section */}
        <section className="card shadow-soft p-6">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-[0.06em] mb-5 flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center">
              <Database className="w-3.5 h-3.5 text-indigo-600" />
            </span>
            Upload Dataset
          </h2>

          {!selectedFile ? (
            <FileDropzone onFile={handleFile} disabled={isUploading} error={error} />
          ) : (
            <UploadProgress
              file={selectedFile}
              progress={uploadProgress}
              upload={currentUpload}
              error={error}
              onReset={resetDropzone}
            />
          )}

          {/* Analyze button after successful upload */}
          <AnimatePresence>
            {currentUpload?.status === 'completed' && (
              <motion.div
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="mt-4 flex flex-wrap gap-3 items-center"
              >
                <button
                  onClick={() => handleAnalyze(currentUpload)}
                  disabled={!!generatingId}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors disabled:opacity-50"
                >
                  {generatingId === currentUpload._id
                    ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    : <Sparkles className="w-4 h-4" />}
                  {generatingId === currentUpload._id ? 'Analyzing…' : 'Generate AI Analysis'}
                </button>
                <span className="text-gray-500 text-xs">
                  Gemini will analyze {currentUpload.rowCount} rows across {currentUpload.columnCount} columns
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Previous uploads list */}
        <section>
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-[0.06em] mb-4">
            Previous Uploads <span className="text-gray-400">({uploads.length})</span>
          </h2>

          {isLoading && !uploads.length && <RowsSkeleton rows={4} />}

          {!isLoading && !uploads.length && (
            <div className="card shadow-soft p-8 text-center">
              <p className="text-gray-500 text-sm">No uploads yet — drop a CSV above to get started.</p>
            </div>
          )}

          {uploads.length > 0 && (
            <div className="card shadow-soft divide-y divide-gray-100 overflow-hidden">
              {uploads.map((u, i) => (
                <motion.div
                  key={u._id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="hover:bg-gray-50 px-4 py-3 flex items-center gap-4 transition-colors"
                >
                  {/* Status icon */}
                  <div className="shrink-0">{STATUS_ICON[u.status]}</div>

                  {/* File info */}
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-900 text-sm font-medium truncate">{u.originalName}</p>
                    <p className="text-gray-400 text-xs mt-0.5">
                      {fmt(u.fileSizeBytes)}
                      {u.rowCount    !== undefined && ` · ${u.rowCount} rows`}
                      {u.columnCount !== undefined && ` · ${u.columnCount} cols`}
                      {' · '}{new Date(u.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {u.status === 'completed' && (
                      u.reportId ? (
                        <>
                          <button
                            onClick={() => navigate(`/analytics/reports/${u.reportId}`)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" /> View Report
                          </button>
                          <button
                            onClick={() => handleAnalyze(u, true)}
                            disabled={!!generatingId}
                            title="Re-run analysis (discards existing report)"
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-50 hover:bg-amber-50 text-gray-500 hover:text-amber-700 text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            {generatingId === u._id
                              ? <span className="w-3.5 h-3.5 border border-amber-300 border-t-amber-600 rounded-full animate-spin" />
                              : <RefreshCw className="w-3.5 h-3.5" />}
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => handleAnalyze(u)}
                          disabled={!!generatingId}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium transition-colors disabled:opacity-50"
                        >
                          {generatingId === u._id
                            ? <span className="w-3.5 h-3.5 border border-indigo-300 border-t-indigo-600 rounded-full animate-spin" />
                            : <Sparkles className="w-3.5 h-3.5" />}
                          Analyze
                        </button>
                      )
                    )}
                    {u.s3Url && (
                      <a href={u.s3Url} target="_blank" rel="noreferrer" aria-label="Open file"
                         className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      onClick={() => handleDelete(u._id)}
                      aria-label="Delete upload"
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
};

export default Upload_;
