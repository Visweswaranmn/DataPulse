import type Stripe from 'stripe';
import Subscription, { type SubscriptionStatus } from '../models/Subscription.model';
import Tenant, { type TenantPlan } from '../models/Tenant.model';
import User from '../models/User.model';
import {
  getStripe, hasStripeKey, STRIPE_PLANS, getPlanLimits, getPlanByPriceId,
  type PlanName,
} from '../config/stripe';
import { cache } from '../config/redis';
import { recordAuditLog } from './audit.service';
import { notifyTenantRoles } from './notification.service';
import logger from '../utils/logger';

// Platform admin dashboard aggregates plan/revenue counts across all tenants —
// bust those caches whenever a tenant's plan changes so the numbers stay fresh.
const invalidatePlatformCaches = () => cache.del('admin:stats', 'admin:revenue');

const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:3000';

// ── Types ─────────────────────────────────────────────────────────

export interface CheckoutResult {
  url:   string | null;
  mock:  boolean;
}

// ── Helpers ───────────────────────────────────────────────────────

const tenantPlanFromKey = (key: PlanName): TenantPlan =>
  key === 'FREE' ? 'free' : key === 'PRO' ? 'pro' : 'enterprise';

const planKeyFromTenantPlan = (plan: TenantPlan): PlanName =>
  plan === 'free' ? 'FREE' : plan === 'pro' ? 'PRO' : 'ENTERPRISE';

/** Ensures a Subscription document exists for the tenant (created during registration, but defensive). */
const ensureSubscription = async (tenantId: string) => {
  let sub = await Subscription.findOne({ tenantId }).select('+stripeCustomerId +stripeSubscriptionId +stripePriceId');
  if (!sub) {
    sub = await Subscription.create({
      tenantId,
      plan: 'free',
      status: 'trialing',
      stripeCustomerId: `pending_${tenantId}`,
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    });
  }
  return sub;
};

// ── Get current subscription + plan limits + usage ────────────────

export const getSubscriptionDetails = async (tenantId: string) => {
  const sub    = await ensureSubscription(tenantId);
  const limits = getPlanLimits(sub.plan);
  const tenant = await Tenant.findById(tenantId).select('members');
  const memberCount = tenant?.members.length ?? 0;

  return {
    plan:               sub.plan,
    status:             sub.status,
    cancelAtPeriodEnd:  sub.cancelAtPeriodEnd,
    currentPeriodEnd:   sub.stripeCurrentPeriodEnd,
    trialEndsAt:        sub.trialEndsAt,
    usage: {
      uploadsThisMonth: sub.usage.uploadsThisMonth,
      uploadsLimit:     limits.uploadsPerMonth === Infinity ? null : limits.uploadsPerMonth,
      memberCount,
      membersLimit:     limits.membersLimit === Infinity ? null : limits.membersLimit,
    },
    isMockMode: !hasStripeKey(),
  };
};

// ── List available plans (for pricing/billing page) ───────────────

export const listPlans = () =>
  (Object.entries(STRIPE_PLANS) as [PlanName, typeof STRIPE_PLANS[PlanName]][]).map(([key, p]) => ({
    key:             tenantPlanFromKey(key),
    name:            p.name,
    priceMonthly:    p.priceMonthly,
    uploadsPerMonth: p.uploadsPerMonth === Infinity ? null : p.uploadsPerMonth,
    membersLimit:    p.membersLimit === Infinity ? null : p.membersLimit,
  }));

// ── Create a checkout session (real Stripe, or instant mock upgrade) ─

export const createCheckoutSession = async (
  tenantId: string,
  userId:   string,
  plan:     TenantPlan
): Promise<CheckoutResult> => {
  if (plan === 'free') {
    throw Object.assign(new Error('Cannot checkout for the Free plan — use the cancel endpoint to downgrade'), { statusCode: 400 });
  }

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  const sub = await ensureSubscription(tenantId);

  // ── Mock mode: no real Stripe key — upgrade instantly, no payment ──
  if (!hasStripeKey()) {
    sub.plan   = plan;
    sub.status = 'active';
    sub.stripeCurrentPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    sub.cancelAtPeriodEnd = false;
    await sub.save();

    const previousPlan = tenant.plan;
    tenant.plan = plan;
    await tenant.save();
    await invalidatePlatformCaches();

    await recordAuditLog({
      tenantId, actorId: userId, action: 'billing.plan_changed',
      targetType: 'Tenant', targetId: tenantId,
      metadata: { from: previousPlan, to: plan, mock: true },
    });
    await notifyTenantRoles(tenantId, ['admin'], {
      type: 'billing.plan_changed', title: 'Plan upgraded',
      message: `Workspace plan changed from ${previousPlan} to ${plan}.`, link: '/billing',
    });

    logger.info(`MOCK billing: tenant ${tenantId} upgraded to ${plan} (no real Stripe key configured)`);
    return { url: null, mock: true };
  }

  // TODO: Replace with Razorpay before production deployment.
  // ── Real Stripe checkout ── (unreachable in mock mode — no real key configured)
  const stripe   = getStripe();
  const planKey  = planKeyFromTenantPlan(plan);
  const priceId  = STRIPE_PLANS[planKey].priceId;
  if (!priceId) throw Object.assign(new Error(`No Stripe price configured for ${plan} plan`), { statusCode: 500 });

  // Create or reuse a Stripe customer
  let customerId = sub.stripeCustomerId;
  if (!customerId || customerId.startsWith('pending_')) {
    const user = await User.findById(userId);
    const customer = await stripe.customers.create({
      email:    user?.email,
      name:     user?.fullName,
      metadata: { tenantId },
    });
    customerId = customer.id;
    sub.stripeCustomerId = customerId;
    await sub.save();
  }

  const session = await stripe.checkout.sessions.create({
    mode:                 'subscription',
    customer:             customerId,
    line_items:           [{ price: priceId, quantity: 1 }],
    success_url:          `${clientUrl()}/billing?checkout=success`,
    cancel_url:           `${clientUrl()}/billing?checkout=cancelled`,
    client_reference_id:  tenantId,
    metadata:             { tenantId, plan },
  });

  return { url: session.url, mock: false };
};

// ── Billing portal (manage payment method, view invoices) ─────────

export const createPortalSession = async (tenantId: string): Promise<CheckoutResult> => {
  if (!hasStripeKey()) {
    return { url: null, mock: true };
  }

  const sub = await Subscription.findOne({ tenantId }).select('+stripeCustomerId');
  if (!sub?.stripeCustomerId || sub.stripeCustomerId.startsWith('pending_')) {
    throw Object.assign(new Error('No billing account found — subscribe to a paid plan first'), { statusCode: 404 });
  }

  // TODO: Replace with Razorpay before production deployment.
  const stripe  = getStripe();
  const session = await stripe.billingPortal.sessions.create({
    customer:   sub.stripeCustomerId,
    return_url: `${clientUrl()}/billing`,
  });

  return { url: session.url, mock: false };
};

// ── Cancel subscription (downgrade to free at period end, or instantly in mock mode) ─

export const cancelSubscription = async (tenantId: string, actorId: string) => {
  const sub = await Subscription.findOne({ tenantId }).select('+stripeSubscriptionId');
  if (!sub) throw Object.assign(new Error('Subscription not found'), { statusCode: 404 });

  if (!hasStripeKey() || !sub.stripeSubscriptionId) {
    // Mock mode or never had a real Stripe subscription — downgrade immediately
    const previousPlan = sub.plan;
    sub.plan   = 'free';
    sub.status = 'active';
    sub.cancelAtPeriodEnd = false;
    await sub.save();

    await Tenant.updateOne({ _id: tenantId }, { plan: 'free' });
    await invalidatePlatformCaches();

    await recordAuditLog({
      tenantId, actorId, action: 'billing.subscription_canceled',
      targetType: 'Tenant', targetId: tenantId,
      metadata: { from: previousPlan, to: 'free', mock: true },
    });
    await notifyTenantRoles(tenantId, ['admin'], {
      type: 'billing.subscription_canceled', title: 'Subscription canceled',
      message: `Workspace was downgraded from ${previousPlan} to the free plan.`, link: '/billing',
    });

    logger.info(`MOCK billing: tenant ${tenantId} downgraded to free`);
    return { plan: 'free', cancelAtPeriodEnd: false, effective: 'immediate' };
  }

  // TODO: Replace with Razorpay before production deployment.
  // Real Stripe — cancel at period end so the customer keeps access they paid for
  const stripe = getStripe();
  await stripe.subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: true });

  sub.cancelAtPeriodEnd = true;
  await sub.save();

  return { plan: sub.plan, cancelAtPeriodEnd: true, effective: 'end_of_period' };
};

// TODO: Replace with Razorpay before production deployment.
// Razorpay webhook events use a different schema (order.paid, subscription.charged,
// subscription.cancelled, payment.failed, etc.) — this handler's structure
// (switch by event type, look up Subscription by provider customer/sub id,
// update plan + status, mirror onto Tenant.plan) carries over directly.
// ── Webhook event handler ──────────────────────────────────────────

export const handleWebhookEvent = async (event: Stripe.Event): Promise<void> => {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session  = event.data.object as Stripe.Checkout.Session;
      const tenantId = session.client_reference_id ?? session.metadata?.tenantId;
      if (!tenantId) { logger.warn('Webhook: checkout.session.completed missing tenantId'); break; }

      const sub = await ensureSubscription(tenantId);
      sub.stripeCustomerId     = String(session.customer);
      sub.stripeSubscriptionId = String(session.subscription);
      sub.status = 'active';

      const plan = (session.metadata?.plan as TenantPlan) ?? 'pro';
      sub.plan   = plan;
      await sub.save();

      await Tenant.updateOne({ _id: tenantId }, { plan });
      await invalidatePlatformCaches();
      logger.info(`Webhook: tenant ${tenantId} subscription activated (${plan})`);
      break;
    }

    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription;
      const sub = await Subscription.findOne({ stripeSubscriptionId: subscription.id });
      if (!sub) { logger.warn(`Webhook: no local subscription for Stripe sub ${subscription.id}`); break; }

      sub.status = mapStripeStatus(subscription.status);
      sub.stripeCurrentPeriodEnd = new Date(subscription.current_period_end * 1000);
      sub.cancelAtPeriodEnd      = subscription.cancel_at_period_end;

      const priceId = subscription.items.data[0]?.price.id;
      if (priceId) {
        const plan = getPlanByPriceId(priceId);
        if (plan) {
          sub.plan = plan;
          await Tenant.updateOne({ _id: sub.tenantId }, { plan });
          await invalidatePlatformCaches();
        }
      }
      await sub.save();
      logger.info(`Webhook: subscription ${subscription.id} updated → ${sub.status}`);
      break;
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription;
      const sub = await Subscription.findOne({ stripeSubscriptionId: subscription.id });
      if (!sub) break;

      sub.status = 'canceled';
      sub.plan   = 'free';
      sub.cancelAtPeriodEnd = false;
      await sub.save();

      await Tenant.updateOne({ _id: sub.tenantId }, { plan: 'free' });
      await invalidatePlatformCaches();
      logger.info(`Webhook: subscription ${subscription.id} canceled — tenant downgraded to free`);
      break;
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const sub = await Subscription.findOne({ stripeCustomerId: String(invoice.customer) });
      if (!sub) break;

      sub.status = 'past_due';
      await sub.save();
      logger.warn(`Webhook: payment failed for tenant ${sub.tenantId} — marked past_due`);
      break;
    }

    default:
      logger.info(`Webhook: unhandled event type ${event.type}`);
  }
};

const mapStripeStatus = (status: Stripe.Subscription.Status): SubscriptionStatus => {
  switch (status) {
    case 'active':    return 'active';
    case 'trialing':  return 'trialing';
    case 'past_due':  return 'past_due';
    case 'canceled':  return 'canceled';
    case 'unpaid':    return 'unpaid';
    default:          return 'incomplete';
  }
};
