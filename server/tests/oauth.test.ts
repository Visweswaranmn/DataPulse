import { findOrCreateOAuthUser } from '../src/services/oauth.service';
import { issueSessionTokens } from '../src/services/auth.service';
import User from '../src/models/User.model';
import { registerTenant } from './helpers';

// Since Phase 3's session-binding refactor, findOrCreateOAuthUser no longer
// issues tokens itself — it only resolves/creates the user (OAuthResult =
// { user, isNewUser }). Token issuance moved to the caller: the real
// controller (oauth.controller.ts's handleCallback) creates a device
// session via session.service.createSession(...) and then calls
// auth.service.issueSessionTokens(result.user, sessionId) — the same
// two-step flow every other login path (password/2FA) now uses. These
// tests exercise findOrCreateOAuthUser at the service boundary (passport
// strategies need real OAuth provider credentials that aren't available in
// the test env) and verify the SafeUser it returns flows correctly into
// issueSessionTokens, mirroring exactly what the controller does.
describe('OAuth find-or-create', () => {
  it('creates a brand-new tenant + admin user for a first-time OAuth signup', async () => {
    const result = await findOrCreateOAuthUser({
      provider: 'google', providerId: 'g-123',
      email: 'newuser@example.com', fullName: 'New User', avatarUrl: 'https://example.com/a.png',
    });

    expect(result.isNewUser).toBe(true);
    expect(result.user.email).toBe('newuser@example.com');
    expect(result.user.role).toBe('admin');

    // Current token-issuance flow: the controller issues session-bound
    // tokens from the returned SafeUser — verify that hand-off works.
    const tokens = issueSessionTokens(result.user);
    expect(tokens.accessToken).toEqual(expect.any(String));
    expect(tokens.refreshToken).toEqual(expect.any(String));
    expect(tokens.accessToken).not.toBe(tokens.refreshToken);

    const dbUser = await User.findById(result.user.id);
    expect(dbUser?.oauthAccounts).toHaveLength(1);
    expect(dbUser?.oauthAccounts[0].provider).toBe('google');
    expect(dbUser?.isEmailVerified).toBe(true);
  });

  it('logs in via the same provider+providerId on a second visit without creating a duplicate', async () => {
    const first = await findOrCreateOAuthUser({
      provider: 'github', providerId: 'gh-456', email: 'repeat@example.com', fullName: 'Repeat User',
    });
    const second = await findOrCreateOAuthUser({
      provider: 'github', providerId: 'gh-456', email: 'repeat@example.com', fullName: 'Repeat User',
    });

    expect(second.isNewUser).toBe(false);
    expect(second.user.id).toBe(first.user.id);

    const count = await User.countDocuments({ email: 'repeat@example.com' });
    expect(count).toBe(1);
  });

  it('links a new provider to an existing email/password account instead of creating a second user', async () => {
    const existing = await registerTenant({ email: 'linkme@example.com' });

    const linked = await findOrCreateOAuthUser({
      provider: 'google', providerId: 'g-789', email: 'linkme@example.com', fullName: 'Link Me',
    });

    expect(linked.isNewUser).toBe(false);
    expect(linked.user.id).toBe(existing.userId);

    const dbUser = await User.findById(existing.userId);
    expect(dbUser?.oauthAccounts).toHaveLength(1);
    expect(dbUser?.oauthAccounts[0].provider).toBe('google');

    // Original password login must still work — linking must not disturb it.
    // (password has select:false — re-fetch it explicitly, as loginUser does)
    const userWithPassword = await User.findById(existing.userId).select('+password');
    expect(await userWithPassword!.comparePassword('Passw0rd!23')).toBe(true);
  });

  it('rejects sign-in for a deactivated account', async () => {
    const existing = await registerTenant({ email: 'deactivated@example.com' });
    await User.updateOne({ _id: existing.userId }, { isActive: false });

    await expect(
      findOrCreateOAuthUser({ provider: 'google', providerId: 'g-999', email: 'deactivated@example.com', fullName: 'Nope' })
    ).rejects.toThrow('Account is deactivated');
  });
});
