export type ScheduleFrequency = 'daily' | 'weekly' | 'monthly';
export type ExportFormat = 'pdf' | 'excel' | 'csv';

export interface ReportSchedule {
  _id:         string;
  name:        string;
  uploadId:    { _id: string; originalName: string } | string;
  frequency:   ScheduleFrequency;
  hourUtc:     number;
  dayOfWeek:   number;
  dayOfMonth:  number;
  formats:     ExportFormat[];
  recipients:  string[];
  enabled:     boolean;
  lastRunAt?:  string | null;
  nextRunAt:   string;
  lastStatus?: 'ok' | 'failed' | null;
  lastError?:  string | null;
  createdAt:   string;
}

export interface CreateScheduleInput {
  name:        string;
  uploadId:    string;
  frequency:   ScheduleFrequency;
  hourUtc?:    number;
  dayOfWeek?:  number;
  dayOfMonth?: number;
  formats:     ExportFormat[];
  recipients:  string[];
  enabled?:    boolean;
}
