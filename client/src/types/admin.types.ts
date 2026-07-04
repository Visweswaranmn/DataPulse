export type TenantPlan = 'free' | 'pro' | 'enterprise';

export interface PlatformStats {
  tenants: { total: number; active: number; suspended: number };
  users:   { total: number; active: number };
  uploads: { total: number };
  reports: { total: number };
  subscriptions: {
    byPlan:   Record<TenantPlan, number>;
    byStatus: Record<string, number>;
  };
  aiUsage: { totalTokens: number; reportsWithAI: number };
  revenue: { mockMRR: number; currency: string; isMock: boolean };
}

export interface RevenueTrendPoint { month: string; mrr: number }

export interface RevenueByPlan {
  plan: TenantPlan;
  tenantCount: number;
  monthlyRevenue: number;
}

export interface RevenueAnalytics {
  trend: RevenueTrendPoint[];
  byPlan: RevenueByPlan[];
  currentMRR: number;
  isMock: boolean;
}

export interface AdminTenantSummary {
  id: string;
  name: string;
  slug: string;
  plan: TenantPlan;
  isActive: boolean;
  memberCount: number;
  uploadCount: number;
  reportCount: number;
  subscriptionStatus: string;
  createdAt: string;
}

export interface TenantListResult {
  items: AdminTenantSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface TenantDetailMember {
  userId: { _id: string; fullName: string; email: string; role: string; isActive: boolean; lastLoginAt?: string };
  role: string;
  joinedAt: string;
}

export interface AdminTenantDetail {
  tenant: {
    _id: string;
    name: string;
    slug: string;
    plan: TenantPlan;
    isActive: boolean;
    members: TenantDetailMember[];
    settings: { allowPublicReports: boolean; defaultReportRetentionDays: number; timezone: string };
    createdAt: string;
  };
  owner: { _id: string; fullName: string; email: string; lastLoginAt?: string; isActive: boolean } | null;
  stats: { uploadCount: number; reportCount: number; memberCount: number };
  subscription: { plan: TenantPlan; status: string; cancelAtPeriodEnd: boolean } | null;
}

export interface TenantListFilters {
  page?: number;
  limit?: number;
  search?: string;
  plan?: TenantPlan;
  status?: 'active' | 'suspended';
}

export interface AdminState {
  stats:          PlatformStats | null;
  revenue:        RevenueAnalytics | null;
  tenants:        AdminTenantSummary[];
  pagination:     TenantListResult['pagination'] | null;
  currentTenant:  AdminTenantDetail | null;
  isLoading:      boolean;
  isProcessing:   boolean;
  error:          string | null;
}
