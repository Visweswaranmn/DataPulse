import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { errorResponse } from '../utils/apiResponse';
import type { UserRole } from '../models/User.model';
import { roleHasPermission, type Permission } from '../config/permissions';

// ── Role hierarchy ────────────────────────────────────────────────

export const ROLE_RANK: Record<UserRole, number> = {
  admin:  3,
  editor: 2,
  viewer: 1,
};

// ── requireRole ───────────────────────────────────────────────────
// Allows access when the user's rank >= the minimum rank in the list.
// requireRole('editor') → admits admin + editor, blocks viewer.
// requireRole('admin')  → admits admin only.

const requireRole =
  (...roles: UserRole[]): RequestHandler =>
  (req: Request, res: Response, next: NextFunction): void => {
    const userRole = req.user?.role as UserRole | undefined;

    if (!userRole) {
      errorResponse(res, 'Authentication required', 401);
      return;
    }

    const minRequired = Math.min(...roles.map(r => ROLE_RANK[r]));

    if (ROLE_RANK[userRole] >= minRequired) {
      next();
      return;
    }

    errorResponse(res, `Access denied — requires: ${roles.join(' or ')}`, 403);
  };

// ── requirePermission ─────────────────────────────────────────────
// Fine-grained check against the permissions matrix in permissions.ts.
// Use this when a route's access rule doesn't map cleanly to a single role.
// e.g. requirePermission(PERMISSIONS.REPORTS_CREATE)

export const requirePermission =
  (permission: Permission): RequestHandler =>
  (req: Request, res: Response, next: NextFunction): void => {
    const userRole = req.user?.role as UserRole | undefined;

    if (!userRole) {
      errorResponse(res, 'Authentication required', 401);
      return;
    }

    if (roleHasPermission(userRole, permission)) {
      next();
      return;
    }

    errorResponse(res, `Access denied — missing permission: ${permission}`, 403);
  };

// ── requireAny ───────────────────────────────────────────────────
// Passes if the user holds AT LEAST ONE of the listed permissions.

export const requireAny =
  (...permissions: Permission[]): RequestHandler =>
  (req: Request, res: Response, next: NextFunction): void => {
    const userRole = req.user?.role as UserRole | undefined;

    if (!userRole) {
      errorResponse(res, 'Authentication required', 401);
      return;
    }

    const hasAny = permissions.some(p => roleHasPermission(userRole, p));

    if (hasAny) {
      next();
      return;
    }

    errorResponse(res, `Access denied — requires one of: ${permissions.join(', ')}`, 403);
  };

// ── requireAll ────────────────────────────────────────────────────
// Passes only if the user holds ALL listed permissions.

export const requireAll =
  (...permissions: Permission[]): RequestHandler =>
  (req: Request, res: Response, next: NextFunction): void => {
    const userRole = req.user?.role as UserRole | undefined;

    if (!userRole) {
      errorResponse(res, 'Authentication required', 401);
      return;
    }

    const missing = permissions.filter(p => !roleHasPermission(userRole, p));

    if (missing.length === 0) {
      next();
      return;
    }

    errorResponse(res, `Access denied — missing permissions: ${missing.join(', ')}`, 403);
  };

// ── requireScope ──────────────────────────────────────────────────
// Enforces an API-key scope. No-op for interactive JWT sessions (which are
// governed by RBAC) — only requests authenticated with an API key carry
// `apiKeyScopes`, and those must include the required scope.

export const requireScope =
  (scope: string): RequestHandler =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (!req.apiKeyScopes) { next(); return; } // JWT session — RBAC applies instead
    if (req.apiKeyScopes.includes(scope)) { next(); return; }
    errorResponse(res, `API key is missing the required scope: ${scope}`, 403);
  };

// ── requireSelfOrAdmin ────────────────────────────────────────────
// Lets a user access their own resource, or an admin access anyone's.
// Usage: router.get('/users/:userId', authenticate, requireSelfOrAdmin('userId'))

export const requireSelfOrAdmin =
  (paramName = 'userId'): RequestHandler =>
  (req: Request, res: Response, next: NextFunction): void => {
    const userRole   = req.user?.role as UserRole | undefined;
    const userId     = req.user?.userId;
    const targetId   = req.params[paramName];

    if (!userRole || !userId) {
      errorResponse(res, 'Authentication required', 401);
      return;
    }

    if (userRole === 'admin' || userId === targetId) {
      next();
      return;
    }

    errorResponse(res, 'Access denied — you can only access your own resource', 403);
  };

// ── requireSuperAdmin ─────────────────────────────────────────────
// Platform-level gate, orthogonal to tenant RBAC. Only the `isSuperAdmin`
// flag on the User document (carried in the JWT) admits access — a tenant
// `admin` role does NOT imply platform access, and vice versa. Routes
// guarded by this never run attachTenant, since the platform admin operates
// across tenants rather than inside one.

export const requireSuperAdmin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    errorResponse(res, 'Authentication required', 401);
    return;
  }

  if (!req.user!.isSuperAdmin) {
    errorResponse(res, 'Access denied — platform admin only', 403);
    return;
  }

  next();
};

export default requireRole;
