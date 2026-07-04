import apiClient from './client';
import type {
  PlatformStats, RevenueAnalytics, TenantListResult, AdminTenantDetail, TenantListFilters,
} from '../types/admin.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export const adminApi = {
  getStats: () =>
    apiClient.get<ApiEnvelope<PlatformStats>>('/admin/stats'),

  getRevenue: () =>
    apiClient.get<ApiEnvelope<RevenueAnalytics>>('/admin/revenue'),

  getTenants: (filters: TenantListFilters) =>
    apiClient.get<ApiEnvelope<TenantListResult>>('/admin/tenants', { params: filters }),

  getTenantDetail: (id: string) =>
    apiClient.get<ApiEnvelope<AdminTenantDetail>>(`/admin/tenants/${id}`),

  suspendTenant: (id: string) =>
    apiClient.patch<ApiEnvelope<{ tenant: unknown }>>(`/admin/tenants/${id}/suspend`),

  activateTenant: (id: string) =>
    apiClient.patch<ApiEnvelope<{ tenant: unknown }>>(`/admin/tenants/${id}/activate`),

  deleteTenant: (id: string) =>
    apiClient.delete<ApiEnvelope<null>>(`/admin/tenants/${id}`),
};
