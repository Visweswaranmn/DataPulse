export type ApiKeyScope =
  | 'analytics:read'
  | 'analytics:write'
  | 'uploads:read'
  | 'uploads:write'
  | 'reports:read';

export interface ApiKey {
  _id:             string;
  name:            string;
  keyPrefix:       string;
  scopes:          ApiKeyScope[];
  expiresAt:       string | null;
  rateLimitPerMin: number;
  usageCount:      number;
  lastUsedAt:      string | null;
  rotatedAt:       string | null;
  revoked:         boolean;
  revokedAt:       string | null;
  createdBy:       { fullName: string; email: string } | string;
  createdAt:       string;
}

export interface CreatedApiKey {
  id:        string;
  name:      string;
  rawKey:    string;
  keyPrefix: string;
  scopes:    ApiKeyScope[];
  expiresAt: string | null;
  createdAt: string;
}

export interface CreateApiKeyInput {
  name:             string;
  scopes?:          ApiKeyScope[];
  expiresInDays?:   number | null;
  rateLimitPerMin?: number;
}
