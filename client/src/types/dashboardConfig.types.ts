export type WidgetType = 'stats' | 'summary' | 'charts' | 'insights' | 'recentReports' | 'anomalies';

export interface WidgetLayout {
  id:      WidgetType;
  x:       number;
  y:       number;
  w:       number;
  h:       number;
  visible: boolean;
}

export interface DashboardConfig {
  _id:       string;
  name:      string;
  isDefault: boolean;
  widgets:   WidgetLayout[];
  createdAt: string;
  updatedAt: string;
}
