import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import * as oauthController from '../controllers/oauth.controller';
import * as mfaController   from '../controllers/mfa.controller';
import * as sessionController from '../controllers/session.controller';
import authenticate        from '../middleware/auth.middleware';

const router = Router();

// ── Public ────────────────────────────────────────────────────────
router.post('/register', authController.register);
router.post('/login',    authController.login);
router.post('/mfa/verify-login', authController.verifyMfaLogin); // step 2 of a 2FA login
router.post('/logout',   authController.logout);
router.post('/refresh',  authController.refresh);

// ── OAuth (Google / GitHub) ─────────────────────────────────────────
// Browser-navigated routes, not XHR — the client redirects the whole page
// here rather than calling these via axios. Each /callback redirects back
// to CLIENT_URL/oauth/callback with a short-lived access token in the query
// string on success, or to /login with an error code on failure.
router.get('/google',             oauthController.googleAuth);
router.get('/google/callback',    oauthController.googleCallback);
router.get('/github',             oauthController.githubAuth);
router.get('/github/callback',    oauthController.githubCallback);
router.get('/microsoft',          oauthController.microsoftAuth);
router.get('/microsoft/callback', oauthController.microsoftCallback);

router.post('/forgot-password',     authController.forgotPassword);
router.post('/reset-password',      authController.resetPassword);
router.get( '/verify-email/:token', authController.verifyEmail);

// ── Authenticated (any role) ──────────────────────────────────────
// /me is self-only by design — the JWT determines whose profile is returned.
router.get( '/me',                authenticate, authController.getMe);
router.get( '/permissions',       authenticate, authController.getMyPermissions);
router.post('/resend-verification', authenticate, authController.resendVerification);
router.post('/change-password',     authenticate, authController.changePassword);

// ── OAuth connection management (self-only) ───────────────────────
router.get(   '/oauth/connections',           authenticate, oauthController.getConnections);
router.delete('/oauth/connections/:provider', authenticate, oauthController.disconnectProvider);

// ── Two-factor authentication (self-only) ─────────────────────────
router.get( '/mfa/status',         authenticate, mfaController.getStatus);
router.post('/mfa/setup',          authenticate, mfaController.setup);
router.post('/mfa/enable',         authenticate, mfaController.enable);
router.post('/mfa/disable',        authenticate, mfaController.disable);
router.post('/mfa/recovery-codes', authenticate, mfaController.regenerateRecoveryCodes);

// ── Session / device management (self-only) ───────────────────────
router.get(   '/sessions',               authenticate, sessionController.listSessions);
router.post(  '/sessions/revoke-others', authenticate, sessionController.revokeOtherSessions);
router.delete('/sessions/:id',           authenticate, sessionController.revokeSession);

export default router;
