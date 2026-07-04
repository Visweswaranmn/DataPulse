import { Schema, model, Document, Types } from 'mongoose';
import type { TenantPlan } from './Tenant.model';

// ── Types ─────────────────────────────────────────────────────────

export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'unpaid'
  | 'incomplete';

export interface ISubscriptionUsage {
  uploadsThisMonth: number;
  lastResetAt:      Date;
}

export interface ISubscription {
  tenantId:                Types.ObjectId;
  plan:                    TenantPlan;
  status:                  SubscriptionStatus;
  stripeCustomerId:        string;
  stripeSubscriptionId?:   string;
  stripePriceId?:          string;
  stripeCurrentPeriodEnd?: Date;
  cancelAtPeriodEnd:       boolean;
  trialEndsAt?:            Date;
  usage:                   ISubscriptionUsage;
  createdAt:               Date;
  updatedAt:               Date;
}

export interface ISubscriptionDocument extends ISubscription, Document {
  _id: Types.ObjectId;
  isActive(): boolean;
  hasUploadsRemaining(limit: number): boolean;
}

// ── Schema ────────────────────────────────────────────────────────

const usageSchema = new Schema<ISubscriptionUsage>(
  {
    uploadsThisMonth: { type: Number, default: 0 },
    lastResetAt:      { type: Date, default: Date.now },
  },
  { _id: false }
);

const subscriptionSchema = new Schema<ISubscriptionDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      unique: true,     // One subscription document per tenant
      index: true,
    },
    plan: {
      type: String,
      enum: ['free', 'pro', 'enterprise'] satisfies TenantPlan[],
      default: 'free',
    },
    status: {
      type: String,
      enum: ['active', 'trialing', 'past_due', 'canceled', 'unpaid', 'incomplete'] satisfies SubscriptionStatus[],
      default: 'trialing',
    },
    stripeCustomerId: {
      type: String,
      required: true,
      select: false,    // Only expose when explicitly requested
    },
    stripeSubscriptionId: {
      type: String,
      default: null,
      select: false,
    },
    stripePriceId: {
      type: String,
      default: null,
      select: false,
    },
    stripeCurrentPeriodEnd: {
      type: Date,
      default: null,
    },
    cancelAtPeriodEnd: {
      type: Boolean,
      default: false,
    },
    trialEndsAt: {
      type: Date,
      default: null,
    },
    usage: {
      type: usageSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret['__v'];
        delete ret['stripeCustomerId'];
        delete ret['stripeSubscriptionId'];
        delete ret['stripePriceId'];
        return ret;
      },
    },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

subscriptionSchema.index({ stripeCustomerId: 1 });
subscriptionSchema.index({ status: 1 });

// ── Methods ───────────────────────────────────────────────────────

subscriptionSchema.methods.isActive = function (): boolean {
  return this.status === 'active' || this.status === 'trialing';
};

subscriptionSchema.methods.hasUploadsRemaining = function (limit: number): boolean {
  if (limit === Infinity) return true;
  // Reset monthly counter if the calendar month has rolled over
  const now = new Date();
  const lastReset = new Date(this.usage.lastResetAt);
  const isNewMonth =
    now.getFullYear() !== lastReset.getFullYear() ||
    now.getMonth() !== lastReset.getMonth();

  if (isNewMonth) return true;
  return this.usage.uploadsThisMonth < limit;
};

const Subscription = model<ISubscriptionDocument>('Subscription', subscriptionSchema);
export default Subscription;
