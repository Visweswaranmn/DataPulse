import apiClient from './client';
import type { Plan, Subscription, CheckoutResult, PlanKey } from '../types/billing.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export const billingApi = {
  getPlans: () =>
    apiClient.get<ApiEnvelope<{ plans: Plan[] }>>('/billing/plans'),

  getSubscription: () =>
    apiClient.get<ApiEnvelope<{ subscription: Subscription }>>('/billing/subscription'),

  checkout: (plan: PlanKey) =>
    apiClient.post<ApiEnvelope<CheckoutResult>>('/billing/checkout', { plan }),

  portal: () =>
    apiClient.post<ApiEnvelope<CheckoutResult>>('/billing/portal'),

  cancel: () =>
    apiClient.post<ApiEnvelope<{ result: { plan: PlanKey; cancelAtPeriodEnd: boolean; effective: string } }>>(
      '/billing/cancel'
    ),
};
