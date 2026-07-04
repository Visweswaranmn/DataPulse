import { Schema, model, Document, Types } from 'mongoose';

// ── Types ─────────────────────────────────────────────────────────

export type TenantPlan = 'free' | 'pro' | 'enterprise';

export interface ITenantMember {
  userId: Types.ObjectId;
  role: 'admin' | 'editor' | 'viewer';
  joinedAt: Date;
}

export interface ITenantSettings {
  allowPublicReports: boolean;
  defaultReportRetentionDays: number;
  timezone: string;
}

export interface ITenant {
  name: string;
  slug: string;           // URL-safe unique identifier e.g. "acme-corp"
  ownerId: Types.ObjectId;
  plan: TenantPlan;
  members: ITenantMember[];
  settings: ITenantSettings;
  logoUrl?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITenantDocument extends ITenant, Document {
  _id: Types.ObjectId;
  hasMember(userId: Types.ObjectId): boolean;
  getMemberRole(userId: Types.ObjectId): ITenantMember['role'] | null;
}

// ── Schema ────────────────────────────────────────────────────────

const tenantMemberSchema = new Schema<ITenantMember>(
  {
    userId:   { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role:     { type: String, enum: ['admin', 'editor', 'viewer'], required: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const tenantSettingsSchema = new Schema<ITenantSettings>(
  {
    allowPublicReports:          { type: Boolean, default: false },
    defaultReportRetentionDays:  { type: Number, default: 90 },
    timezone:                    { type: String, default: 'UTC' },
  },
  { _id: false }
);

const tenantSchema = new Schema<ITenantDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'],
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    plan: {
      type: String,
      enum: ['free', 'pro', 'enterprise'] satisfies TenantPlan[],
      default: 'free',
    },
    members: {
      type: [tenantMemberSchema],
      default: [],
    },
    settings: {
      type: tenantSettingsSchema,
      default: () => ({}),
    },
    logoUrl: {
      type: String,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: (_doc, ret: Record<string, unknown>) => { delete ret['__v']; return ret; } },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

// slug already has unique:true on the field definition — only index ownerId separately
tenantSchema.index({ ownerId: 1 });

// ── Virtuals ──────────────────────────────────────────────────────

tenantSchema.virtual('memberCount').get(function () {
  return this.members.length;
});

// ── Methods ───────────────────────────────────────────────────────

tenantSchema.methods.hasMember = function (userId: Types.ObjectId): boolean {
  return this.members.some(
    (m: ITenantMember) => m.userId.toString() === userId.toString()
  );
};

tenantSchema.methods.getMemberRole = function (
  userId: Types.ObjectId
): ITenantMember['role'] | null {
  const member = this.members.find(
    (m: ITenantMember) => m.userId.toString() === userId.toString()
  );
  return member ? member.role : null;
};

// ── Slug generator helper (used in service layer) ────────────────

export const generateSlug = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50);

const Tenant = model<ITenantDocument>('Tenant', tenantSchema);
export default Tenant;
