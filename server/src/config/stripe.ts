// TODO: Replace with Razorpay before production deployment.
// Stripe integration is POSTPONED — Razorpay will be the production payment
// provider. This module, stripe.service.ts, and billing.controller.ts are kept
// fully intact (architecture, models, middleware, permissions, plan limits)
// so the swap is a drop-in provider change later, not a redesign.
// In the meantime hasStripeKey() is false (no real key configured), so
// billing runs in "mock mode": plan changes apply instantly in MongoDB with
// no real payment — see stripe.service.ts createCheckoutSession().
import Stripe from 'stripe';
import type { TenantPlan } from '../models/Tenant.model';

let stripeClient: Stripe | null = null;

/** True once a real (non-placeholder) Stripe secret key is configured. */
export const hasStripeKey = (): boolean => {
  const key = process.env.STRIPE_SECRET_KEY;
  return !!key && key.startsWith('sk_') && key !== 'sk_test_...';
};

// TODO: Replace with Razorpay before production deployment.
export const getStripe = (): Stripe => {
  if (stripeClient) return stripeClient;

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error('STRIPE_SECRET_KEY is not defined in environment variables');

  stripeClient = new Stripe(secretKey, {
    apiVersion: '2024-06-20',
    typescript: true,
  });

  return stripeClient;
};

export const STRIPE_PLANS = {
  FREE: {
    name: 'Free',
    priceId: process.env.STRIPE_PRICE_FREE || '',
    uploadsPerMonth: 5,
    membersLimit: 3,
    priceMonthly: 0,
  },
  PRO: {
    name: 'Pro',
    priceId: process.env.STRIPE_PRICE_PRO || '',
    uploadsPerMonth: 100,
    membersLimit: 25,
    priceMonthly: 49,
  },
  ENTERPRISE: {
    name: 'Enterprise',
    priceId: process.env.STRIPE_PRICE_ENTERPRISE || '',
    uploadsPerMonth: Infinity,
    membersLimit: Infinity,
    priceMonthly: 299,
  },
} as const;

export type PlanName = keyof typeof STRIPE_PLANS;

/** Maps the lowercase TenantPlan ('free'|'pro'|'enterprise') used in MongoDB
 *  to the uppercase STRIPE_PLANS key and back, since the two enums differ in case. */
export const PLAN_KEY_BY_TENANT_PLAN: Record<TenantPlan, PlanName> = {
  free:       'FREE',
  pro:        'PRO',
  enterprise: 'ENTERPRISE',
};

export const getPlanLimits = (plan: TenantPlan) => STRIPE_PLANS[PLAN_KEY_BY_TENANT_PLAN[plan]];

export const getPlanByPriceId = (priceId: string): TenantPlan | null => {
  const entry = (Object.entries(STRIPE_PLANS) as [PlanName, typeof STRIPE_PLANS[PlanName]][])
    .find(([, p]) => p.priceId === priceId);
  if (!entry) return null;
  const [key] = entry;
  return (Object.entries(PLAN_KEY_BY_TENANT_PLAN) as [TenantPlan, PlanName][])
    .find(([, v]) => v === key)?.[0] ?? null;
};

export default getStripe;
