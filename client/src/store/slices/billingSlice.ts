import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { billingApi } from '../../api/billing.api';
import type { BillingState, PlanKey } from '../../types/billing.types';

const initial: BillingState = {
  plans:        [],
  subscription: null,
  isLoading:    false,
  isProcessing: false,
  error:        null,
};

const msg = (err: unknown, fb: string) => {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? fb;
};

export const fetchBillingData = createAsyncThunk(
  'billing/fetchBillingData',
  async (_: void, { rejectWithValue }) => {
    try {
      const [plansRes, subRes] = await Promise.all([
        billingApi.getPlans(),
        billingApi.getSubscription(),
      ]);
      return { plans: plansRes.data.data.plans, subscription: subRes.data.data.subscription };
    } catch (err) { return rejectWithValue(msg(err, 'Failed to load billing data')); }
  }
);

export const checkoutPlan = createAsyncThunk(
  'billing/checkoutPlan',
  async (plan: PlanKey, { rejectWithValue }) => {
    try {
      const res = await billingApi.checkout(plan);
      return res.data.data;
    } catch (err) { return rejectWithValue(msg(err, 'Checkout failed')); }
  }
);

export const openPortal = createAsyncThunk(
  'billing/openPortal',
  async (_: void, { rejectWithValue }) => {
    try {
      const res = await billingApi.portal();
      return res.data.data;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to open billing portal')); }
  }
);

export const cancelSubscription = createAsyncThunk(
  'billing/cancelSubscription',
  async (_: void, { rejectWithValue }) => {
    try {
      const res = await billingApi.cancel();
      return res.data.data.result;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to cancel subscription')); }
  }
);

const billingSlice = createSlice({
  name: 'billing',
  initialState: initial,
  reducers: {
    clearBillingError(state) { state.error = null; },
  },
  extraReducers: (b) => {
    b.addCase(fetchBillingData.pending,   (s) => { s.isLoading = true; s.error = null; })
     .addCase(fetchBillingData.fulfilled, (s, a) => {
       s.isLoading    = false;
       s.plans        = a.payload.plans;
       s.subscription = a.payload.subscription;
     })
     .addCase(fetchBillingData.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(checkoutPlan.pending,   (s) => { s.isProcessing = true; s.error = null; })
     .addCase(checkoutPlan.fulfilled, (s) => { s.isProcessing = false; })
     .addCase(checkoutPlan.rejected,  (s, a) => { s.isProcessing = false; s.error = a.payload as string; })

     .addCase(openPortal.pending,   (s) => { s.isProcessing = true; })
     .addCase(openPortal.fulfilled, (s) => { s.isProcessing = false; })
     .addCase(openPortal.rejected,  (s, a) => { s.isProcessing = false; s.error = a.payload as string; })

     .addCase(cancelSubscription.pending,   (s) => { s.isProcessing = true; s.error = null; })
     .addCase(cancelSubscription.fulfilled, (s, a) => {
       s.isProcessing = false;
       if (s.subscription) {
         s.subscription.plan = a.payload.plan;
         s.subscription.cancelAtPeriodEnd = a.payload.cancelAtPeriodEnd;
       }
     })
     .addCase(cancelSubscription.rejected,  (s, a) => { s.isProcessing = false; s.error = a.payload as string; });
  },
});

export const { clearBillingError } = billingSlice.actions;
export default billingSlice.reducer;
