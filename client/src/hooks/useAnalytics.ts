import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import {
  fetchReports, fetchReport, fetchDashboardStats, deleteReport,
  clearCurrentReport, clearAnalyticsError,
} from '../store/slices/analyticsSlice';
import type { ListReportsParams } from '../api/analytics.api';

export const useAnalytics = () => {
  const dispatch = useDispatch<AppDispatch>();
  const state = useSelector((s: RootState) => s.analytics);

  return {
    ...state,
    fetchReports:        (params?: ListReportsParams) => dispatch(fetchReports(params)),
    fetchReport:         (id: string) => dispatch(fetchReport(id)),
    fetchDashboardStats: () => dispatch(fetchDashboardStats()),
    deleteReport:        (id: string) => dispatch(deleteReport(id)),
    clearCurrentReport:  () => dispatch(clearCurrentReport()),
    clearError:          () => dispatch(clearAnalyticsError()),
  };
};
