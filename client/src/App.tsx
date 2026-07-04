import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute, { SuperAdminRoute } from './components/common/ProtectedRoute';
import Loader from './components/common/Loader';
import { useSocket } from './hooks/useSocket';

// ── Route-level code splitting ──────────────────────────────────────
// Every page is its own chunk, fetched on first navigation instead of
// bundled into the initial payload. This is the highest-leverage bundle
// win available here: 21 pages were previously all eagerly imported into
// one ~1.3MB chunk (flagged by Vite's own build warning) regardless of
// which single page a visitor actually landed on.
const Landing        = lazy(() => import('./pages/Landing'));
const Login          = lazy(() => import('./pages/Login'));
const Register       = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword  = lazy(() => import('./pages/ResetPassword'));
const VerifyEmail    = lazy(() => import('./pages/VerifyEmail'));
const OAuthCallback  = lazy(() => import('./pages/OAuthCallback'));
const AcceptInvite   = lazy(() => import('./pages/AcceptInvite'));
const Dashboard      = lazy(() => import('./pages/Dashboard'));
const Upload         = lazy(() => import('./pages/Upload'));
const Analytics      = lazy(() => import('./pages/Analytics'));
const ReportDetail   = lazy(() => import('./pages/ReportDetail'));
const Team           = lazy(() => import('./pages/Team'));
const Billing        = lazy(() => import('./pages/Billing'));
const Settings       = lazy(() => import('./pages/Settings'));
const Notifications  = lazy(() => import('./pages/Notifications'));
const Schedules      = lazy(() => import('./pages/Schedules'));
const AuditLog       = lazy(() => import('./pages/AuditLog'));
const NotFound       = lazy(() => import('./pages/NotFound'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminTenants   = lazy(() => import('./pages/admin/AdminTenants'));
const AdminRevenue   = lazy(() => import('./pages/admin/AdminRevenue'));

const RouteFallback = () => <Loader fullPage label="Loading…" />;

const App = () => {
  useSocket();

  return (
  <BrowserRouter>
    <Suspense fallback={<RouteFallback />}>
    <Routes>
      {/* Public marketing + auth */}
      <Route path="/"                element={<Landing />} />
      <Route path="/login"           element={<Login />} />
      <Route path="/register"        element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password"  element={<ResetPassword />} />
      <Route path="/verify-email"    element={<VerifyEmail />} />
      <Route path="/oauth/callback"  element={<OAuthCallback />} />
      <Route path="/invite/accept"   element={<AcceptInvite />} />

      {/* Protected app */}
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard"              element={<Dashboard />} />
        <Route path="/upload"                 element={<Upload />} />
        <Route path="/analytics"              element={<Analytics />} />
        <Route path="/analytics/reports/:id"  element={<ReportDetail />} />
        <Route path="/team"                   element={<Team />} />
        <Route path="/billing"                element={<Billing />} />
        <Route path="/notifications"          element={<Notifications />} />
        <Route path="/schedules"              element={<Schedules />} />
        <Route path="/audit"                  element={<AuditLog />} />
        <Route path="/settings"               element={<Settings />} />
      </Route>

      {/* Platform super admin */}
      <Route element={<SuperAdminRoute />}>
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/tenants"   element={<AdminTenants />} />
        <Route path="/admin/revenue"   element={<AdminRevenue />} />
      </Route>

      {/* Elegant 404 for anything else */}
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  </BrowserRouter>
  );
};

export default App;
