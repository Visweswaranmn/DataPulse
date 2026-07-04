import mongoose from 'mongoose';
import User, { type IUserDocument, type OAuthProviderName } from '../models/User.model';
import Tenant, { generateSlug } from '../models/Tenant.model';
import Subscription from '../models/Subscription.model';
import { sendWelcomeEmail } from './email.service';
import { type SafeUser } from './auth.service';
import logger from '../utils/logger';

export interface OAuthProfileInput {
  provider:   OAuthProviderName;
  providerId: string;
  email:      string;
  fullName:   string;
  avatarUrl?: string;
}

export interface OAuthResult {
  user:      SafeUser;
  isNewUser: boolean;
}

export interface OAuthConnection {
  provider:    OAuthProviderName;
  email?:      string;
  avatarUrl?:  string;
  connectedAt: Date;
}

export interface ConnectionsResult {
  connections: OAuthConnection[];
  hasPassword: boolean;
}

const toSafeUser = (user: IUserDocument): SafeUser => ({
  id:              user._id.toString(),
  fullName:        user.fullName,
  email:           user.email,
  role:            user.role,
  tenantId:        user.tenantId.toString(),
  avatar:          user.avatar,
  isEmailVerified: user.isEmailVerified,
  isSuperAdmin:    user.isSuperAdmin,
});

/**
 * Find-or-create entry point for both Google and GitHub strategies.
 *
 * Resolution order:
 *  1. An account already linked to this exact provider+providerId → log in.
 *  2. An existing account with the same email → link this provider to it
 *     (account linking, per the feature spec) and log in.
 *  3. Neither exists → brand-new signup: create a tenant (workspace) and an
 *     owner user, mirroring the email/password registration flow.
 */
export const findOrCreateOAuthUser = async (profile: OAuthProfileInput): Promise<OAuthResult> => {
  const { provider, providerId, email, fullName, avatarUrl } = profile;
  const normalizedEmail = email.toLowerCase();

  // 1. Already linked — straightforward login
  const existingByProvider = await User.findOne({
    'oauthAccounts.provider': provider,
    'oauthAccounts.providerId': providerId,
  });

  if (existingByProvider) {
    if (!existingByProvider.isActive) {
      throw Object.assign(new Error('Account is deactivated'), { statusCode: 403 });
    }
    existingByProvider.lastLoginAt = new Date();
    if (!existingByProvider.avatar && avatarUrl) existingByProvider.avatar = avatarUrl;
    await existingByProvider.save();

    return { user: toSafeUser(existingByProvider), isNewUser: false };
  }

  // 2. Existing account with the same email — link the new provider to it
  const existingByEmail = await User.findOne({ email: normalizedEmail });

  if (existingByEmail) {
    if (!existingByEmail.isActive) {
      throw Object.assign(new Error('Account is deactivated'), { statusCode: 403 });
    }

    existingByEmail.oauthAccounts.push({
      provider, providerId, email: normalizedEmail, avatarUrl, connectedAt: new Date(),
    });
    if (!existingByEmail.avatar && avatarUrl) existingByEmail.avatar = avatarUrl;
    // OAuth providers verify email ownership themselves — trust it.
    existingByEmail.isEmailVerified = true;
    existingByEmail.lastLoginAt = new Date();
    await existingByEmail.save();

    logger.info(`Linked ${provider} account to existing user ${existingByEmail._id}`);
    return { user: toSafeUser(existingByEmail), isNewUser: false };
  }

  // 3. Brand-new signup — create a tenant + owner user, same shape as
  // auth.service.registerUser's flow (sequential creates, manual cleanup on failure).
  const baseSlug = generateSlug(`${fullName}'s Workspace`) || generateSlug(normalizedEmail.split('@')[0]);
  let slug = baseSlug;
  let counter = 1;
  while (await Tenant.exists({ slug })) slug = `${baseSlug}-${counter++}`;

  let tenant: InstanceType<typeof Tenant> | null = null;
  let user:   InstanceType<typeof User>   | null = null;

  try {
    tenant = new Tenant({
      name:    `${fullName}'s Workspace`,
      slug,
      ownerId: new mongoose.Types.ObjectId(),
      plan:    'free',
    });
    await tenant.save();

    user = new User({
      tenantId: tenant._id,
      fullName,
      email:    normalizedEmail,
      role:     'admin',
      isActive: true,
      isEmailVerified: true, // provider already verified this email
      avatar:   avatarUrl ?? null,
      oauthAccounts: [{ provider, providerId, email: normalizedEmail, avatarUrl, connectedAt: new Date() }],
      lastLoginAt: new Date(),
    });
    await user.save();

    tenant.ownerId = user._id;
    tenant.members.push({ userId: user._id, role: 'admin', joinedAt: new Date() });
    await tenant.save();

    await Subscription.create({
      tenantId:         tenant._id,
      plan:             'free',
      status:           'trialing',
      stripeCustomerId: `pending_${user._id.toString()}`,
      trialEndsAt:      new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    });

    await sendWelcomeEmail({ to: user.email, fullName: user.fullName, tenantName: tenant.name }).catch(() => null);

    logger.info(`New OAuth signup via ${provider}: user ${user._id}, tenant ${tenant._id}`);
    return { user: toSafeUser(user), isNewUser: true };
  } catch (err) {
    if (user)   await User.deleteOne({ _id: user._id }).catch(() => null);
    if (tenant) await Tenant.deleteOne({ _id: tenant._id }).catch(() => null);
    throw err;
  }
};

/** List a user's linked OAuth providers, plus whether they also have a local password. */
export const listConnections = async (userId: string): Promise<ConnectionsResult> => {
  const user = await User.findById(userId).select('+password oauthAccounts');
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });

  return {
    connections: user.oauthAccounts.map(a => ({
      provider:    a.provider,
      email:       a.email ?? undefined,
      avatarUrl:   a.avatarUrl ?? undefined,
      connectedAt: a.connectedAt,
    })),
    hasPassword: !!user.password,
  };
};

/**
 * Unlink an OAuth provider from a user.
 *
 * Guard: a user must always retain at least one way to sign in. Removing the
 * last provider on a password-less account is refused (the User model's
 * pre-validate hook is the backstop, but we return a friendly 400 first).
 */
export const disconnectProvider = async (
  userId:   string,
  provider: OAuthProviderName
): Promise<ConnectionsResult> => {
  const user = await User.findById(userId).select('+password oauthAccounts');
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });

  const isLinked = user.oauthAccounts.some(a => a.provider === provider);
  if (!isLinked) {
    throw Object.assign(new Error(`No ${provider} account is linked to your profile`), { statusCode: 404 });
  }

  const remaining = user.oauthAccounts.filter(a => a.provider !== provider);
  if (!user.password && remaining.length === 0) {
    throw Object.assign(
      new Error('Cannot disconnect your only sign-in method. Set a password first, then disconnect.'),
      { statusCode: 400 }
    );
  }

  user.oauthAccounts = remaining as typeof user.oauthAccounts;
  await user.save();
  logger.info(`Disconnected ${provider} from user ${userId}`);

  return {
    connections: user.oauthAccounts.map(a => ({
      provider:    a.provider,
      email:       a.email ?? undefined,
      avatarUrl:   a.avatarUrl ?? undefined,
      connectedAt: a.connectedAt,
    })),
    hasPassword: !!user.password,
  };
};
