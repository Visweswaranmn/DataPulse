import { Schema, model, Document, Types } from 'mongoose';
import bcrypt from 'bcryptjs';

// ── Types ─────────────────────────────────────────────────────────

export type UserRole = 'admin' | 'editor' | 'viewer';

export type OAuthProviderName = 'google' | 'github' | 'microsoft';

export interface IOAuthAccount {
  provider:   OAuthProviderName;
  providerId: string;        // stable ID from the provider (sub/id) — never the email
  email?:     string;        // email reported by the provider at link time (may differ from account email)
  avatarUrl?: string;
  connectedAt: Date;
}

export interface IUser {
  tenantId: Types.ObjectId;
  fullName: string;
  email: string;
  password?: string;         // optional — OAuth-only accounts have no local password
  role: UserRole;
  avatar?: string;
  oauthAccounts: IOAuthAccount[];
  isActive: boolean;
  isEmailVerified: boolean;
  isSuperAdmin: boolean;
  // ── Two-factor authentication (TOTP) ──
  mfaEnabled: boolean;
  mfaSecret?: string;            // confirmed base32 TOTP secret (select:false)
  mfaPendingSecret?: string;    // secret during setup, before first verification (select:false)
  mfaRecoveryCodes?: string[];  // sha256 hashes of single-use recovery codes (select:false)
  mfaEnabledAt?: Date;
  emailVerificationToken?: string;
  passwordResetToken?: string;
  passwordResetExpiresAt?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserDocument extends IUser, Document {
  _id: Types.ObjectId;
  comparePassword(candidate: string): Promise<boolean>;
  hasOAuthProvider(provider: OAuthProviderName): boolean;
}

// ── Sub-schemas ───────────────────────────────────────────────────

const oauthAccountSchema = new Schema<IOAuthAccount>(
  {
    provider:    { type: String, enum: ['google', 'github', 'microsoft'] satisfies OAuthProviderName[], required: true },
    providerId:  { type: String, required: true },
    email:       { type: String, default: null },
    avatarUrl:   { type: String, default: null },
    connectedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// ── Schema ────────────────────────────────────────────────────────

const userSchema = new Schema<IUserDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    password: {
      type: String,
      // Not required — OAuth-only accounts (Google/GitHub) never set one.
      // Enforced instead by the pre-validate hook below: a user must have
      // either a password or at least one linked OAuth provider.
      minlength: 8,
      select: false, // never returned in queries by default
    },
    role: {
      type: String,
      enum: ['admin', 'editor', 'viewer'] satisfies UserRole[],
      default: 'viewer',
    },
    avatar: {
      type: String,
      default: null,
    },
    oauthAccounts: {
      type: [oauthAccountSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isSuperAdmin: {
      type: Boolean,
      default: false,
      index: true,
    },
    mfaEnabled:       { type: Boolean, default: false },
    mfaSecret:        { type: String, select: false, default: null },
    mfaPendingSecret: { type: String, select: false, default: null },
    mfaRecoveryCodes: { type: [String], select: false, default: undefined },
    mfaEnabledAt:     { type: Date, default: null },
    emailVerificationToken: {
      type: String,
      select: false,
    },
    passwordResetToken: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret['password'];
        delete ret['mfaSecret'];
        delete ret['mfaPendingSecret'];
        delete ret['mfaRecoveryCodes'];
        delete ret['__v'];
        return ret;
      },
    },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

// Unique email per tenant — two different tenants can have the same email
userSchema.index({ tenantId: 1, email: 1 }, { unique: true });
userSchema.index({ email: 1 });
userSchema.index({ 'oauthAccounts.provider': 1, 'oauthAccounts.providerId': 1 });

// ── Hooks ─────────────────────────────────────────────────────────

// Hash password before saving (only runs when a password is actually set)
userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// A user must be able to authenticate somehow — either a local password or
// at least one linked OAuth provider. Without this, a bug in either signup
// path could silently create an unreachable account.
//
// password is `select: false`, so most `User.findOne/findById(...).save()`
// call sites across the codebase never have it loaded — `this.password`
// reads as undefined not because it's actually unset, but because it was
// never fetched. Without the isSelected() guard, EVERY .save() on such a
// document (updating lastLoginAt, a token field, an MFA secret, anything)
// would incorrectly fail this check for any password-based user, since
// Mongoose re-runs pre('validate') on every save regardless of which field
// changed. Confirmed as a live bug in requestPasswordReset, completeMfaLogin
// (every 2FA login), resendVerificationEmail, and mfa.service.beginSetup
// (2FA setup) before this fix — only skip the check when we can't actually
// see the field, rather than treating "not fetched" as "not set".
userSchema.pre('validate', function (next) {
  if (this.isSelected('password') && !this.password && this.oauthAccounts.length === 0) {
    next(new Error('User must have either a password or a linked OAuth provider'));
    return;
  }
  next();
});

// ── Methods ───────────────────────────────────────────────────────

userSchema.methods.comparePassword = async function (
  candidate: string
): Promise<boolean> {
  if (!this.password) return false; // OAuth-only account — no local password to check
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.hasOAuthProvider = function (provider: OAuthProviderName): boolean {
  return this.oauthAccounts.some((a: IOAuthAccount) => a.provider === provider);
};

const User = model<IUserDocument>('User', userSchema);
export default User;
