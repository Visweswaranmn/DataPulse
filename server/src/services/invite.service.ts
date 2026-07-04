import mongoose from 'mongoose';
import Invite,  { type InviteRole }   from '../models/Invite.model';
import User   from '../models/User.model';
import Tenant  from '../models/Tenant.model';
import { sendInviteEmail, isEmailConfigured } from './email.service';
import { invalidateTenantCache }        from '../middleware/tenant.middleware';
import { toSafeUser }                   from './auth.service';
import { recordAuditLog }               from './audit.service';
import { createNotification }           from './notification.service';

// ── Types ─────────────────────────────────────────────────────────

export interface SendInviteInput {
  tenantId:   string;
  invitedBy:  string;               // userId of the admin sending the invite
  email:      string;
  role:       InviteRole;
}

export interface AcceptInviteInput {
  token:     string;
  fullName?: string;                // Required only when the email has no account yet
  password?: string;
}

// ── Helpers ───────────────────────────────────────────────────────

const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:3000';

// ── Service methods ───────────────────────────────────────────────

/** Create and email an invite. Admins only. */
export const sendInvite = async (input: SendInviteInput) => {
  const { tenantId, invitedBy, email, role } = input;

  const tenant  = await Tenant.findById(tenantId);
  if (!tenant)  throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  const inviter = await User.findById(invitedBy);
  if (!inviter) throw Object.assign(new Error('Inviter not found'), { statusCode: 404 });

  // Prevent inviting someone already in the workspace
  const existingMember = await User.findOne({
    tenantId,
    email: email.toLowerCase(),
  });
  if (existingMember) {
    throw Object.assign(
      new Error('This person is already a member of the workspace'),
      { statusCode: 409 }
    );
  }

  // Revoke any previous pending invite for same email+tenant before re-sending
  await Invite.updateMany(
    { tenantId, email: email.toLowerCase(), status: 'pending' },
    { status: 'revoked' }
  );

  // Create new invite (token generated in pre-validate hook)
  const invite = new Invite({ tenantId, invitedBy, email, role });
  await invite.save();

  // Re-fetch with token selected (token is select:false by default)
  const withToken = await Invite.findById(invite._id).select('+token');
  if (!withToken) throw new Error('Failed to retrieve invite token');

  const acceptUrl = `${clientUrl()}/invite/accept?token=${withToken.token}`;

  await sendInviteEmail({
    to:          email,
    inviterName: inviter.fullName,
    tenantName:  tenant.name,
    role,
    acceptUrl,
    expiresAt:   invite.expiresAt,
  });

  await recordAuditLog({
    tenantId, actorId: invitedBy, action: 'invite.sent',
    targetType: 'Invite', targetId: invite._id.toString(),
    metadata: { email, role },
  });

  return {
    // _id (not id) — must match the shape listInvites() returns (raw Mongoose
    // .lean() docs use _id). A mismatch here means a freshly-sent invite in
    // the UI has an undefined _id until the next full list refetch, breaking
    // every action button on that row (Mongoose "Cast to ObjectId failed for
    // value \"undefined\"" once a request actually reaches the server).
    _id:       invite._id.toString(),
    email:     invite.email,
    role:      invite.role,
    status:    invite.status,
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
    acceptUrl, // always returned — the frontend decides whether to surface it
               // based on emailConfigured (real email vs. Ethereal dev fallback)
    emailConfigured: isEmailConfigured(),
  };
};

/** Fetch the accept link for an existing pending invite — for the "Copy Invite Link" UI action. */
export const getInviteLink = async (inviteId: string, tenantId: string) => {
  const invite = await Invite.findOne({ _id: inviteId, tenantId }).select('+token');
  if (!invite) throw Object.assign(new Error('Invite not found'), { statusCode: 404 });

  if (invite.status !== 'pending') {
    throw Object.assign(
      new Error(`Cannot get a link for an invite with status "${invite.status}"`),
      { statusCode: 409 }
    );
  }
  if (invite.expiresAt < new Date()) {
    throw Object.assign(new Error('Invite has expired'), { statusCode: 410 });
  }

  return { acceptUrl: `${clientUrl()}/invite/accept?token=${invite.token}` };
};

/** Verify a token without accepting — used by the frontend to render the accept form */
export const verifyInviteToken = async (token: string) => {
  // Find by token (select:false field — must explicitly select it)
  const invite = await Invite.findOne({ token }).select('+token');

  if (!invite) throw Object.assign(new Error('Invite not found or already used'), { statusCode: 404 });
  if (invite.isExpired()) throw Object.assign(new Error('Invite has expired or been revoked'), { statusCode: 410 });

  // Populate separately after the validity check to avoid type gymnastics
  const tenant  = await Tenant.findById(invite.tenantId).select('name slug logoUrl').lean();
  const inviter = await User.findById(invite.invitedBy).select('fullName').lean();

  return {
    email:      invite.email,
    role:       invite.role,
    expiresAt:  invite.expiresAt,
    tenant:     tenant ?? null,
    invitedBy:  inviter?.fullName ?? 'A team member',
  };
};

/** Accept an invite — creates user account if needed, adds to tenant, returns JWT */
export const acceptInvite = async (input: AcceptInviteInput) => {
  const { token, fullName, password } = input;

  const invite = await Invite.findOne({ token }).select('+token');
  if (!invite) throw Object.assign(new Error('Invite not found or already used'), { statusCode: 410 });
  if (invite.isExpired()) throw Object.assign(new Error('Invite has expired or been revoked'), { statusCode: 410 });

  const tenantId = invite.tenantId.toString();
  const tenant   = await Tenant.findById(tenantId);
  if (!tenant || !tenant.isActive) {
    throw Object.assign(new Error('Workspace is no longer active'), { statusCode: 404 });
  }

  // Check if a user with this email already exists (could be on another tenant)
  let user = await User.findOne({ email: invite.email, tenantId });
  const isNewUser = !user;

  if (!user) {
    // New user — fullName and password required
    if (!fullName || !password) {
      throw Object.assign(
        new Error('fullName and password are required to create your account'),
        { statusCode: 400 }
      );
    }
    if (password.length < 8) {
      throw Object.assign(new Error('Password must be at least 8 characters'), { statusCode: 400 });
    }

    user = new User({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      fullName,
      email:    invite.email,
      password,
      role:     invite.role,
    });
    await user.save();
  }

  // Add to tenant members array (guard against duplicates)
  const alreadyMember = tenant.members.some(
    m => m.userId.toString() === user!._id.toString()
  );
  if (!alreadyMember) {
    tenant.members.push({ userId: user._id, role: invite.role, joinedAt: new Date() });
    await tenant.save();
    await invalidateTenantCache(tenantId);
  }

  // Mark invite accepted
  invite.status     = 'accepted';
  invite.acceptedAt = new Date();
  await invite.save();

  await createNotification({
    tenantId, userId: invite.invitedBy.toString(), type: 'invite.accepted',
    title: 'Invite accepted', message: `${user.fullName} (${user.email}) joined ${tenant.name}.`,
    link: '/team',
  }).catch(() => null);

  // Token issuance is the caller's job — the controller creates a device
  // session and calls issueSessionTokens, same as every other login path
  // (password/2FA/OAuth), so accepted invites appear in Session Management
  // and get a refresh token like any other sign-in.
  return {
    isNewUser,
    user:   toSafeUser(user),
    tenant: { id: tenant._id.toString(), name: tenant.name, slug: tenant.slug },
  };
};

/** List all invites for a tenant (pending + historical) */
export const listInvites = async (tenantId: string) => {
  // No pagination UI for this list (invite history is small in practice —
  // sendInvite revokes any prior pending invite for the same email before
  // creating a new one, so this only grows with genuinely distinct invites)
  // — capped defensively rather than left fully unbounded.
  return Invite.find({ tenantId })
    .populate('invitedBy', 'fullName email')
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
};

/** Revoke a pending invite — admin only */
export const revokeInvite = async (inviteId: string, tenantId: string, actorId: string) => {
  const invite = await Invite.findOne({ _id: inviteId, tenantId });
  if (!invite) throw Object.assign(new Error('Invite not found'), { statusCode: 404 });

  if (invite.status !== 'pending') {
    throw Object.assign(
      new Error(`Cannot revoke an invite with status "${invite.status}"`),
      { statusCode: 409 }
    );
  }

  invite.status = 'revoked';
  await invite.save();

  await recordAuditLog({
    tenantId, actorId, action: 'invite.revoked',
    targetType: 'Invite', targetId: invite._id.toString(),
    metadata: { email: invite.email },
  });

  return invite;
};

/** List all members of a tenant with their user details */
export const listMembers = async (tenantId: string) => {
  const tenant = await Tenant.findById(tenantId).lean();
  if (!tenant) throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  const userIds = tenant.members.map(m => m.userId);
  const users   = await User.find({ _id: { $in: userIds } })
    .select('fullName email avatar role isActive lastLoginAt')
    .lean();

  const userMap = new Map(users.map(u => [u._id.toString(), u]));

  return tenant.members.map(m => ({
    userId:   m.userId.toString(),
    role:     m.role,
    joinedAt: m.joinedAt,
    user:     userMap.get(m.userId.toString()) ?? null,
  }));
};

/** Change a member's role — admin only, cannot demote self */
export const updateMemberRole = async (
  tenantId:         string,
  targetUserId:     string,
  newRole:          InviteRole,
  requestingUserId: string
) => {
  if (targetUserId === requestingUserId) {
    throw Object.assign(new Error('You cannot change your own role'), { statusCode: 400 });
  }

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  const member = tenant.members.find(m => m.userId.toString() === targetUserId);
  if (!member) throw Object.assign(new Error('Member not found in workspace'), { statusCode: 404 });

  const previousRole = member.role;
  member.role = newRole;

  // Keep user's role field in sync with their tenant role
  await User.updateOne({ _id: targetUserId, tenantId }, { role: newRole });

  await tenant.save();
  await invalidateTenantCache(tenantId);

  await recordAuditLog({
    tenantId, actorId: requestingUserId, action: 'member.role_updated',
    targetType: 'User', targetId: targetUserId,
    metadata: { from: previousRole, to: newRole },
  });

  return { userId: targetUserId, newRole };
};

/** Remove a member — admin only, cannot remove the workspace owner */
export const removeMember = async (
  tenantId:         string,
  targetUserId:     string,
  requestingUserId: string
) => {
  if (targetUserId === requestingUserId) {
    throw Object.assign(new Error('You cannot remove yourself'), { statusCode: 400 });
  }

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw Object.assign(new Error('Workspace not found'), { statusCode: 404 });

  if (tenant.ownerId.toString() === targetUserId) {
    throw Object.assign(new Error('Cannot remove the workspace owner'), { statusCode: 403 });
  }

  const before = tenant.members.length;
  tenant.members = tenant.members.filter(
    m => m.userId.toString() !== targetUserId
  ) as typeof tenant.members;

  if (tenant.members.length === before) {
    throw Object.assign(new Error('Member not found in workspace'), { statusCode: 404 });
  }

  await tenant.save();
  await invalidateTenantCache(tenantId);

  // Deactivate the user so they cannot log in with stale tokens
  await User.updateOne({ _id: targetUserId, tenantId }, { isActive: false });

  await recordAuditLog({
    tenantId, actorId: requestingUserId, action: 'member.removed',
    targetType: 'User', targetId: targetUserId,
  });

  return { userId: targetUserId, removed: true };
};
