// Passport is used purely as a credential broker for the OAuth handshake —
// `session: false` everywhere because the app's actual auth state is the
// existing JWT system (utils/jwt.ts). Passport's job ends the moment a
// verified provider profile reaches oauth.service.ts; everything after that
// (find-or-create user/tenant, issue tokens) is plain application code.
import passport from 'passport';
import { Strategy as GoogleStrategy, type Profile as GoogleProfile } from 'passport-google-oauth20';
import { Strategy as GitHubStrategy, type Profile as GitHubProfile } from 'passport-github2';
import { Strategy as MicrosoftStrategy } from 'passport-microsoft';
import type { Profile as PassportProfile } from 'passport';
import type { VerifyCallback } from 'passport-oauth2';
import { findOrCreateOAuthUser, type OAuthProfileInput } from '../services/oauth.service';
import logger from '../utils/logger';

// Microsoft's Graph profile carries the account email on `mail` or, for
// personal accounts, `userPrincipalName` — neither is on the base Passport profile.
type MicrosoftProfile = PassportProfile & {
  _json?: { mail?: string; userPrincipalName?: string };
};

const serverUrl = () => process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`;

export const isGoogleOAuthConfigured = (): boolean =>
  !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;

export const isGitHubOAuthConfigured = (): boolean =>
  !!process.env.GITHUB_CLIENT_ID && !!process.env.GITHUB_CLIENT_SECRET;

export const isMicrosoftOAuthConfigured = (): boolean =>
  !!process.env.MICROSOFT_CLIENT_ID && !!process.env.MICROSOFT_CLIENT_SECRET;

const extractEmail = (emails?: { value: string; verified?: boolean }[]): string | null =>
  emails?.[0]?.value?.toLowerCase() ?? null;

if (isGoogleOAuthConfigured()) {
  passport.use(
    new GoogleStrategy(
      {
        clientID:     process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        callbackURL:  `${serverUrl()}/api/auth/google/callback`,
        scope:        ['profile', 'email'],
      },
      async (_accessToken: string, _refreshToken: string, profile: GoogleProfile, done: VerifyCallback) => {
        try {
          const email = extractEmail(profile.emails);
          if (!email) {
            done(new Error('Google account has no accessible email address'));
            return;
          }

          const input: OAuthProfileInput = {
            provider:   'google',
            providerId: profile.id,
            email,
            fullName:   profile.displayName || email.split('@')[0],
            avatarUrl:  profile.photos?.[0]?.value,
          };

          const result = await findOrCreateOAuthUser(input);
          done(null, result as unknown as Express.User);
        } catch (err) {
          logger.error('Google OAuth verify failed:', { err });
          done(err as Error);
        }
      }
    )
  );
} else {
  logger.warn('Google OAuth not configured — GOOGLE_CLIENT_ID/SECRET missing. /api/auth/google will return 503.');
}

if (isGitHubOAuthConfigured()) {
  passport.use(
    new GitHubStrategy(
      {
        clientID:     process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
        callbackURL:  `${serverUrl()}/api/auth/github/callback`,
        scope:        ['user:email'],
      },
      async (_accessToken: string, _refreshToken: string, profile: GitHubProfile, done: VerifyCallback) => {
        try {
          // GitHub's primary profile.emails entry may be private; profile.emails
          // is only populated at all when the user:email scope is granted.
          const email = extractEmail(profile.emails as { value: string }[] | undefined);
          if (!email) {
            done(new Error('GitHub account has no public/verified email address — make an email public on GitHub or use Google sign-in'));
            return;
          }

          const input: OAuthProfileInput = {
            provider:   'github',
            providerId: profile.id,
            email,
            fullName:   profile.displayName || profile.username || email.split('@')[0],
            avatarUrl:  profile.photos?.[0]?.value,
          };

          const result = await findOrCreateOAuthUser(input);
          done(null, result as unknown as Express.User);
        } catch (err) {
          logger.error('GitHub OAuth verify failed:', { err });
          done(err as Error);
        }
      }
    )
  );
} else {
  logger.warn('GitHub OAuth not configured — GITHUB_CLIENT_ID/SECRET missing. /api/auth/github will return 503.');
}

if (isMicrosoftOAuthConfigured()) {
  passport.use(
    new MicrosoftStrategy(
      {
        clientID:     process.env.MICROSOFT_CLIENT_ID!,
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
        callbackURL:  `${serverUrl()}/api/auth/microsoft/callback`,
        // "common" allows both work/school (Azure AD) and personal Microsoft accounts.
        tenant:       process.env.MICROSOFT_TENANT || 'common',
        scope:        ['user.read'],
      },
      async (_accessToken: string, _refreshToken: string, profile: MicrosoftProfile, done: VerifyCallback) => {
        try {
          const email =
            extractEmail(profile.emails) ||
            profile._json?.mail?.toLowerCase() ||
            profile._json?.userPrincipalName?.toLowerCase() ||
            null;

          if (!email) {
            done(new Error('Microsoft account has no accessible email address'));
            return;
          }

          const input: OAuthProfileInput = {
            provider:   'microsoft',
            providerId: profile.id,
            email,
            fullName:   profile.displayName || email.split('@')[0],
            avatarUrl:  profile.photos?.[0]?.value,
          };

          const result = await findOrCreateOAuthUser(input);
          done(null, result as unknown as Express.User);
        } catch (err) {
          logger.error('Microsoft OAuth verify failed:', { err });
          done(err as Error);
        }
      }
    )
  );
} else {
  logger.warn('Microsoft OAuth not configured — MICROSOFT_CLIENT_ID/SECRET missing. /api/auth/microsoft will return 503.');
}

export default passport;
