import apiClient from './client';
import type {
  Report, ReportSummary, ReportStats, UploadStats, Pagination,
} from '../types/analytics.types';

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data:    T;
}

export interface ListReportsParams {
  page?:     number;
  limit?:    number;
  status?:   string;
  fromDate?: string;
  toDate?:   string;
  search?:   string;
}

export const analyticsApi = {
  listReports: (params: ListReportsParams = {}) =>
    apiClient.get<ApiEnvelope<{ reports: ReportSummary[]; pagination: Pagination }>>(
      '/analytics/reports',
      { params }
    ),

  getReport: (id: string) =>
    apiClient.get<ApiEnvelope<{ report: Report }>>(`/analytics/reports/${id}`),

  getReportStats: () =>
    apiClient.get<ApiEnvelope<{ stats: ReportStats }>>('/analytics/reports/stats'),

  deleteReport: (id: string) =>
    apiClient.delete<ApiEnvelope<{ result: { deleted: boolean } }>>(`/analytics/reports/${id}`),

  generateReport: (uploadId: string, force = false) =>
    apiClient.post<ApiEnvelope<{ report: Report; reused: boolean }>>(
      `/analytics/generate/${uploadId}${force ? '?force=true' : ''}`
    ),

  getUploadStats: () =>
    apiClient.get<ApiEnvelope<{ stats: UploadStats }>>('/uploads/stats'),

  exportReport: (id: string, format: 'pdf' | 'excel') =>
    apiClient.get(`/analytics/reports/${id}/export`, { params: { format }, responseType: 'blob' }),
};
