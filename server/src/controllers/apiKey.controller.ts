import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as apiKeyService from '../services/apiKey.service';
import { API_KEY_SCOPES, type ApiKeyScope } from '../models/ApiKey.model';

// GET /api/api-keys
export const listApiKeys = asyncHandler(async (req: Request, res: Response) => {
  const keys = await apiKeyService.listApiKeys(req.user!.tenantId);
  successResponse(res, 'API keys fetched', { keys, count: keys.length, availableScopes: API_KEY_SCOPES });
});

// POST /api/api-keys  { name, scopes?, expiresInDays?, rateLimitPerMin? }
export const createApiKey = asyncHandler(async (req: Request, res: Response) => {
  const { name, scopes, expiresInDays, rateLimitPerMin } = req.body as {
    name?: string; scopes?: unknown; expiresInDays?: unknown; rateLimitPerMin?: unknown;
  };

  if (!name || typeof name !== 'string' || !name.trim()) {
    errorResponse(res, 'name is required', 400);
    return;
  }

  const cleanScopes = Array.isArray(scopes)
    ? scopes.filter((s): s is ApiKeyScope => (API_KEY_SCOPES as readonly string[]).includes(s))
    : undefined;

  const result = await apiKeyService.createApiKey(req.user!.tenantId, req.user!.userId, {
    name,
    scopes:          cleanScopes,
    expiresInDays:   typeof expiresInDays   === 'number' ? expiresInDays   : null,
    rateLimitPerMin: typeof rateLimitPerMin === 'number' ? rateLimitPerMin : undefined,
  });

  successResponse(res, 'API key created — copy it now, it will not be shown again', { key: result }, 201);
});

// POST /api/api-keys/:id/rotate
export const rotateApiKey = asyncHandler(async (req: Request, res: Response) => {
  const result = await apiKeyService.rotateApiKey(req.params.id, req.user!.tenantId, req.user!.userId);
  successResponse(res, 'API key rotated — copy the new key now, it will not be shown again', { key: result });
});

// DELETE /api/api-keys/:id
export const revokeApiKey = asyncHandler(async (req: Request, res: Response) => {
  await apiKeyService.revokeApiKey(req.params.id, req.user!.tenantId, req.user!.userId);
  successResponse(res, 'API key revoked');
});
