import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import {
  fetchBillingData, checkoutPlan, openPortal, cancelSubscription, clearBillingError,
} from '../store/slices/billingSlice';
import type { PlanKey } from '../types/billing.types';

export const useBilling = () => {
  const dispatch = useDispatch<AppDispatch>();
  const state    = useSelector((s: RootState) => s.billing);

  return {
    ...state,
    fetchBillingData: ()                  => dispatch(fetchBillingData()),
    checkoutPlan:      (plan: PlanKey)    => dispatch(checkoutPlan(plan)),
    openPortal:        ()                  => dispatch(openPortal()),
    cancelSubscription: ()                 => dispatch(cancelSubscription()),
    clearError:        ()                  => dispatch(clearBillingError()),
  };
};
