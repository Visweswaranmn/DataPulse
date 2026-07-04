import type { Request, Response } from 'express';
import type Stripe from 'stripe';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as stripeService from '../services/stripe.service';
import { getStripe, hasStripeKey } from '../config/stripe';
import { sendSubscriptionEmail } from '../services/email.service';
import { shouldSendEmail } from '../services/notification.service';
import User from '../models/User.model';
import logger from '../utils/logger';
import type { TenantPlan } from '../models/Tenant.model';

const VALID_PLANS: TenantPlan[] = ['free', 'pro', 'enterprise'];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Best-effort subscription-change email — respects the user's billing email
 *  preference and never blocks the billing response. */
const notifyPlanChange = (userId: string, heading: string, message: string): void => {
  void (async () => {
    try {
      if (!(await shouldSendEmail(userId, 'billing'))) return;
      const user = await User.findById(userId).select('email fullName').lean();
      if (user) await sendSubscriptionEmail({ to: user.email, fullName: user.fullName, heading, message });
    } catch (err) { logger.warn('Subscription email failed', { err }); }
  })();
};

// GET /api/billing/plans
export const getPlans = asyncHandler(async (_req: Request, res: Response) => {
  const plans = stripeService.listPlans();
  successResponse(res, 'Plans fetched', { plans });
});

// GET /api/billing/subscription
export const getSubscription = asyncHandler(async (req: Request, res: Response) => {
  const subscription = await stripeService.getSubscriptionDetails(req.user!.tenantId);
  successResponse(res, 'Subscription fetched', { subscription });
});

// POST /api/billing/checkout  { plan }
export const checkout = asyncHandler(async (req: Request, res: Response) => {
  const { plan } = req.body as { plan?: string };

  if (!plan || !VALID_PLANS.includes(plan as TenantPlan)) {
    errorResponse(res, `plan must be one of: ${VALID_PLANS.join(', ')}`, 400);
    return;
  }

  const result = await stripeService.createCheckoutSession(
    req.user!.tenantId,
    req.user!.userId,
    plan as TenantPlan
  );

  // Mock mode applies the plan immediately — confirm by email. Real Stripe
  // applies it via webhook, so no premature email here.
  if (result.mock) {
    notifyPlanChange(
      req.user!.userId,
      `You're now on the ${cap(plan)} plan`,
      `Your workspace has been upgraded to the ${cap(plan)} plan. Enjoy the expanded limits and features.`
    );
  }

  successResponse(res, result.mock ? 'Plan upgraded (mock mode — no real payment)' : 'Checkout session created', result);
});

// POST /api/billing/portal
export const portal = asyncHandler(async (req: Request, res: Response) => {
  const result = await stripeService.createPortalSession(req.user!.tenantId);
  successResponse(res, result.mock ? 'No billing portal in mock mode' : 'Portal session created', result);
});

// POST /api/billing/cancel
export const cancel = asyncHandler(async (req: Request, res: Response) => {
  const result = await stripeService.cancelSubscription(req.user!.tenantId, req.user!.userId);
  notifyPlanChange(
    req.user!.userId,
    'Your subscription was cancelled',
    'Your workspace has been moved to the Free plan. You can re-subscribe anytime from the billing page.'
  );
  successResponse(res, 'Subscription updated', { result });
});

// TODO: Replace with Razorpay before production deployment.
// POST /api/billing/webhook — Stripe calls this directly, no JWT auth.
// req.body here is the RAW buffer (see index.ts — express.raw() applied to this route only).
export const webhook = asyncHandler(async (req: Request, res: Response) => {
  if (!hasStripeKey()) {
    errorResponse(res, 'Webhooks are disabled in mock mode', 400);
    return;
  }

  const signature = req.headers['stripe-signature'];
  const secret     = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !secret) {
    errorResponse(res, 'Missing webhook signature or secret', 400);
    return;
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(req.body as Buffer, signature, secret);
  } catch (err) {
    logger.error('Webhook signature verification failed:', { err });
    errorResponse(res, 'Invalid webhook signature', 400);
    return;
  }

  await stripeService.handleWebhookEvent(event);
  res.json({ received: true });
});
