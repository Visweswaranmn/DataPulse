export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

// Origin (no /api suffix) — needed for full-page navigations like OAuth,
// where the browser must hit the backend directly rather than through axios.
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export type OAuthProvider = 'google' | 'github' | 'microsoft';
export const oauthUrl = (provider: OAuthProvider) => `${API_BASE_URL}/auth/${provider}`;

export const TOKEN_KEY = 'saas_token';
export const USER_KEY = 'saas_user';

// Public demo account — lets recruiters/reviewers explore the app without
// registering. Deliberately weak credentials on a low-privilege demo
// workspace (mock billing, no real data at stake), not a real account.
export const DEMO_CREDENTIALS = { email: 'admin@gmail.com', password: '12345678' };

export const PASSWORD_RULES = [
  { label: '8+ characters',          test: (p: string) => p.length >= 8 },
  { label: 'One uppercase letter',   test: (p: string) => /[A-Z]/.test(p) },
  { label: 'One number',             test: (p: string) => /\d/.test(p) },
  { label: 'One special character',  test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export const getPasswordStrength = (password: string): { score: number; label: string; color: string } => {
  const passed = PASSWORD_RULES.filter(r => r.test(password)).length;
  if (passed === 0 || password.length === 0) return { score: 0, label: '',            color: '' };
  if (passed === 1)                           return { score: 25,  label: 'Weak',        color: '#ef4444' };
  if (passed === 2)                           return { score: 50,  label: 'Fair',        color: '#f59e0b' };
  if (passed === 3)                           return { score: 75,  label: 'Strong',      color: '#10b981' };
  return                                             { score: 100, label: 'Very Strong', color: '#06b6d4' };
};
