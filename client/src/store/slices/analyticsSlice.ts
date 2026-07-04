import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { analyticsApi, type ListReportsParams } from '../../api/analytics.api';
import type { AnalyticsState } from '../../types/analytics.types';

const initialState: AnalyticsState = {
  reports:       [],
  currentReport: null,
  reportStats:   null,
  uploadStats:   null,
  pagination:    null,
  isLoading:     false,
  error:         null,
};

const extractError = (err: unknown, fallback: string): string => {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? fallback;
};

export const fetchReports = createAsyncThunk(
  'analytics/fetchReports',
  async (params: ListReportsParams | undefined, { rejectWithValue }) => {
    try {
      const res = await analyticsApi.listReports(params ?? {});
      return res.data.data;
    } catch (err) {
      return rejectWithValue(extractError(err, 'Failed to load reports'));
    }
  }
);

export const fetchReport = createAsyncThunk(
  'analytics/fetchReport',
  async (id: string, { rejectWithValue }) => {
    try {
      const res = await analyticsApi.getReport(id);
      return res.data.data.report;
    } catch (err) {
      return rejectWithValue(extractError(err, 'Failed to load report'));
    }
  }
);

export const fetchDashboardStats = createAsyncThunk(
  'analytics/fetchDashboardStats',
  async (_: void, { rejectWithValue }) => {
    try {
      const [reportRes, uploadRes] = await Promise.all([
        analyticsApi.getReportStats(),
        analyticsApi.getUploadStats(),
      ]);
      return {
        reportStats: reportRes.data.data.stats,
        uploadStats: uploadRes.data.data.stats,
      };
    } catch (err) {
      return rejectWithValue(extractError(err, 'Failed to load stats'));
    }
  }
);

export const deleteReport = createAsyncThunk(
  'analytics/deleteReport',
  async (id: string, { rejectWithValue }) => {
    try {
      await analyticsApi.deleteReport(id);
      return id;
    } catch (err) {
      return rejectWithValue(extractError(err, 'Failed to delete report'));
    }
  }
);

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState,
  reducers: {
    clearCurrentReport(state) {
      state.currentReport = null;
    },
    clearAnalyticsError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // fetchReports
      .addCase(fetchReports.pending,   (s) => { s.isLoading = true;  s.error = null; })
      .addCase(fetchReports.fulfilled, (s, a) => {
        s.isLoading  = false;
        s.reports    = a.payload.reports;
        s.pagination = a.payload.pagination;
      })
      .addCase(fetchReports.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      // fetchReport
      .addCase(fetchReport.pending,   (s) => { s.isLoading = true;  s.error = null; s.currentReport = null; })
      .addCase(fetchReport.fulfilled, (s, a) => { s.isLoading = false; s.currentReport = a.payload; })
      .addCase(fetchReport.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      // dashboard stats
      .addCase(fetchDashboardStats.fulfilled, (s, a) => {
        s.reportStats = a.payload.reportStats;
        s.uploadStats = a.payload.uploadStats;
      })
      .addCase(fetchDashboardStats.rejected, (s, a) => { s.error = a.payload as string; })

      // delete
      .addCase(deleteReport.fulfilled, (s, a) => {
        s.reports = s.reports.filter(r => r._id !== a.payload);
      });
  },
});

export const { clearCurrentReport, clearAnalyticsError } = analyticsSlice.actions;
export default analyticsSlice.reducer;
