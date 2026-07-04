import apiClient from './client';
import type { Member, Invite, Tenant, MemberRole, TenantSettings } from '../types/team.types';
import type { AuthUser } from '../types/auth.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export interface InvitePreview {
  email:     string;
  role:      MemberRole;
  expiresAt: string;
  tenant:    { _id: string; name: string; slug: string; logoUrl?: string } | null;
  invitedBy: string;
}

export interface AcceptInviteResult {
  user:   AuthUser;
  tenant: { id: string; name: string; slug: string };
  token:  string;
}

export const teamApi = {
  // ── Members ──────────────────────────────────────────────────────
  listMembers: () =>
    apiClient.get<ApiEnvelope<{ members: Member[]; count: number }>>('/invites/members'),

  updateMemberRole: (userId: string, role: MemberRole) =>
    apiClient.patch<ApiEnvelope<{ result: { userId: string; newRole: MemberRole } }>>(
      `/invites/members/${userId}/role`,
      { role }
    ),

  removeMember: (userId: string) =>
    apiClient.delete<ApiEnvelope<{ result: { userId: string; removed: boolean } }>>(
      `/invites/members/${userId}`
    ),

  // ── Invites ───────────────────────────────────────────────────────
  listInvites: () =>
    apiClient.get<ApiEnvelope<{ invites: Invite[]; count: number }>>('/invites'),

  sendInvite: (email: string, role: MemberRole) =>
    apiClient.post<ApiEnvelope<{ invite: Invite & { acceptUrl: string; emailConfigured: boolean } }>>(
      '/invites', { email, role }
    ),

  revokeInvite: (id: string) =>
    apiClient.delete<ApiEnvelope<{ invite: Invite }>>(`/invites/${id}`),

  getInviteLink: (id: string) =>
    apiClient.get<ApiEnvelope<{ acceptUrl: string }>>(`/invites/${id}/link`),

  // ── Public accept flow (no auth — the token itself is the credential) ──
  verifyInvite: (token: string) =>
    apiClient.get<ApiEnvelope<{ invite: InvitePreview }>>(`/invites/verify/${token}`),

  acceptInvite: (token: string, data: { fullName?: string; password?: string }) =>
    apiClient.post<ApiEnvelope<AcceptInviteResult>>(`/invites/accept/${token}`, data),

  // ── Tenant / workspace ────────────────────────────────────────────
  getMyTenant: () =>
    apiClient.get<ApiEnvelope<{ tenant: Tenant }>>('/tenants/me'),

  updateTenant: (data: { name?: string; logoUrl?: string; settings?: Partial<TenantSettings> }) =>
    apiClient.patch<ApiEnvelope<{ tenant: Tenant }>>('/tenants/me', data),
};
