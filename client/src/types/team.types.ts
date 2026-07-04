export type MemberRole   = 'admin' | 'editor' | 'viewer';
export type InviteStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export interface Member {
  userId:   string;
  role:     MemberRole;
  joinedAt: string;
  user: {
    _id:      string;
    fullName: string;
    email:    string;
    avatar:   string | null;
    role:     MemberRole;
  } | null;
}

export interface Invite {
  _id:       string;
  email:     string;
  role:      MemberRole;
  status:    InviteStatus;
  expiresAt: string;
  createdAt: string;
  invitedBy?: { fullName: string; email: string } | string;
}

export interface TenantSettings {
  allowPublicReports:         boolean;
  defaultReportRetentionDays: number;
  timezone:                   string;
}

export interface Tenant {
  id:          string;
  name:        string;
  slug:        string;
  plan:        'free' | 'pro' | 'enterprise';
  logoUrl:     string | null;
  settings:    TenantSettings;
  memberCount: number;
  members:     Member[];
  isActive:    boolean;
  createdAt:   string;
  updatedAt:   string;
}

export interface TeamState {
  members:    Member[];
  invites:    Invite[];
  tenant:     Tenant | null;
  isLoading:  boolean;
  isSaving:   boolean;
  error:      string | null;
}
