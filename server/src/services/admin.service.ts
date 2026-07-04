import Tenant, { type TenantPlan } from '../models/Tenant.model';
import User from '../models/User.model';
import Upload from '../models/Upload.model';
import Report from '../models/Report.model';
import Subscription from '../models/Subscription.model';
import Invite from '../models/Invite.model';
import ApiKey from '../models/ApiKey.model';
import { STRIPE_PLANS, PLAN_KEY_BY_TENANT_PLAN } from '../config/stripe';
import { invalidateTenantCache } from '../middleware/tenant.middleware';
import { cache } from '../config/redis';
import { recordAuditLog } from './audit.service';
import { createNotification } from './notification.service';
import logger from '../utils/logger';

const STATS_CACHE_KEY   = 'admin:stats';
const REVENUE_CACHE_KEY = 'admin:revenue';
const ADMIN_CACHE_TTL   = 60; // platform dashboards tolerate a short staleness window

/** Call after any action that changes tenant/subscription counts (suspend, activate, delete). */
const invalidatePlatformCaches = () => cache.del(STATS_CACHE_KEY, REVENUE_CACHE_KEY);

// ── Platform-wide stats (cards on the admin dashboard) ─────────────

export const getPlatformStats = async () => {
  const cached = await cache.get(STATS_CACHE_KEY);
  if (cached) return JSON.parse(cached);

  const [
    totalTenants, activeTenants, suspendedTenants,
    totalUsers, activeUsers,
    totalUploads, totalReports,
    subscriptionsByPlan, subscriptionsByStatus,
    aiUsage,
  ] = await Promise.all([
    Tenant.countDocuments({}),
    Tenant.countDocuments({ isActive: true }),
    Tenant.countDocuments({ isActive: false }),
    User.countDocuments({}),
    User.countDocuments({ isActive: true }),
    Upload.countDocuments({}),
    Report.countDocuments({}),
    Subscription.aggregate([{ $group: { _id: '$plan', count: { $sum: 1 } } }]),
    Subscription.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Report.aggregate([
      { $match: { tokensUsed: { $ne: null } } },
      { $group: { _id: null, totalTokens: { $sum: '$tokensUsed' }, reportCount: { $sum: 1 } } },
    ]),
  ]);

  const planCounts: Record<TenantPlan, number> = { free: 0, pro: 0, enterprise: 0 };
  for (const row of subscriptionsByPlan as { _id: TenantPlan; count: number }[]) {
    planCounts[row._id] = row.count;
  }

  const statusCounts: Record<string, number> = {};
  for (const row of subscriptionsByStatus as { _id: string; count: number }[]) {
    statusCounts[row._id] = row.count;
  }

  // Mock MRR — sums each plan's listed monthly price across tenants currently
  // on a paid plan with an active/trialing subscription. Swap for real
  // Razorpay revenue once that integration lands.
  const mockMRR =
    planCounts.pro * STRIPE_PLANS[PLAN_KEY_BY_TENANT_PLAN.pro].priceMonthly +
    planCounts.enterprise * STRIPE_PLANS[PLAN_KEY_BY_TENANT_PLAN.enterprise].priceMonthly;

  const result = {
    tenants: { total: totalTenants, active: activeTenants, suspended: suspendedTenants },
    users:   { total: totalUsers, active: activeUsers },
    uploads: { total: totalUploads },
    reports: { total: totalReports },
    subscriptions: { byPlan: planCounts, byStatus: statusCounts },
    aiUsage: {
      totalTokens: aiUsage[0]?.totalTokens ?? 0,
      reportsWithAI: aiUsage[0]?.reportCount ?? 0,
    },
    revenue: {
      mockMRR,
      currency: 'USD',
      isMock: true,
    },
  };

  await cache.set(STATS_CACHE_KEY, JSON.stringify(result), ADMIN_CACHE_TTL);
  return result;
};

// ── Mock platform revenue analytics (chart-friendly) ────────────────
// Synthesizes a 6-month MRR trend from tenant creation dates + current
// plan, since there is no real payment ledger until Razorpay lands.

export const getRevenueAnalytics = async () => {
  const cached = await cache.get(REVENUE_CACHE_KEY);
  if (cached) return JSON.parse(cached);

  const tenants = await Tenant.find({}, 'plan createdAt isActive').lean();

  const months: { label: string; year: number; month: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ label: d.toLocaleString('en-US', { month: 'short', year: '2-digit' }), year: d.getFullYear(), month: d.getMonth() });
  }

  const priceFor = (plan: TenantPlan) => STRIPE_PLANS[PLAN_KEY_BY_TENANT_PLAN[plan]].priceMonthly;

  const trend = months.map(({ label, year, month }) => {
    const periodEnd = new Date(year, month + 1, 1);
    // Tenants that existed by the end of this month and are currently active
    // contribute their current plan's price — a simplification given we don't
    // retain historical plan-change history yet.
    const mrr = tenants
      .filter((t) => new Date(t.createdAt) < periodEnd && t.isActive)
      .reduce((sum, t) => sum + priceFor(t.plan), 0);

    return { month: label, mrr };
  });

  const byPlan = (['free', 'pro', 'enterprise'] as TenantPlan[]).map((plan) => ({
    plan,
    tenantCount: tenants.filter((t) => t.plan === plan && t.isActive).length,
    monthlyRevenue: tenants.filter((t) => t.plan === plan && t.isActive).length * priceFor(plan),
  }));

  const result = {
    trend,
    byPlan,
    currentMRR: trend[trend.length - 1]?.mrr ?? 0,
    isMock: true,
  };

  await cache.set(REVENUE_CACHE_KEY, JSON.stringify(result), ADMIN_CACHE_TTL);
  return result;
};

// ── Tenant directory (search/filter/paginate) ───────────────────────

interface ListTenantsParams {
  page?: number;
  limit?: number;
  search?: string;
  plan?: TenantPlan;
  status?: 'active' | 'suspended';
}

export const listTenants = async ({ page = 1, limit = 20, search, plan, status }: ListTenantsParams) => {
  const query: Record<string, unknown> = {};

  if (search) {
    const re = new RegExp(search.trim(), 'i');
    query.$or = [{ name: re }, { slug: re }];
  }
  if (plan) query.plan = plan;
  if (status) query.isActive = status === 'active';

  const skip = Math.max(0, (page - 1) * limit);

  const [tenants, total] = await Promise.all([
    Tenant.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Tenant.countDocuments(query),
  ]);

  const tenantIds = tenants.map((t) => t._id);
  const [uploadCounts, reportCounts, subs] = await Promise.all([
    Upload.aggregate([{ $match: { tenantId: { $in: tenantIds } } }, { $group: { _id: '$tenantId', count: { $sum: 1 } } }]),
    Report.aggregate([{ $match: { tenantId: { $in: tenantIds } } }, { $group: { _id: '$tenantId', count: { $sum: 1 } } }]),
    Subscription.find({ tenantId: { $in: tenantIds } }, 'tenantId status').lean(),
  ]);

  const uploadsByTenant = new Map(uploadCounts.map((r) => [r._id.toString(), r.count]));
  const reportsByTenant = new Map(reportCounts.map((r) => [r._id.toString(), r.count]));
  const subByTenant = new Map(subs.map((s) => [s.tenantId.toString(), s.status]));

  const items = tenants.map((t) => ({
    id:            t._id.toString(),
    name:          t.name,
    slug:          t.slug,
    plan:          t.plan,
    isActive:      t.isActive,
    memberCount:   t.members.length,
    uploadCount:   uploadsByTenant.get(t._id.toString()) ?? 0,
    reportCount:   reportsByTenant.get(t._id.toString()) ?? 0,
    subscriptionStatus: subByTenant.get(t._id.toString()) ?? 'unknown',
    createdAt:     t.createdAt,
  }));

  return {
    items,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
};

// ── Single tenant detail ────────────────────────────────────────────

export const getTenantDetail = async (tenantId: string) => {
  const tenant = await Tenant.findById(tenantId).populate('members.userId', 'fullName email role isActive lastLoginAt');
  if (!tenant) throw Object.assign(new Error('Tenant not found'), { statusCode: 404 });

  const [uploadCount, reportCount, subscription, owner] = await Promise.all([
    Upload.countDocuments({ tenantId }),
    Report.countDocuments({ tenantId }),
    Subscription.findOne({ tenantId }),
    User.findById(tenant.ownerId, 'fullName email lastLoginAt isActive'),
  ]);

  return {
    tenant: tenant.toJSON(),
    owner,
    stats: { uploadCount, reportCount, memberCount: tenant.members.length },
    subscription,
  };
};

// ── Suspend / activate / delete ─────────────────────────────────────

export const setTenantActive = async (tenantId: string, isActive: boolean, actorId: string) => {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw Object.assign(new Error('Tenant not found'), { statusCode: 404 });

  tenant.isActive = isActive;
  await tenant.save();
  await invalidateTenantCache(tenantId);
  await invalidatePlatformCaches();

  await recordAuditLog({
    tenantId, actorId, actorType: 'super_admin',
    action: isActive ? 'tenant.activated' : 'tenant.suspended',
    targetType: 'Tenant', targetId: tenantId,
    metadata: { name: tenant.name },
  });

  await createNotification({
    tenantId, userId: tenant.ownerId.toString(),
    type: isActive ? 'tenant.activated' : 'tenant.suspended',
    title: isActive ? 'Workspace reactivated' : 'Workspace suspended',
    message: isActive
      ? 'Your workspace has been reactivated by the platform administrator.'
      : 'Your workspace has been suspended by the platform administrator. Contact support for details.',
    link: '/settings',
  }).catch((err) => logger.warn('Failed to notify tenant owner of status change', { err }));

  logger.info(`Platform admin ${isActive ? 'activated' : 'suspended'} tenant ${tenantId}`);
  return tenant.toJSON();
};

export const deleteTenant = async (tenantId: string, actorId: string) => {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw Object.assign(new Error('Tenant not found'), { statusCode: 404 });

  await Promise.all([
    User.deleteMany({ tenantId }),
    Upload.deleteMany({ tenantId }),
    Report.deleteMany({ tenantId }),
    Subscription.deleteMany({ tenantId }),
    Invite.deleteMany({ tenantId }),
    ApiKey.deleteMany({ tenantId }),
  ]);
  await Tenant.deleteOne({ _id: tenantId });
  await invalidateTenantCache(tenantId);
  await invalidatePlatformCaches();

  // Written after the tenant doc is gone — AuditLog.tenantId here is purely
  // referential (FK-less by design) so the record survives as platform history.
  await recordAuditLog({
    tenantId, actorId, actorType: 'super_admin', action: 'tenant.deleted',
    targetType: 'Tenant', targetId: tenantId,
    metadata: { name: tenant.name },
  });

  logger.warn(`Platform admin deleted tenant ${tenantId} (${tenant.name}) and all associated data`);
};
