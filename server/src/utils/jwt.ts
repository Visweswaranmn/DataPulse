import jwt from 'jsonwebtoken';
import type { Types } from 'mongoose';
import type { UserRole } from '../models/User.model';

// ── Token payload shape ───────────────────────────────────────────

export interface JwtPayload {
  userId:   string;
  tenantId: string;
  role:     UserRole;
  type:     'access' | 'refresh';
  isSuperAdmin?: boolean;
  /** Device-session id (Session._id). Optional for backward compatibility with
   *  tokens issued before session tracking existed. */
  sessionId?: string;
}

// ── Helpers ───────────────────────────────────────────────────────

const accessSecret  = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not set');
  return s;
};

const refreshSecret = () => {
  const s = process.env.JWT_REFRESH_SECRET;
  if (!s) throw new Error('JWT_REFRESH_SECRET is not set');
  return s;
};

export const signAccessToken = (
  userId: Types.ObjectId | string,
  tenantId: Types.ObjectId | string,
  role: UserRole,
  isSuperAdmin = false,
  sessionId?: string
): string =>
  jwt.sign(
    { userId: userId.toString(), tenantId: tenantId.toString(), role, type: 'access', isSuperAdmin, ...(sessionId && { sessionId }) } satisfies JwtPayload,
    accessSecret(),
    { expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as jwt.SignOptions['expiresIn'] }
  );

export const signRefreshToken = (
  userId: Types.ObjectId | string,
  tenantId: Types.ObjectId | string,
  role: UserRole,
  isSuperAdmin = false,
  sessionId?: string
): string =>
  jwt.sign(
    { userId: userId.toString(), tenantId: tenantId.toString(), role, type: 'refresh', isSuperAdmin, ...(sessionId && { sessionId }) } satisfies JwtPayload,
    refreshSecret(),
    { expiresIn: (process.env.JWT_REFRESH_EXPIRES_IN || '30d') as jwt.SignOptions['expiresIn'] }
  );

// Every token this app issues is signed with a plain string secret (HS256),
// never an asymmetric keypair — so the classic RS256/HS256 "algorithm
// confusion" attack (using a public key as an HMAC secret) doesn't apply
// here. Pinning `algorithms` explicitly is still correct defense-in-depth:
// it removes any reliance on jsonwebtoken's default behavior and makes the
// accepted algorithm an explicit contract rather an implicit one.
const VERIFY_OPTIONS: jwt.VerifyOptions = { algorithms: ['HS256'] };

export const verifyAccessToken = (token: string): JwtPayload =>
  jwt.verify(token, accessSecret(), VERIFY_OPTIONS) as JwtPayload;

export const verifyRefreshToken = (token: string): JwtPayload =>
  jwt.verify(token, refreshSecret(), VERIFY_OPTIONS) as JwtPayload;

// ── MFA challenge token ───────────────────────────────────────────
// Issued after a correct password when 2FA is enabled, exchanged for real
// tokens only once a valid TOTP/recovery code is presented. Short-lived and
// deliberately carries no role/tenant claims — it cannot authorize anything.

export interface MfaChallengePayload {
  userId: string;
  type:   'mfa';
}

export const signMfaChallengeToken = (userId: Types.ObjectId | string): string =>
  jwt.sign(
    { userId: userId.toString(), type: 'mfa' } satisfies MfaChallengePayload,
    accessSecret(),
    { expiresIn: '5m' }
  );

export const verifyMfaChallengeToken = (token: string): MfaChallengePayload => {
  const payload = jwt.verify(token, accessSecret(), VERIFY_OPTIONS) as MfaChallengePayload;
  if (payload.type !== 'mfa') {
    throw Object.assign(new Error('Invalid MFA challenge token'), { statusCode: 401 });
  }
  return payload;
};
