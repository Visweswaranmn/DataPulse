import crypto from 'crypto';
import ApiKey, {
  type IApiKeyDocument, type ApiKeyScope, API_KEY_SCOPES,
} from '../models/ApiKey.model';
import { recordAuditLog } from './audit.service';
import { cache } from '../config/redis';

// ── Key format: dp_live_<40 hex chars> ─────────────────────────────
// Prefix makes keys self-identifying in logs/UIs (similar to Stripe's sk_live_,
// GitHub's ghp_, etc). Only the SHA-256 hash is ever persisted — the raw key
// is shown to the user exactly once, at creation time.

const KEY_PREFIX = 'dp_live_';

const hashKey = (rawKey: string): string =>
  crypto.createHash('sha256').update(rawKey).digest('hex');

const generateRawKey = (): string =>
  `${KEY_PREFIX}${crypto.randomBytes(24).toString('hex')}`;

// ── Service methods ───────────────────────────────────────────────

export interface CreateApiKeyOptions {
  name:            string;
  scopes?:         ApiKeyScope[];
  expiresInDays?:  number | null;   // null / undefined = never expires
  rateLimitPerMin?: number;
}

export interface CreateApiKeyResult {
  id:        string;
  name:      string;
  rawKey:    string;     // only ever returned here — not retrievable again
  keyPrefix: string;
  scopes:    ApiKeyScope[];
  expiresAt: Date | null;
  createdAt: Date;
}

/** Keep only recognised scopes; default to the full set when none are given. */
const sanitizeScopes = (scopes?: ApiKeyScope[]): ApiKeyScope[] => {
  if (!scopes || scopes.length === 0) return [...API_KEY_SCOPES];
  const valid = scopes.filter((s): s is ApiKeyScope => (API_KEY_SCOPES as readonly string[]).includes(s));
  return valid.length ? Array.from(new Set(valid)) : [...API_KEY_SCOPES];
};

const expiryFromDays = (days?: number | null): Date | null =>
  days && days > 0 ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;

export const createApiKey = async (
  tenantId: string,
  userId:   string,
  opts:     CreateApiKeyOptions
): Promise<CreateApiKeyResult> => {
  const rawKey = generateRawKey();

  const doc = await ApiKey.create({
    tenantId,
    createdBy:       userId,
    name:            opts.name.trim(),
    keyHash:         hashKey(rawKey),
    keyPrefix:       rawKey.slice(0, 12),
    scopes:          sanitizeScopes(opts.scopes),
    expiresAt:       expiryFromDays(opts.expiresInDays),
    rateLimitPerMin: opts.rateLimitPerMin ?? 60,
  });

  void recordAuditLog({
    tenantId, actorId: userId, action: 'apikey.created',
    targetType: 'ApiKey', targetId: doc._id.toString(),
    metadata: { name: doc.name, scopes: doc.scopes, expiresAt: doc.expiresAt },
  });

  return {
    id:        doc._id.toString(),
    name:      doc.name,
    rawKey,
    keyPrefix: doc.keyPrefix,
    scopes:    doc.scopes,
    expiresAt: doc.expiresAt ?? null,
    createdAt: doc.createdAt,
  };
};

/** Rotate a key's secret in place — same id/name/scopes/expiry, brand-new raw
 *  key. The old secret stops working immediately. */
export const rotateApiKey = async (
  keyId:    string,
  tenantId: string,
  actorId:  string
): Promise<CreateApiKeyResult> => {
  const key = await ApiKey.findOne({ _id: keyId, tenantId });
  if (!key) throw Object.assign(new Error('API key not found'), { statusCode: 404 });
  if (key.revoked) throw Object.assign(new Error('Cannot rotate a revoked key'), { statusCode: 409 });

  const rawKey = generateRawKey();
  key.keyHash    = hashKey(rawKey);
  key.keyPrefix  = rawKey.slice(0, 12);
  key.rotatedAt  = new Date();
  key.usageCount = 0;
  key.lastUsedAt = null as unknown as undefined;
  await key.save();

  void recordAuditLog({
    tenantId, actorId, action: 'apikey.created',
    targetType: 'ApiKey', targetId: keyId, metadata: { name: key.name, rotated: true },
  });

  return {
    id:        key._id.toString(),
    name:      key.name,
    rawKey,
    keyPrefix: key.keyPrefix,
    scopes:    key.scopes,
    expiresAt: key.expiresAt ?? null,
    createdAt: key.createdAt,
  };
};

export const listApiKeys = async (tenantId: string) =>
  ApiKey.find({ tenantId })
    .sort({ createdAt: -1 })
    .populate('createdBy', 'fullName email')
    .lean();

export const revokeApiKey = async (keyId: string, tenantId: string, actorId?: string): Promise<void> => {
  const key = await ApiKey.findOne({ _id: keyId, tenantId });
  if (!key) throw Object.assign(new Error('API key not found'), { statusCode: 404 });
  if (key.revoked) throw Object.assign(new Error('API key is already revoked'), { statusCode: 409 });

  key.revoked   = true;
  key.revokedAt = new Date();
  await key.save();

  void recordAuditLog({
    tenantId, actorId: actorId ?? null, action: 'apikey.revoked',
    targetType: 'ApiKey', targetId: keyId, metadata: { name: key.name },
  });
};

/**
 * Resolves a raw API key (from an Authorization header) to its tenant/owning
 * user context, for use by apiKeyAuth middleware. Returns null if invalid,
 * unknown, revoked, or expired. Updates lastUsedAt + usageCount on success
 * (fire-and-forget).
 */
export const resolveApiKey = async (rawKey: string): Promise<IApiKeyDocument | null> => {
  if (!rawKey.startsWith(KEY_PREFIX)) return null;

  const key = await ApiKey.findOne({ keyHash: hashKey(rawKey), revoked: false })
    .select('+keyHash');
  if (!key) return null;

  // Expired keys resolve to null — same as revoked, from the caller's view.
  if (key.expiresAt && key.expiresAt.getTime() < Date.now()) return null;

  key.lastUsedAt = new Date();
  key.usageCount = (key.usageCount ?? 0) + 1;
  void key.save(); // don't block the request on this write

  return key;
};

/**
 * Per-key sliding-minute rate limit, backed by Redis (`cache`). Returns
 * whether the request is allowed plus the remaining budget. Degrades to
 * "always allowed" when Redis is unavailable (dev no-op) — consistent with the
 * app's dev-fallback convention. limitPerMin = 0 means unlimited.
 */
export const checkApiKeyRateLimit = async (
  keyId:       string,
  limitPerMin: number
): Promise<{ allowed: boolean; remaining: number; limit: number }> => {
  if (!limitPerMin || limitPerMin <= 0) return { allowed: true, remaining: Infinity, limit: 0 };

  const windowKey = `ratelimit:apikey:${keyId}:${Math.floor(Date.now() / 60000)}`;
  const raw = await cache.get(windowKey);
  const count = raw ? parseInt(raw, 10) || 0 : 0;

  if (count >= limitPerMin) return { allowed: false, remaining: 0, limit: limitPerMin };

  // Increment with a 65s TTL so the window key self-expires.
  await cache.set(windowKey, String(count + 1), 65);
  return { allowed: true, remaining: limitPerMin - count - 1, limit: limitPerMin };
};
