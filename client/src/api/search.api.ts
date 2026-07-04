import apiClient from './client';
import type { GlobalSearchResult } from '../types/search.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export const searchApi = {
  search: (q: string) =>
    apiClient.get<ApiEnvelope<GlobalSearchResult>>('/search', { params: { q } }),
};
