import type { Request, Response, NextFunction } from 'express';
import Subscription   from '../models/Subscription.model';
import { getPlanLimits } from '../config/stripe';
import { errorResponse } from '../utils/apiResponse';

/**
 * Blocks the request if the tenant has exceeded their plan's monthly upload quota.
 * Must run after attachTenant (needs req.tenant / req.user!.tenantId).
 */
export const requireUploadQuota = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  const tenantId = req.user!.tenantId;

  const sub = await Subscription.findOne({ tenantId });
  if (!sub) { next(); return; } // defensive — should always exist post-registration

  const limits = getPlanLimits(sub.plan);

  if (!sub.hasUploadsRemaining(limits.uploadsPerMonth)) {
    errorResponse(
      res,
      `Upload quota reached — the ${limits.name} plan allows ${limits.uploadsPerMonth} uploads/month. Upgrade your plan to continue.`,
      403
    );
    return;
  }

  next();
};

/**
 * Blocks new invites once the tenant's member count reaches their plan limit.
 * Must run after attachTenant.
 */
export const requireMemberQuota = async (
  req: Request, res: Response, next: NextFunction
): Promise<void> => {
  const tenant = req.tenant;

  const sub = await Subscription.findOne({ tenantId: tenant._id });
  const plan = sub?.plan ?? 'free';
  const limits = getPlanLimits(plan);

  if (limits.membersLimit !== Infinity && tenant.members.length >= limits.membersLimit) {
    errorResponse(
      res,
      `Member limit reached — the ${limits.name} plan allows ${limits.membersLimit} members. Upgrade your plan to invite more people.`,
      403
    );
    return;
  }

  next();
};

/** Increments the tenant's monthly upload counter — call after a successful upload. */
export const incrementUploadUsage = async (tenantId: string): Promise<void> => {
  const sub = await Subscription.findOne({ tenantId });
  if (!sub) return;

  const now       = new Date();
  const lastReset = new Date(sub.usage.lastResetAt);
  const isNewMonth = now.getFullYear() !== lastReset.getFullYear() || now.getMonth() !== lastReset.getMonth();

  if (isNewMonth) {
    sub.usage.uploadsThisMonth = 1;
    sub.usage.lastResetAt      = now;
  } else {
    sub.usage.uploadsThisMonth += 1;
  }
  await sub.save();
};
