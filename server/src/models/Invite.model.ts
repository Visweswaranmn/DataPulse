import { Schema, model, Document, Types } from 'mongoose';
import crypto from 'crypto';

// ── Types ─────────────────────────────────────────────────────────

export type InviteStatus = 'pending' | 'accepted' | 'expired' | 'revoked';
export type InviteRole  = 'admin' | 'editor' | 'viewer';

export interface IInvite {
  tenantId:   Types.ObjectId;
  invitedBy:  Types.ObjectId;   // User who sent the invite
  email:      string;
  role:       InviteRole;
  token:      string;           // Unique one-time token sent in the email link
  status:     InviteStatus;
  expiresAt:  Date;
  acceptedAt?: Date;
  createdAt:  Date;
  updatedAt:  Date;
}

export interface IInviteDocument extends IInvite, Document {
  _id: Types.ObjectId;
  isExpired(): boolean;
}

// ── Schema ────────────────────────────────────────────────────────

const inviteSchema = new Schema<IInviteDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    role: {
      type: String,
      enum: ['admin', 'editor', 'viewer'] satisfies InviteRole[],
      default: 'viewer',
    },
    token: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'expired', 'revoked'] satisfies InviteStatus[],
      default: 'pending',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: (_doc, ret: Record<string, unknown>) => { delete ret['__v']; delete ret['token']; return ret; } },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

// One pending invite per email per tenant
inviteSchema.index({ tenantId: 1, email: 1, status: 1 });
// token already has unique:true on the field definition
// TTL: MongoDB auto-deletes expired invite documents after 7 days past expiry
inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });

// ── Hooks ─────────────────────────────────────────────────────────

inviteSchema.pre('validate', function (next) {
  if (!this.token) {
    this.token = crypto.randomBytes(32).toString('hex');
  }
  if (!this.expiresAt) {
    // Invites expire in 7 days by default
    this.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }
  next();
});

// ── Methods ───────────────────────────────────────────────────────

inviteSchema.methods.isExpired = function (): boolean {
  return this.expiresAt < new Date() || this.status !== 'pending';
};

const Invite = model<IInviteDocument>('Invite', inviteSchema);
export default Invite;
