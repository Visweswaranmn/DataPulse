import { createElement, type ReactNode } from 'react';
import {
  StatsWidget, SummaryWidget, ChartsWidget, InsightsWidget, RecentReportsWidget, AnomaliesWidget,
  type DashboardWidgetContext,
} from './WidgetContent';
import type { WidgetType } from '../../../types/dashboardConfig.types';

const WIDGET_COMPONENTS: Record<WidgetType, React.FC<{ ctx: DashboardWidgetContext }>> = {
  stats: StatsWidget,
  summary: SummaryWidget,
  charts: ChartsWidget,
  insights: InsightsWidget,
  recentReports: RecentReportsWidget,
  anomalies: AnomaliesWidget,
};

export const renderWidget = (type: WidgetType, ctx: DashboardWidgetContext): ReactNode =>
  createElement(WIDGET_COMPONENTS[type], { ctx });
