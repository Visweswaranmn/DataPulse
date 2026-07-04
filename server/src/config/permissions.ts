import type { UserRole } from '../models/User.model';

// ── Permission catalogue ──────────────────────────────────────────
// Every action in the system must map to one of these strings.
// Controllers/routes reference these constants — never raw strings.

export const PERMISSIONS = {
  // Workspace
  WORKSPACE_READ:        'workspace:read',
  WORKSPACE_UPDATE:      'workspace:update',
  WORKSPACE_DELETE:      'workspace:delete',

  // Members
  MEMBERS_READ:          'members:read',
  MEMBERS_INVITE:        'members:invite',
  MEMBERS_REMOVE:        'members:remove',
  MEMBERS_ROLE_UPDATE:   'members:role:update',

  // Invites
  INVITES_READ:          'invites:read',
  INVITES_MANAGE:        'invites:manage',

  // Uploads
  UPLOADS_READ:          'uploads:read',
  UPLOADS_CREATE:        'uploads:create',
  UPLOADS_DELETE:        'uploads:delete',

  // Reports / Analytics
  REPORTS_READ:          'reports:read',
  REPORTS_CREATE:        'reports:create',
  REPORTS_DELETE:        'reports:delete',

  // Billing
  BILLING_READ:          'billing:read',
  BILLING_MANAGE:        'billing:manage',

  // Admin panel
  ADMIN_ACCESS:          'admin:access',

  // API keys (programmatic access)
  API_KEYS_MANAGE:       'apikeys:manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

// ── Role → Permission matrix ──────────────────────────────────────
// Each role inherits the permissions listed below.
// viewer ⊂ editor ⊂ admin — this is enforced structurally, not by
// copying permissions; see ROLE_RANK in rbac.middleware.ts.

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  viewer: [
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.MEMBERS_READ,
    PERMISSIONS.INVITES_READ,
    PERMISSIONS.UPLOADS_READ,
    PERMISSIONS.REPORTS_READ,
    PERMISSIONS.BILLING_READ,
  ],

  editor: [
    // Inherits all viewer permissions
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.MEMBERS_READ,
    PERMISSIONS.INVITES_READ,
    PERMISSIONS.BILLING_READ,
    // Editor extras
    PERMISSIONS.UPLOADS_READ,
    PERMISSIONS.UPLOADS_CREATE,
    PERMISSIONS.UPLOADS_DELETE,
    PERMISSIONS.REPORTS_READ,
    PERMISSIONS.REPORTS_CREATE,
    PERMISSIONS.REPORTS_DELETE,
  ],

  admin: [
    // Full access — every permission
    ...Object.values(PERMISSIONS),
  ],
};

// Build a lookup set per role for O(1) checks
const ROLE_PERMISSION_SETS: Record<UserRole, Set<Permission>> = {
  viewer: new Set(ROLE_PERMISSIONS.viewer),
  editor: new Set(ROLE_PERMISSIONS.editor),
  admin:  new Set(ROLE_PERMISSIONS.admin),
};

export const roleHasPermission = (
  role: UserRole,
  permission: Permission
): boolean => ROLE_PERMISSION_SETS[role]?.has(permission) ?? false;

export { ROLE_PERMISSIONS, ROLE_PERMISSION_SETS };
