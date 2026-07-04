import axios from 'axios';
import { API_BASE_URL, TOKEN_KEY, type OAuthProvider } from '../utils/constants';
import type { LoginCredentials, RegisterCredentials, ApiAuthResponse, AuthUser } from '../types/auth.types';

/** Login can succeed outright or require a second factor. */
export type LoginResponse =
  | { success: boolean; message: string; data: { user: AuthUser; token: string } }
  | { success: boolean; message: string; data: { mfaRequired: true; mfaToken: string } };

export interface MfaSetup {
  otpauthUrl: string;
  qrDataUrl:  string;
  secret:     string;
}

export interface MfaStatus {
  enabled:                boolean;
  recoveryCodesRemaining: number;
}

export interface DeviceSession {
  id:           string;
  browser:      string;
  os:           string;
  device:       string;
  ip:           string;
  location:     string;
  loginAt:      string;
  lastActiveAt: string;
  current:      boolean;
}

export interface OAuthConnection {
  provider:    OAuthProvider;
  email?:      string;
  avatarUrl?:  string;
  connectedAt: string;
}

export interface ConnectionsPayload {
  connections: OAuthConnection[];
  hasPassword: boolean;
  available:   Record<OAuthProvider, boolean>;
}

const api = axios.create({ baseURL: API_BASE_URL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const authApi = {
  login: (credentials: LoginCredentials) =>
    api.post<LoginResponse>('/auth/login', credentials),

  verifyMfaLogin: (mfaToken: string, code: string) =>
    api.post<ApiAuthResponse>('/auth/mfa/verify-login', { mfaToken, code }),

  register: (data: RegisterCredentials) =>
    api.post<ApiAuthResponse>('/auth/register', data),

  logout: () =>
    api.post('/auth/logout'),

  me: () =>
    api.get<{ success: boolean; data: { user: ApiAuthResponse['data']['user'] } }>('/auth/me'),

  forgotPassword: (email: string) =>
    api.post<{ success: boolean; message: string; data: { emailConfigured: boolean } }>('/auth/forgot-password', { email }),

  resetPassword: (token: string, password: string) =>
    api.post<{ success: boolean; message: string }>('/auth/reset-password', { token, password }),

  verifyEmail: (token: string) =>
    api.get<{ success: boolean; message: string }>(`/auth/verify-email/${token}`),

  resendVerification: () =>
    api.post<{ success: boolean; message: string }>('/auth/resend-verification'),

  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<{ success: boolean; message: string }>('/auth/change-password', { currentPassword, newPassword }),

  getConnections: () =>
    api.get<{ success: boolean; data: ConnectionsPayload }>('/auth/oauth/connections'),

  disconnectOAuth: (provider: OAuthProvider) =>
    api.delete<{ success: boolean; message: string; data: ConnectionsPayload }>(`/auth/oauth/connections/${provider}`),

  // ── Two-factor authentication ──
  mfaStatus: () =>
    api.get<{ success: boolean; data: MfaStatus }>('/auth/mfa/status'),

  mfaSetup: () =>
    api.post<{ success: boolean; data: MfaSetup }>('/auth/mfa/setup'),

  mfaEnable: (code: string) =>
    api.post<{ success: boolean; message: string; data: { recoveryCodes: string[] } }>('/auth/mfa/enable', { code }),

  mfaDisable: (code: string) =>
    api.post<{ success: boolean; message: string }>('/auth/mfa/disable', { code }),

  mfaRegenerateCodes: (code: string) =>
    api.post<{ success: boolean; message: string; data: { recoveryCodes: string[] } }>('/auth/mfa/recovery-codes', { code }),

  // ── Session / device management ──
  listSessions: () =>
    api.get<{ success: boolean; data: { sessions: DeviceSession[] } }>('/auth/sessions'),

  revokeSession: (id: string) =>
    api.delete<{ success: boolean; message: string }>(`/auth/sessions/${id}`),

  revokeOtherSessions: () =>
    api.post<{ success: boolean; message: string; data: { revoked: number } }>('/auth/sessions/revoke-others'),
};
