import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import {
  fetchPlatformStats, fetchRevenueAnalytics, fetchTenants, fetchTenantDetail,
  suspendTenant, activateTenant, deleteTenant, clearAdminError, clearCurrentTenant,
} from '../store/slices/adminSlice';
import type { TenantListFilters } from '../types/admin.types';

export const useAdmin = () => {
  const dispatch = useDispatch<AppDispatch>();
  const state    = useSelector((s: RootState) => s.admin);

  return {
    ...state,
    fetchStats:        () => dispatch(fetchPlatformStats()),
    fetchRevenue:       () => dispatch(fetchRevenueAnalytics()),
    fetchTenants:       (filters: TenantListFilters) => dispatch(fetchTenants(filters)),
    fetchTenantDetail:  (id: string) => dispatch(fetchTenantDetail(id)),
    suspendTenant:      (id: string) => dispatch(suspendTenant(id)),
    activateTenant:     (id: string) => dispatch(activateTenant(id)),
    deleteTenant:       (id: string) => dispatch(deleteTenant(id)),
    clearError:         () => dispatch(clearAdminError()),
    clearCurrentTenant: () => dispatch(clearCurrentTenant()),
  };
};
