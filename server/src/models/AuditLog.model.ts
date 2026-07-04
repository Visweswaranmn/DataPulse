import { Schema, model, Document, Types } from 'mongoose';

// ── Types ─────────────────────────────────────────────────────────

export type AuditActorType = 'user' | 'super_admin' | 'system';

export const AUDIT_ACTIONS = [
  // Auth
  'auth.login',
  'auth.logout',
  'security.password_changed',
  'security.mfa_enabled',
  'security.mfa_disabled',
  // Members / invites
  'member.role_updated',
  'member.removed',
  'invite.sent',
  'invite.revoked',
  // Workspace / settings
  'workspace.updated',
  'workspace.deactivated',
  // Billing
  'billing.plan_changed',
  'billing.subscription_canceled',
  // Data
  'upload.created',
  'upload.deleted',
  'report.deleted',
  'report.exported',
  // API keys
  'apikey.created',
  'apikey.revoked',
  // Platform (super-admin)
  'tenant.suspended',
  'tenant.activated',
  'tenant.deleted',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface IAuditLog {
  tenantId:   Types.ObjectId;
  actorId?:   Types.ObjectId;   // null for system-initiated actions
  actorType:  AuditActorType;
  action:     AuditAction;
  targetType?: string;          // e.g. 'User', 'Upload', 'Report', 'Tenant'
  targetId?:   string;
  metadata?:   Record<string, unknown>;
  createdAt:  Date;
}

export interface IAuditLogDocument extends IAuditLog, Document {
  _id: Types.ObjectId;
}

// ── Schema ────────────────────────────────────────────────────────

const auditLogSchema = new Schema<IAuditLogDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorType: {
      type: String,
      enum: ['user', 'super_admin', 'system'] satisfies AuditActorType[],
      default: 'user',
    },
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true,
    },
    targetType: { type: String, default: null },
    targetId:   { type: String, default: null },
    metadata:   { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { transform: (_doc, ret: Record<string, unknown>) => { delete ret['__v']; return ret; } },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

auditLogSchema.index({ tenantId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1 });
// Audit trail auto-expires after 1 year — long enough for compliance review,
// short enough to keep the collection from growing unbounded.
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });

const AuditLog = model<IAuditLogDocument>('AuditLog', auditLogSchema);
export default AuditLog;
