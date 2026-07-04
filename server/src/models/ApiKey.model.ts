import { Schema, model, Document, Types } from 'mongoose';

// ── Scopes ────────────────────────────────────────────────────────
// Granular permissions a key may hold. A key can only ever do a subset of
// what its owner's role allows — scopes further narrow that surface.

export const API_KEY_SCOPES = [
  'analytics:read',
  'analytics:write',
  'uploads:read',
  'uploads:write',
  'reports:read',
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

// ── Types ─────────────────────────────────────────────────────────

export interface IApiKey {
  tenantId:    Types.ObjectId;
  createdBy:   Types.ObjectId;
  name:        string;          // user-facing label, e.g. "CI pipeline"
  keyHash:     string;          // SHA-256 hash of the raw key — raw key is shown ONCE at creation
  keyPrefix:   string;          // first 12 chars of the raw key, shown in lists for identification
  scopes:      ApiKeyScope[];
  expiresAt?:  Date | null;     // null = never expires
  rateLimitPerMin: number;      // per-key request ceiling (0 = unlimited)
  usageCount:  number;
  lastUsedAt?: Date;
  rotatedAt?:  Date;
  revoked:     boolean;
  revokedAt?:  Date;
  createdAt:   Date;
  updatedAt:   Date;
}

export interface IApiKeyDocument extends IApiKey, Document {
  _id: Types.ObjectId;
}

// ── Schema ────────────────────────────────────────────────────────

const apiKeySchema = new Schema<IApiKeyDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    keyHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    keyPrefix: {
      type: String,
      required: true,
    },
    scopes: {
      type: [String],
      enum: API_KEY_SCOPES,
      default: () => [...API_KEY_SCOPES],   // full scope by default
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    rateLimitPerMin: {
      type: Number,
      default: 60,
      min: 0,
    },
    usageCount: {
      type: Number,
      default: 0,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    rotatedAt: {
      type: Date,
      default: null,
    },
    revoked: {
      type: Boolean,
      default: false,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => { delete ret['__v']; delete ret['keyHash']; return ret; },
    },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

apiKeySchema.index({ tenantId: 1, revoked: 1 });
// keyHash already has unique:true on the field definition

const ApiKey = model<IApiKeyDocument>('ApiKey', apiKeySchema);
export default ApiKey;
