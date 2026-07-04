import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { adminApi } from '../../api/admin.api';
import type { AdminState, TenantListFilters } from '../../types/admin.types';

const initial: AdminState = {
  stats:         null,
  revenue:       null,
  tenants:       [],
  pagination:    null,
  currentTenant: null,
  isLoading:     false,
  isProcessing:  false,
  error:         null,
};

const msg = (err: unknown, fb: string) => {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? fb;
};

export const fetchPlatformStats = createAsyncThunk(
  'admin/fetchPlatformStats',
  async (_: void, { rejectWithValue }) => {
    try {
      const res = await adminApi.getStats();
      return res.data.data;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to load platform stats')); }
  }
);

export const fetchRevenueAnalytics = createAsyncThunk(
  'admin/fetchRevenueAnalytics',
  async (_: void, { rejectWithValue }) => {
    try {
      const res = await adminApi.getRevenue();
      return res.data.data;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to load revenue analytics')); }
  }
);

export const fetchTenants = createAsyncThunk(
  'admin/fetchTenants',
  async (filters: TenantListFilters, { rejectWithValue }) => {
    try {
      const res = await adminApi.getTenants(filters);
      return res.data.data;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to load tenants')); }
  }
);

export const fetchTenantDetail = createAsyncThunk(
  'admin/fetchTenantDetail',
  async (id: string, { rejectWithValue }) => {
    try {
      const res = await adminApi.getTenantDetail(id);
      return res.data.data;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to load tenant detail')); }
  }
);

export const suspendTenant = createAsyncThunk(
  'admin/suspendTenant',
  async (id: string, { rejectWithValue }) => {
    try { await adminApi.suspendTenant(id); return id; }
    catch (err) { return rejectWithValue(msg(err, 'Failed to suspend tenant')); }
  }
);

export const activateTenant = createAsyncThunk(
  'admin/activateTenant',
  async (id: string, { rejectWithValue }) => {
    try { await adminApi.activateTenant(id); return id; }
    catch (err) { return rejectWithValue(msg(err, 'Failed to activate tenant')); }
  }
);

export const deleteTenant = createAsyncThunk(
  'admin/deleteTenant',
  async (id: string, { rejectWithValue }) => {
    try { await adminApi.deleteTenant(id); return id; }
    catch (err) { return rejectWithValue(msg(err, 'Failed to delete tenant')); }
  }
);

const adminSlice = createSlice({
  name: 'admin',
  initialState: initial,
  reducers: {
    clearAdminError(state) { state.error = null; },
    clearCurrentTenant(state) { state.currentTenant = null; },
  },
  extraReducers: (b) => {
    b.addCase(fetchPlatformStats.pending,   (s) => { s.isLoading = true; s.error = null; })
     .addCase(fetchPlatformStats.fulfilled, (s, a) => { s.isLoading = false; s.stats = a.payload; })
     .addCase(fetchPlatformStats.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(fetchRevenueAnalytics.fulfilled, (s, a) => { s.revenue = a.payload; })
     .addCase(fetchRevenueAnalytics.rejected,  (s, a) => { s.error = a.payload as string; })

     .addCase(fetchTenants.pending,   (s) => { s.isLoading = true; s.error = null; })
     .addCase(fetchTenants.fulfilled, (s, a) => {
       s.isLoading  = false;
       s.tenants    = a.payload.items;
       s.pagination = a.payload.pagination;
     })
     .addCase(fetchTenants.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(fetchTenantDetail.pending,   (s) => { s.isLoading = true; s.error = null; })
     .addCase(fetchTenantDetail.fulfilled, (s, a) => { s.isLoading = false; s.currentTenant = a.payload; })
     .addCase(fetchTenantDetail.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(suspendTenant.pending,   (s) => { s.isProcessing = true; })
     .addCase(suspendTenant.fulfilled, (s, a) => {
       s.isProcessing = false;
       const t = s.tenants.find(t => t.id === a.payload);
       if (t) t.isActive = false;
     })
     .addCase(suspendTenant.rejected,  (s, a) => { s.isProcessing = false; s.error = a.payload as string; })

     .addCase(activateTenant.pending,   (s) => { s.isProcessing = true; })
     .addCase(activateTenant.fulfilled, (s, a) => {
       s.isProcessing = false;
       const t = s.tenants.find(t => t.id === a.payload);
       if (t) t.isActive = true;
     })
     .addCase(activateTenant.rejected,  (s, a) => { s.isProcessing = false; s.error = a.payload as string; })

     .addCase(deleteTenant.pending,   (s) => { s.isProcessing = true; })
     .addCase(deleteTenant.fulfilled, (s, a) => {
       s.isProcessing = false;
       s.tenants = s.tenants.filter(t => t.id !== a.payload);
     })
     .addCase(deleteTenant.rejected,  (s, a) => { s.isProcessing = false; s.error = a.payload as string; });
  },
});

export const { clearAdminError, clearCurrentTenant } = adminSlice.actions;
export default adminSlice.reducer;
