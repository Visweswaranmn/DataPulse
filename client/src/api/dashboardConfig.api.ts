import apiClient from './client';
import type { DashboardConfig, WidgetLayout, WidgetType } from '../types/dashboardConfig.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export const dashboardConfigApi = {
  list: () =>
    apiClient.get<ApiEnvelope<{ dashboards: DashboardConfig[]; widgetTypes: WidgetType[] }>>('/dashboards'),

  create: (name: string) =>
    apiClient.post<ApiEnvelope<{ dashboard: DashboardConfig }>>('/dashboards', { name }),

  update: (id: string, input: { name?: string; widgets?: WidgetLayout[]; isDefault?: boolean }) =>
    apiClient.put<ApiEnvelope<{ dashboard: DashboardConfig }>>(`/dashboards/${id}`, input),

  reset: (id: string) =>
    apiClient.post<ApiEnvelope<{ dashboard: DashboardConfig }>>(`/dashboards/${id}/reset`),

  remove: (id: string) =>
    apiClient.delete<ApiEnvelope<null>>(`/dashboards/${id}`),
};
