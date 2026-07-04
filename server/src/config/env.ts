import logger from '../utils/logger';
import { hasStripeKey } from './stripe';
import { isEmailConfigured } from '../services/email.service';

/**
 * Validate the environment at boot.
 *
 * REQUIRED vars fail fast in production (a missing JWT secret or DB URI is a
 * hard misconfiguration). In development they warn but let the process run so
 * local hacking isn't blocked.
 *
 * OPTIONAL vars back external providers that gracefully degrade (Redis → no-op
 * cache, Gemini → local analysis, Cloudinary → local disk, etc.) — a missing
 * one is a heads-up, not an error.
 */

interface Rule {
  key:      string;
  why:      string;
  minLen?:  number;
}

const REQUIRED: Rule[] = [
  { key: 'MONGODB_URI',        why: 'database connection' },
  { key: 'JWT_SECRET',         why: 'signing access tokens',  minLen: 16 },
  { key: 'JWT_REFRESH_SECRET', why: 'signing refresh tokens', minLen: 16 },
];

const OPTIONAL: Rule[] = [
  { key: 'REDIS_URL',            why: 'response caching (falls back to in-memory no-op)' },
  { key: 'GEMINI_API_KEY',       why: 'AI analysis (falls back to local statistical analysis)' },
  { key: 'CLOUDINARY_CLOUD_NAME',why: 'file storage (falls back to local uploads/ dir)' },
  { key: 'CLIENT_URL',           why: 'CORS origin (defaults to http://localhost:3000)' },
];

export const validateEnv = (): void => {
  const isProd = process.env.NODE_ENV === 'production';
  const problems: string[] = [];

  for (const rule of REQUIRED) {
    const val = process.env[rule.key];
    if (!val || !val.trim()) {
      problems.push(`  ✗ ${rule.key} is missing — required for ${rule.why}`);
    } else if (rule.minLen && val.length < rule.minLen) {
      problems.push(`  ✗ ${rule.key} is too short (min ${rule.minLen} chars) — required for ${rule.why}`);
    }
  }

  // Guard against shipping the JWT secrets as the placeholder from .env.example.
  if (isProd) {
    for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
      const v = process.env[key] ?? '';
      if (/change[-_ ]?me|secret|placeholder|your[-_ ]?/i.test(v)) {
        problems.push(`  ✗ ${key} looks like a placeholder — set a strong random value in production`);
      }
    }
  }

  if (problems.length) {
    const msg = `Environment validation failed:\n${problems.join('\n')}`;
    if (isProd) {
      logger.error(msg);
      throw new Error('Invalid environment configuration — aborting startup.');
    }
    logger.warn(`${msg}\n(continuing in development mode)`);
  }

  const missingOptional = OPTIONAL.filter(r => !process.env[r.key]);
  if (missingOptional.length) {
    logger.warn(
      `Optional services not configured (running in degraded/dev-fallback mode):\n` +
      missingOptional.map(r => `  • ${r.key} — ${r.why}`).join('\n')
    );
  }

  if (!problems.length) logger.info('Environment validation passed');

  // v1.0 ships as a portfolio/demo SaaS — Razorpay (payments) and a verified
  // email-sending domain are deliberately deferred, not missing by accident.
  // This is a loud, unambiguous startup log so anyone deploying this build
  // knows exactly what mode each integration is running in.
  const billingMode = hasStripeKey() ? 'LIVE (Stripe key configured)' : 'DEMO — mock mode, no real payments processed';
  const emailMode    = isEmailConfigured() ? 'LIVE (real provider configured)' : 'DEMO — dev fallback, emails will not reach real inboxes';
  logger.info(`Billing mode: ${billingMode}`);
  logger.info(`Email mode:   ${emailMode}`);
};
