export type PlanKey             = 'free' | 'pro' | 'enterprise';
export type SubscriptionStatus  = 'active' | 'trialing' | 'past_due' | 'canceled' | 'unpaid' | 'incomplete';

export interface Plan {
  key:             PlanKey;
  name:            string;
  priceMonthly:    number;
  uploadsPerMonth: number | null;   // null = unlimited
  membersLimit:    number | null;   // null = unlimited
}

export interface SubscriptionUsage {
  uploadsThisMonth: number;
  uploadsLimit:     number | null;
  memberCount:      number;
  membersLimit:     number | null;
}

export interface Subscription {
  plan:              PlanKey;
  status:            SubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd:  string | null;
  trialEndsAt:       string | null;
  usage:             SubscriptionUsage;
  isMockMode:        boolean;
}

export interface CheckoutResult {
  url:  string | null;
  mock: boolean;
}

export interface BillingState {
  plans:        Plan[];
  subscription: Subscription | null;
  isLoading:    boolean;
  isProcessing: boolean;
  error:        string | null;
}
