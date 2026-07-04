import Tenant, {
  generateSlug,
  type ITenantDocument,
  type ITenantSettings,
} from '../models/Tenant.model';
import User    from '../models/User.model';
import Subscription from '../models/Subscription.model';
import { invalidateTenantCache } from '../middleware/tenant.middleware';
import { recordAuditLog } from './audit.service';

// ── Types ─────────────────────────────────────────────────────────

export interface UpdateTenantInput {
  name?:     string;
  logoUrl?:  string;
  settings?: Partial<ITenantSettings>;
}

// ── Helpers ───────────────────────────────────────────────────────

/** Shape returned to the client — no internal fields */
const toPublic = (tenant: ITenantDocument) => ({
  id:          tenant._id.toString(),
  name:        tenant.name,
  slug:        tenant.slug,
  plan:        tenant.plan,
  logoUrl:     tenant.logoUrl ?? null,
  settings:    tenant.settings,
  memberCount: tenant.members.length,
  members:     tenant.members.map(m => ({
    userId:   m.userId.toString(),
    role:     m.role,
    joinedAt: m.joinedAt,
  })),
  isActive:    tenant.isActive,
  createdAt:   tenant.createdAt,
  updatedAt:   tenant.updatedAt,
});

// ── Service methods ───────────────────────────────────────────────

/** Return the current tenant with member user details populated */
export const getTenantDetails = async (
  tenantId: string
): Promise<ReturnType<typeof toPublic> & { members: unknown[] }> => {
  const tenant = await Tenant.findById(tenantId).lean();
  if (!tenant) throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  // Populate member user info
  const userIds = tenant.members.map(m => m.userId);
  const users   = await User.find({ _id: { $in: userIds } })
    .select('fullName email avatar role')
    .lean();

  const userMap = new Map(users.map(u => [u._id.toString(), u]));

  const populatedMembers = tenant.members.map(m => ({
    userId:   m.userId.toString(),
    role:     m.role,
    joinedAt: m.joinedAt,
    user:     userMap.get(m.userId.toString()) ?? null,
  }));

  return {
    id:          tenant._id.toString(),
    name:        tenant.name,
    slug:        tenant.slug,
    plan:        tenant.plan,
    logoUrl:     tenant.logoUrl ?? null,
    settings:    tenant.settings,
    memberCount: tenant.members.length,
    members:     populatedMembers,
    isActive:    tenant.isActive,
    createdAt:   tenant.createdAt,
    updatedAt:   tenant.updatedAt,
  };
};

/** Update tenant name, logo, or settings — admin only */
export const updateTenant = async (
  tenantId: string,
  input: UpdateTenantInput,
  actorId: string
): Promise<ReturnType<typeof toPublic>> => {
  const { name, logoUrl, settings } = input;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  if (name && name.trim() !== tenant.name) {
    tenant.name = name.trim();

    // Re-generate slug only if name changed and new slug is available
    const newSlug = generateSlug(name.trim());
    const slugTaken = await Tenant.exists({ slug: newSlug, _id: { $ne: tenant._id } });
    if (!slugTaken) tenant.slug = newSlug;
  }

  if (logoUrl !== undefined) tenant.logoUrl = logoUrl;

  if (settings) {
    // Merge — don't replace the whole settings object
    if (settings.allowPublicReports  !== undefined) tenant.settings.allowPublicReports  = settings.allowPublicReports;
    if (settings.defaultReportRetentionDays !== undefined) tenant.settings.defaultReportRetentionDays = settings.defaultReportRetentionDays;
    if (settings.timezone            !== undefined) tenant.settings.timezone            = settings.timezone;
  }

  await tenant.save();
  await invalidateTenantCache(tenantId);

  await recordAuditLog({
    tenantId, actorId, action: 'workspace.updated',
    targetType: 'Tenant', targetId: tenantId,
    metadata: { name, logoUrl, settings },
  });

  return toPublic(tenant);
};

/** Soft-delete the tenant — marks isActive=false, does NOT hard-delete data */
export const deactivateTenant = async (
  tenantId: string,
  requestingUserId: string
): Promise<void> => {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  if (tenant.ownerId.toString() !== requestingUserId) {
    throw Object.assign(
      new Error('Only the workspace owner can delete the workspace'),
      { statusCode: 403 }
    );
  }

  tenant.isActive = false;
  await tenant.save();

  // Also deactivate all members and the subscription
  await User.updateMany({ tenantId }, { isActive: false });
  await Subscription.updateOne({ tenantId }, { status: 'canceled' });

  await invalidateTenantCache(tenantId);

  await recordAuditLog({
    tenantId, actorId: requestingUserId, action: 'workspace.deactivated',
    targetType: 'Tenant', targetId: tenantId,
  });
};

/** Get subscription info for the tenant */
export const getTenantSubscription = async (tenantId: string) => {
  const sub = await Subscription.findOne({ tenantId })
    .select('+stripeCustomerId +stripeSubscriptionId +stripePriceId')
    .lean();
  if (!sub) throw Object.assign(new Error('Subscription not found'), { statusCode: 404 });
  return sub;
};
