export type ReportStatus    = 'generating' | 'ready' | 'failed';
export type AnomalySeverity = 'low' | 'medium' | 'high';
export type ChartType       = 'bar' | 'line' | 'pie' | 'scatter' | 'area' | 'hbar';
export type InsightCategory = 'trend' | 'performance' | 'outlier' | 'summary' | 'recommendation';

export interface Kpi {
  label:      string;
  value:      string;
  raw:        number;
  unit?:      string;
  changeDir?: 'up' | 'down' | 'neutral';
  color?:     string;
}

export interface Insight {
  title:       string;
  description: string;
  category:    InsightCategory;
  confidence:  number;
}

export interface Anomaly {
  column:      string;
  rowIndex?:   number;
  value:       string;
  expected:    string;
  severity:    AnomalySeverity;
  description: string;
}

export interface ChartData {
  type:    ChartType;
  title:   string;
  xLabel?: string;
  yLabel?: string;
  data:    Record<string, unknown>[];
}

export interface ReportSummary {
  _id:        string;
  title:      string;
  status:     ReportStatus;
  summary?:   string;
  createdAt:  string;
  uploadId?:  { _id: string; originalName: string; rowCount?: number } | string;
  createdBy?: { fullName: string; email: string } | string;
}

export interface Report extends ReportSummary {
  insights:    Insight[];
  anomalies:   Anomaly[];
  charts:      ChartData[];
  kpis?:       Kpi[];
  industry?:   string;
  tokensUsed?: number;
}

export interface ReportStats {
  totalReports:   number;
  ready:          number;
  generating:     number;
  failed:         number;
  totalInsights:  number;
  totalAnomalies: number;
  totalTokens:    number;
}

export interface UploadStats {
  totalUploads:   number;
  totalRows:      number;
  totalSizeBytes: number;
  completed:      number;
  failed:         number;
}

export interface Pagination {
  page:  number;
  limit: number;
  total: number;
  pages: number;
}

export interface AnalyticsState {
  reports:       ReportSummary[];
  currentReport: Report | null;
  reportStats:   ReportStats | null;
  uploadStats:   UploadStats | null;
  pagination:    Pagination | null;
  isLoading:     boolean;
  error:         string | null;
}
