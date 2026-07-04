import apiClient from './client';
import type { AuditLogEntry, AuditActorOption, AuditFilters } from '../types/audit.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export interface ListAuditParams extends AuditFilters {
  page?:  number;
  limit?: number;
}

export interface AuditListResult {
  logs:       AuditLogEntry[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export const auditApi = {
  list: (params: ListAuditParams = {}) =>
    apiClient.get<ApiEnvelope<AuditListResult>>('/audit', { params }),

  getFilters: () =>
    apiClient.get<ApiEnvelope<{ actions: string[]; actors: AuditActorOption[] }>>('/audit/filters'),

  exportCsv: (params: AuditFilters = {}) =>
    apiClient.get('/audit/export', { params, responseType: 'blob' }),
};
