import crypto from 'crypto';
import { authenticator } from 'otplib';
import qrcode from 'qrcode';
import User from '../models/User.model';
import { sendSecurityAlertEmail } from './email.service';
import { recordAuditLog } from './audit.service';
import logger from '../utils/logger';

// otplib defaults: 30s step, 6 digits. Allow ±1 step of clock drift.
authenticator.options = { window: 1 };

const ISSUER = 'DataPulse';
const RECOVERY_CODE_COUNT = 10;

// ── Recovery codes ────────────────────────────────────────────────
// Plaintext shown to the user exactly once; only sha256 hashes are stored,
// so a database leak never exposes usable codes.

const hashCode = (code: string): string =>
  crypto.createHash('sha256').update(code.replace(/[\s-]/g, '').toLowerCase()).digest('hex');

const generateRecoveryCodes = (): { plain: string[]; hashed: string[] } => {
  const plain: string[] = [];
  for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
    // 10 hex chars formatted xxxxx-xxxxx — readable, ~40 bits of entropy each.
    const raw = crypto.randomBytes(5).toString('hex'); // 10 chars
    plain.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return { plain, hashed: plain.map(hashCode) };
};

// ── Types ─────────────────────────────────────────────────────────

export interface MfaSetup {
  otpauthUrl: string;
  qrDataUrl:  string;
  secret:     string; // shown for manual entry when the QR can't be scanned
}

export interface MfaStatus {
  enabled:                 boolean;
  recoveryCodesRemaining:  number;
}

// ── Status ────────────────────────────────────────────────────────

export const getStatus = async (userId: string): Promise<MfaStatus> => {
  const user = await User.findById(userId).select('+mfaRecoveryCodes mfaEnabled');
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  return {
    enabled:                user.mfaEnabled,
    recoveryCodesRemaining: user.mfaRecoveryCodes?.length ?? 0,
  };
};

// ── Setup: generate a pending secret + QR ─────────────────────────

export const beginSetup = async (userId: string): Promise<MfaSetup> => {
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  if (user.mfaEnabled) {
    throw Object.assign(new Error('Two-factor authentication is already enabled'), { statusCode: 409 });
  }

  const secret     = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(user.email, ISSUER, secret);
  const qrDataUrl  = await qrcode.toDataURL(otpauthUrl);

  user.mfaPendingSecret = secret;
  await user.save();

  return { otpauthUrl, qrDataUrl, secret };
};

// ── Enable: verify a code against the pending secret, then persist ─

export const enable = async (
  userId: string,
  code:   string
): Promise<{ recoveryCodes: string[] }> => {
  const user = await User.findById(userId).select('+mfaPendingSecret');
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  if (user.mfaEnabled) {
    throw Object.assign(new Error('Two-factor authentication is already enabled'), { statusCode: 409 });
  }
  if (!user.mfaPendingSecret) {
    throw Object.assign(new Error('Start 2FA setup first'), { statusCode: 400 });
  }

  const valid = authenticator.verify({ token: code.trim(), secret: user.mfaPendingSecret });
  if (!valid) {
    throw Object.assign(new Error('Invalid verification code — check your authenticator app'), { statusCode: 400 });
  }

  const { plain, hashed } = generateRecoveryCodes();

  user.mfaSecret        = user.mfaPendingSecret;
  user.mfaPendingSecret = undefined;
  user.mfaEnabled       = true;
  user.mfaEnabledAt     = new Date();
  user.mfaRecoveryCodes = hashed;
  await user.save();

  logger.info(`2FA enabled for user ${userId}`);
  void sendSecurityAlertEmail({
    to:       user.email,
    fullName: user.fullName,
    event:    'Two-factor authentication was enabled',
    detail:   'Your account now requires a verification code at sign-in.',
  });
  void recordAuditLog({ tenantId: user.tenantId.toString(), actorId: user._id.toString(), action: 'security.mfa_enabled' });
  return { recoveryCodes: plain };
};

// ── Disable: require a valid TOTP or recovery code ────────────────

export const disable = async (userId: string, code: string): Promise<void> => {
  const user = await User.findById(userId).select('+mfaSecret +mfaRecoveryCodes');
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  if (!user.mfaEnabled) {
    throw Object.assign(new Error('Two-factor authentication is not enabled'), { statusCode: 400 });
  }

  const ok = verifyCodeAgainstUser(user, code);
  if (!ok) {
    throw Object.assign(new Error('Invalid code — 2FA was not disabled'), { statusCode: 400 });
  }

  user.mfaEnabled       = false;
  user.mfaSecret        = undefined;
  user.mfaPendingSecret = undefined;
  user.mfaRecoveryCodes = undefined;
  user.mfaEnabledAt     = undefined;
  await user.save();
  logger.info(`2FA disabled for user ${userId}`);
  void sendSecurityAlertEmail({
    to:       user.email,
    fullName: user.fullName,
    event:    'Two-factor authentication was disabled',
    detail:   'Your account no longer requires a verification code at sign-in. If this wasn\'t you, re-enable 2FA and reset your password.',
  });
  void recordAuditLog({ tenantId: user.tenantId.toString(), actorId: user._id.toString(), action: 'security.mfa_disabled' });
};

// ── Regenerate recovery codes (requires a valid current code) ─────

export const regenerateRecoveryCodes = async (
  userId: string,
  code:   string
): Promise<{ recoveryCodes: string[] }> => {
  const user = await User.findById(userId).select('+mfaSecret +mfaRecoveryCodes');
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  if (!user.mfaEnabled) {
    throw Object.assign(new Error('Two-factor authentication is not enabled'), { statusCode: 400 });
  }

  const ok = verifyCodeAgainstUser(user, code, false); // don't consume the code here
  if (!ok) {
    throw Object.assign(new Error('Invalid code — recovery codes were not regenerated'), { statusCode: 400 });
  }

  const { plain, hashed } = generateRecoveryCodes();
  user.mfaRecoveryCodes = hashed;
  await user.save();
  return { recoveryCodes: plain };
};

// ── Login verification (used by the auth login flow) ──────────────
// Consumes a recovery code if one is used (single-use).

export const verifyLoginCode = async (userId: string, code: string): Promise<boolean> => {
  const user = await User.findById(userId).select('+mfaSecret +mfaRecoveryCodes');
  if (!user || !user.mfaEnabled || !user.mfaSecret) return false;

  const result = verifyCodeAgainstUser(user, code, true);
  if (result === 'recovery-consumed') {
    await user.save(); // persist the consumed recovery code
    return true;
  }
  return result === true;
};

// ── Shared code check ─────────────────────────────────────────────
// Returns true (TOTP), 'recovery-consumed' (a recovery code matched and was
// removed from the in-memory doc — caller must save), or false.

function verifyCodeAgainstUser(
  user: { mfaSecret?: string; mfaRecoveryCodes?: string[] },
  code: string,
  consumeRecovery = true
): boolean | 'recovery-consumed' {
  const cleaned = code.trim();

  if (user.mfaSecret && authenticator.verify({ token: cleaned.replace(/\s/g, ''), secret: user.mfaSecret })) {
    return true;
  }

  // Fall back to recovery codes
  if (user.mfaRecoveryCodes?.length) {
    const hash = hashCode(cleaned);
    const idx  = user.mfaRecoveryCodes.indexOf(hash);
    if (idx !== -1) {
      if (consumeRecovery) {
        user.mfaRecoveryCodes.splice(idx, 1);
        return 'recovery-consumed';
      }
      return true;
    }
  }

  return false;
}
