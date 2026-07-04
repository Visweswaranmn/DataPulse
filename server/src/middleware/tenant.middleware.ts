import type { Request, Response, NextFunction } from 'express';
import type { ITenantDocument } from '../models/Tenant.model';
import Tenant from '../models/Tenant.model';
import { cache } from '../config/redis';
import { errorResponse } from '../utils/apiResponse';

// ── Extend Express Request ────────────────────────────────────────

declare global {
  namespace Express {
    interface Request {
      tenant: ITenantDocument;
    }
  }
}

const CACHE_TTL = 300; // 5 minutes

/**
 * Runs after authenticate middleware.
 * Loads the tenant from DB (Redis-cached) using req.user!.tenantId,
 * verifies it is active, and attaches it to req.tenant.
 *
 * Every downstream controller gets req.tenant for free — no extra DB
 * call needed, and cross-tenant access is structurally impossible
 * because tenantId always comes from the verified JWT, never from
 * user-supplied input.
 */
const attachTenant = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const tenantId = req.user?.tenantId;

  if (!tenantId) {
    errorResponse(res, 'Tenant context missing — authenticate first', 401);
    return;
  }

  try {
    // 1. Try Redis cache
    const cacheKey = `tenant:${tenantId}`;
    const cached   = await cache.get(cacheKey);

    if (cached) {
      // Rehydrate plain object back into a Mongoose document so methods work
      const doc = new Tenant(JSON.parse(cached));
      doc.isNew  = false;
      req.tenant = doc as ITenantDocument;
      return next();
    }

    // 2. Hit DB
    const tenant = await Tenant.findById(tenantId);

    if (!tenant) {
      errorResponse(res, 'Workspace not found', 404);
      return;
    }

    if (!tenant.isActive) {
      errorResponse(res, 'Workspace is deactivated', 403);
      return;
    }

    // 3. Cache the plain object (not the Mongoose document)
    await cache.set(cacheKey, JSON.stringify(tenant.toJSON()), CACHE_TTL);

    req.tenant = tenant;
    next();
  } catch {
    errorResponse(res, 'Failed to load workspace context', 500);
  }
};

/** Call this whenever tenant data changes so the next request re-fetches from DB */
export const invalidateTenantCache = async (tenantId: string): Promise<void> => {
  await cache.del(`tenant:${tenantId}`);
};

export default attachTenant;
