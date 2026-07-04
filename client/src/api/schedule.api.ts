import apiClient from './client';
import type { ReportSchedule, CreateScheduleInput, ScheduleFrequency, ExportFormat } from '../types/schedule.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export const scheduleApi = {
  list: () =>
    apiClient.get<ApiEnvelope<{ schedules: ReportSchedule[]; options: { frequencies: ScheduleFrequency[]; formats: ExportFormat[] } }>>('/schedules'),

  create: (input: CreateScheduleInput) =>
    apiClient.post<ApiEnvelope<{ schedule: ReportSchedule }>>('/schedules', input),

  update: (id: string, input: Partial<CreateScheduleInput>) =>
    apiClient.put<ApiEnvelope<{ schedule: ReportSchedule }>>(`/schedules/${id}`, input),

  remove: (id: string) =>
    apiClient.delete<ApiEnvelope<null>>(`/schedules/${id}`),

  run: (id: string) =>
    apiClient.post<ApiEnvelope<{ schedule: ReportSchedule }>>(`/schedules/${id}/run`),
};
