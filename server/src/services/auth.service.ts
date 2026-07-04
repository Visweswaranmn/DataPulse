import mongoose from 'mongoose';
import crypto   from 'crypto';
import User, { type IUserDocument } from '../models/User.model';
import Tenant, { generateSlug }    from '../models/Tenant.model';
import Subscription                 from '../models/Subscription.model';
import { signAccessToken, signRefreshToken, signMfaChallengeToken } from '../utils/jwt';
import type { UserRole }            from '../models/User.model';
import {
  sendWelcomeEmail, sendVerificationEmail, sendPasswordResetEmail, sendSecurityAlertEmail,
} from './email.service';
import { recordAuditLog } from './audit.service';
import logger from '../utils/logger';

// ── Types ─────────────────────────────────────────────────────────

export interface RegisterInput {
  fullName:    string;
  email:       string;
  companyName: string;
  password:    string;
}

export interface AuthTokens {
  accessToken:  string;
  refreshToken: string;
}

export interface SafeUser {
  id:        string;
  fullName:  string;
  email:     string;
  role:      UserRole;
  tenantId:  string;
  avatar:    string | null | undefined;
  isEmailVerified: boolean;
  isSuperAdmin: boolean;
}

// ── Helpers ───────────────────────────────────────────────────────

export const toSafeUser = (user: IUserDocument): SafeUser => ({
  id:              user._id.toString(),
  fullName:        user.fullName,
  email:           user.email,
  role:            user.role,
  tenantId:        user.tenantId.toString(),
  avatar:          user.avatar,
  isEmailVerified: user.isEmailVerified,
  isSuperAdmin:    user.isSuperAdmin,
});

/** Issue access + refresh tokens, optionally bound to a device session. */
export const issueSessionTokens = (user: SafeUser, sessionId?: string): AuthTokens => ({
  accessToken:  signAccessToken(user.id, user.tenantId, user.role, user.isSuperAdmin, sessionId),
  refreshToken: signRefreshToken(user.id, user.tenantId, user.role, user.isSuperAdmin, sessionId),
});

// ── Service methods ───────────────────────────────────────────────

export const registerUser = async (
  input: RegisterInput
): Promise<{ user: SafeUser }> => {
  const { fullName, email, companyName, password } = input;

  // Check if email already exists globally — pure existence check, never saved
  const existingUser = await User.findOne({ email: email.toLowerCase() }).lean();
  if (existingUser) throw Object.assign(new Error('Email is already registered'), { statusCode: 409 });

  // Ensure unique slug
  const baseSlug = generateSlug(companyName);
  let slug = baseSlug;
  let counter = 1;
  while (await Tenant.exists({ slug })) {
    slug = `${baseSlug}-${counter++}`;
  }

  // Sequential creates with manual cleanup on failure.
  // A proper transaction requires a MongoDB replica set; this pattern works
  // on standalone dev instances and is replaced by a transaction in production
  // once Atlas (which uses replica sets) is configured.
  let tenant: InstanceType<typeof Tenant> | null = null;
  let user:   InstanceType<typeof User>   | null = null;

  try {
    // 1. Create tenant with a placeholder ownerId (patched in step 3)
    tenant = new Tenant({
      name:    companyName,
      slug,
      ownerId: new mongoose.Types.ObjectId(),
      plan:    'free',
    });
    await tenant.save();

    // 2. Create owner user
    user = new User({ tenantId: tenant._id, fullName, email, password, role: 'admin' });
    await user.save();

    // 3. Patch tenant with real ownerId + first member
    tenant.ownerId = user._id;
    tenant.members.push({ userId: user._id, role: 'admin', joinedAt: new Date() });
    await tenant.save();

    // 4. Create free subscription
    await Subscription.create({
      tenantId:         tenant._id,
      plan:             'free',
      status:           'trialing',
      stripeCustomerId: `pending_${user._id.toString()}`,
      trialEndsAt:      new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    });

    // Fire welcome + verification emails. Both go through email.service.ts,
    // which swallows its own errors — a flaky SMTP provider must never fail
    // registration. Run them in parallel since neither depends on the other.
    const verificationToken = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = verificationToken;
    await user.save();

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    await Promise.all([
      sendWelcomeEmail({ to: user.email, fullName: user.fullName, tenantName: tenant.name }),
      sendVerificationEmail({
        to:        user.email,
        fullName:  user.fullName,
        verifyUrl: `${clientUrl}/verify-email?token=${verificationToken}`,
      }),
    ]);

    return { user: toSafeUser(user) };
  } catch (err) {
    // Best-effort cleanup so partial data doesn't linger
    if (user)   await User.deleteOne({ _id: user._id }).catch(() => null);
    if (tenant) await Tenant.deleteOne({ _id: tenant._id }).catch(() => null);
    throw err;
  }
};

export type LoginResult =
  | { mfaRequired: true;  mfaToken: string }
  | { mfaRequired: false; user: SafeUser };

export const loginUser = async (
  email: string,
  password: string
): Promise<LoginResult> => {
  // Explicitly select password (it's select:false on the model)
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw Object.assign(new Error('Invalid email or password'), { statusCode: 401 });
  }

  if (!user.isActive) {
    throw Object.assign(new Error('Account is deactivated'), { statusCode: 403 });
  }

  // 2FA gate — password was correct, but a valid TOTP/recovery code is still
  // required. Issue a short-lived challenge token instead of session tokens;
  // lastLoginAt is only stamped once the second factor is verified.
  if (user.mfaEnabled) {
    return { mfaRequired: true, mfaToken: signMfaChallengeToken(user._id) };
  }

  user.lastLoginAt = new Date();
  await user.save();

  // Tokens are issued by the controller after it creates the device session.
  return { mfaRequired: false, user: toSafeUser(user) };
};

/** Completes login after a 2FA challenge — call only once the second factor
 *  has been verified (see mfa.service.verifyLoginCode). */
export const completeMfaLogin = async (userId: string): Promise<{ user: SafeUser }> => {
  const user = await User.findById(userId);
  if (!user)          throw Object.assign(new Error('User not found'), { statusCode: 404 });
  if (!user.isActive) throw Object.assign(new Error('Account is deactivated'), { statusCode: 403 });

  user.lastLoginAt = new Date();
  await user.save();

  return { user: toSafeUser(user) };
};

export const refreshTokens = async (
  refreshToken: string
): Promise<{ user: SafeUser; tokens: AuthTokens }> => {
  const { verifyRefreshToken } = await import('../utils/jwt');
  const payload = verifyRefreshToken(refreshToken);

  if (payload.type !== 'refresh') {
    throw Object.assign(new Error('Invalid token type'), { statusCode: 401 });
  }

  // If this token is bound to a device session, refuse to refresh once that
  // session has been revoked (logged out from another device).
  if (payload.sessionId) {
    const { isSessionRevoked, touchSession } = await import('./session.service');
    if (await isSessionRevoked(payload.sessionId)) {
      throw Object.assign(new Error('This session was signed out — please log in again'), { statusCode: 401 });
    }
    touchSession(payload.sessionId);
  }

  const user = await User.findById(payload.userId);
  if (!user || !user.isActive) {
    throw Object.assign(new Error('User not found or deactivated'), { statusCode: 401 });
  }

  const safe   = toSafeUser(user);
  const tokens = issueSessionTokens(safe, payload.sessionId);
  return { user: safe, tokens };
};

export const getMe = async (userId: string): Promise<SafeUser> => {
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  return toSafeUser(user);
};

// ── Change password (logged-in user, knows current password) ──────

export const changePassword = async (
  userId:          string,
  currentPassword: string,
  newPassword:     string
): Promise<void> => {
  if (newPassword.length < 8) {
    throw Object.assign(new Error('New password must be at least 8 characters'), { statusCode: 400 });
  }

  const user = await User.findById(userId).select('+password');
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw Object.assign(new Error('Current password is incorrect'), { statusCode: 401 });
  }

  if (currentPassword === newPassword) {
    throw Object.assign(new Error('New password must be different from the current password'), { statusCode: 400 });
  }

  user.password = newPassword; // pre-save hook re-hashes it
  await user.save();

  // Security confirmation — never block the request on email.
  void sendSecurityAlertEmail({
    to:       user.email,
    fullName: user.fullName,
    event:    'Your password was changed',
    detail:   'If you did not make this change, reset your password and review your active sessions immediately.',
  });
  void recordAuditLog({ tenantId: user.tenantId.toString(), actorId: user._id.toString(), action: 'security.password_changed' });
};

// ── Password reset ──────────────────────────────────────────────────

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Always resolves silently, whether or not the email belongs to a real
 * account — this prevents the endpoint from being used to enumerate
 * registered emails.
 */
export const requestPasswordReset = async (email: string): Promise<void> => {
  // password is `select: false` on the schema — without +password here, the
  // loaded document has no password field, so the pre('validate') hook
  // (requires a password OR a linked OAuth provider) incorrectly rejects
  // the .save() below for every password-based user. Same root cause as
  // the createSuperAdmin.ts promote-user bug fixed earlier.
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    logger.info(`Password reset requested for unknown email: ${email}`);
    return;
  }

  const token = crypto.randomBytes(32).toString('hex');
  user.passwordResetToken     = token;
  user.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
  await user.save();

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
  await sendPasswordResetEmail({
    to:        user.email,
    fullName:  user.fullName,
    resetUrl:  `${clientUrl}/reset-password?token=${token}`,
    expiresAt: user.passwordResetExpiresAt,
  });
};

export const resetPassword = async (token: string, newPassword: string): Promise<void> => {
  if (newPassword.length < 8) {
    throw Object.assign(new Error('Password must be at least 8 characters'), { statusCode: 400 });
  }

  const user = await User.findOne({
    passwordResetToken:     token,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetToken +passwordResetExpiresAt');

  if (!user) {
    throw Object.assign(new Error('Invalid or expired reset token'), { statusCode: 400 });
  }

  user.password               = newPassword; // pre-save hook re-hashes it
  user.passwordResetToken     = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();

  void sendSecurityAlertEmail({
    to:       user.email,
    fullName: user.fullName,
    event:    'Your password was reset',
    detail:   'You can now sign in with your new password. If you did not request this, contact support immediately.',
  });
};

// ── Email verification ───────────────────────────────────────────────

export const verifyEmail = async (token: string): Promise<SafeUser> => {
  const user = await User.findOne({ emailVerificationToken: token }).select('+emailVerificationToken');
  if (!user) {
    throw Object.assign(new Error('Invalid or expired verification token'), { statusCode: 400 });
  }

  user.isEmailVerified         = true;
  user.emailVerificationToken  = undefined;
  await user.save();

  return toSafeUser(user);
};

export const resendVerificationEmail = async (userId: string): Promise<void> => {
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  if (user.isEmailVerified) {
    throw Object.assign(new Error('Email is already verified'), { statusCode: 409 });
  }

  const token = crypto.randomBytes(32).toString('hex');
  user.emailVerificationToken = token;
  await user.save();

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
  await sendVerificationEmail({
    to:        user.email,
    fullName:  user.fullName,
    verifyUrl: `${clientUrl}/verify-email?token=${token}`,
  });
};
