import apiClient from './client';
import type { ApiKey, CreatedApiKey, CreateApiKeyInput, ApiKeyScope } from '../types/apiKey.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export const apiKeyApi = {
  list: () =>
    apiClient.get<ApiEnvelope<{ keys: ApiKey[]; count: number; availableScopes: ApiKeyScope[] }>>('/api-keys'),

  create: (input: CreateApiKeyInput) =>
    apiClient.post<ApiEnvelope<{ key: CreatedApiKey }>>('/api-keys', input),

  rotate: (id: string) =>
    apiClient.post<ApiEnvelope<{ key: CreatedApiKey }>>(`/api-keys/${id}/rotate`),

  revoke: (id: string) =>
    apiClient.delete<ApiEnvelope<unknown>>(`/api-keys/${id}`),
};
