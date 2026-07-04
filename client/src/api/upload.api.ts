import apiClient from './client';
import type { Upload, UploadPagination } from '../types/upload.types';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data:    T;
}

export interface ListUploadsParams {
  page?:   number;
  limit?:  number;
  status?: string;
}

export const uploadApi = {
  /** Upload a CSV file. onProgress receives 0-95 during axios upload (100 set after parsing). */
  uploadFile: (file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post<ApiEnvelope<{ upload: Upload; preview: Record<string, string>[] }>>(
      '/uploads',
      form,
      {
        // Do NOT set Content-Type manually — axios/the browser must generate
        // it themselves so the multipart boundary is included. A hardcoded
        // 'multipart/form-data' header with no boundary makes every upload
        // fail server-side with "Multipart: Boundary not found".
        onUploadProgress: (event) => {
          if (event.total && onProgress) {
            // Cap at 95 — last 5% is server-side CSV parsing
            const pct = Math.round((event.loaded / event.total) * 95);
            onProgress(pct);
          }
        },
      }
    );
  },

  listUploads: (params: ListUploadsParams = {}) =>
    apiClient.get<ApiEnvelope<{ uploads: Upload[]; pagination: UploadPagination }>>(
      '/uploads',
      { params }
    ),

  getUpload: (id: string) =>
    apiClient.get<ApiEnvelope<{ upload: Upload }>>(`/uploads/${id}`),

  deleteUpload: (id: string) =>
    apiClient.delete<ApiEnvelope<{ result: { deleted: boolean } }>>(`/uploads/${id}`),
};
