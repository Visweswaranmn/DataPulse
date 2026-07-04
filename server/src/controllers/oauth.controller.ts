import type { Request, Response, NextFunction } from 'express';
import passport, {
  isGoogleOAuthConfigured, isGitHubOAuthConfigured, isMicrosoftOAuthConfigured,
} from '../config/passport';
import {
  listConnections, disconnectProvider as disconnectProviderService,
  type OAuthResult,
} from '../services/oauth.service';
import { issueSessionTokens } from '../services/auth.service';
import { createSession } from '../services/session.service';
import type { OAuthProviderName } from '../models/User.model';
import { successResponse, errorResponse } from '../utils/apiResponse';
import asyncHandler from '../utils/asyncHandler';
import logger from '../utils/logger';

type OAuthProvider = 'google' | 'github' | 'microsoft';

const VALID_PROVIDERS: OAuthProviderName[] = ['google', 'github', 'microsoft'];

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge:   30 * 24 * 60 * 60 * 1000,
  path:     '/api/auth',
};

const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:3000';

/** Browser-navigated routes must never respond with raw JSON — an unstyled
 *  JSON blob on a full-page navigation reads as a broken page to the user.
 *  Always redirect back to the login page with a friendly error instead. */
const redirectWithError = (res: Response, provider: OAuthProvider, message: string): void => {
  res.redirect(
    `${clientUrl()}/login?error=oauth_failed&provider=${provider}&message=${encodeURIComponent(message)}`
  );
};

/** Builds a redirect-on-error/redirect-on-success handler for one provider, since
 *  passport's declarative `failureRedirect` only fires on strategy-level `fail()`,
 *  not on thrown errors from inside the verify callback — the custom-callback form
 *  below catches both cases uniformly. */
const handleCallback = (provider: OAuthProvider) =>
  (req: Request, res: Response, next: NextFunction): void => {
    passport.authenticate(
      provider,
      { session: false },
      async (err: Error | null, result: OAuthResult | false) => {
        if (err || !result) {
          const message = err?.message || 'Authentication failed';
          logger.warn(`OAuth (${provider}) failed: ${message}`);
          redirectWithError(res, provider, message);
          return;
        }

        try {
          // Create a device session (same as password/MFA login) and issue
          // session-bound tokens so OAuth logins appear in Session Management.
          const sessionId = await createSession(result.user.tenantId, result.user.id, req);
          const tokens    = issueSessionTokens(result.user, sessionId);

          res.cookie('refreshToken', tokens.refreshToken, REFRESH_COOKIE_OPTIONS);

          // The frontend's OAuthCallback page picks the token up from the query
          // string and calls GET /api/auth/me to hydrate the rest of the session —
          // no user data is put in the URL itself.
          const redirectUrl = new URL('/oauth/callback', clientUrl());
          redirectUrl.searchParams.set('token', tokens.accessToken);
          if (result.isNewUser) redirectUrl.searchParams.set('new', '1');
          res.redirect(redirectUrl.toString());
        } catch (e) {
          logger.error(`OAuth (${provider}) session issue failed`, { e });
          redirectWithError(res, provider, 'Could not complete sign-in');
        }
      }
    )(req, res, next);
  };

// GET /api/auth/google
export const googleAuth = (req: Request, res: Response, next: NextFunction): void => {
  if (!isGoogleOAuthConfigured()) {
    redirectWithError(res, 'google', 'Google sign-in is not configured on this server');
    return;
  }
  passport.authenticate('google', { session: false, scope: ['profile', 'email'] })(req, res, next);
};

// GET /api/auth/google/callback
export const googleCallback = handleCallback('google');

// GET /api/auth/github
export const githubAuth = (req: Request, res: Response, next: NextFunction): void => {
  if (!isGitHubOAuthConfigured()) {
    redirectWithError(res, 'github', 'GitHub sign-in is not configured on this server');
    return;
  }
  passport.authenticate('github', { session: false, scope: ['user:email'] })(req, res, next);
};

// GET /api/auth/github/callback
export const githubCallback = handleCallback('github');

// GET /api/auth/microsoft
export const microsoftAuth = (req: Request, res: Response, next: NextFunction): void => {
  if (!isMicrosoftOAuthConfigured()) {
    redirectWithError(res, 'microsoft', 'Microsoft sign-in is not configured on this server');
    return;
  }
  passport.authenticate('microsoft', { session: false, scope: ['user.read'] })(req, res, next);
};

// GET /api/auth/microsoft/callback
export const microsoftCallback = handleCallback('microsoft');

// ── Provider connection management (authenticated, self-only) ──────────

/** GET /api/auth/oauth/connections — list the caller's linked providers +
 *  which providers this server actually has configured (so the UI can offer them). */
export const getConnections = asyncHandler(async (req: Request, res: Response) => {
  const { connections, hasPassword } = await listConnections(req.user!.userId);
  successResponse(res, 'Connections retrieved', {
    connections,
    hasPassword,
    available: {
      google:    isGoogleOAuthConfigured(),
      github:    isGitHubOAuthConfigured(),
      microsoft: isMicrosoftOAuthConfigured(),
    },
  });
});

/** DELETE /api/auth/oauth/connections/:provider — unlink a provider from the caller. */
export const disconnectProvider = asyncHandler(async (req: Request, res: Response) => {
  const provider = req.params.provider as OAuthProviderName;
  if (!VALID_PROVIDERS.includes(provider)) {
    errorResponse(res, `Unknown provider "${req.params.provider}"`, 400);
    return;
  }

  const result = await disconnectProviderService(req.user!.userId, provider);
  logger.info(`User ${req.user!.userId} disconnected ${provider}`);
  successResponse(res, `${provider} disconnected`, result);
});
