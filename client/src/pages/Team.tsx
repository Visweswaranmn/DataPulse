import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { UserPlus, Users, Mail } from 'lucide-react';
import { useTeam }         from '../hooks/useTeam';
import { useAuth }         from '../hooks/useAuth';
import { teamApi }         from '../api/team.api';
import DashboardLayout     from '../components/common/DashboardLayout';
import { RowsSkeleton }    from '../components/common/Skeletons';
import SectionHeading      from '../components/common/SectionHeading';
import MemberCard          from '../components/team/MemberCard';
import PendingInviteRow    from '../components/team/PendingInviteRow';
import InviteForm          from '../components/team/InviteForm';
import type { MemberRole, Invite } from '../types/team.types';

// RTK's `PayloadAction` union returned by a dispatched thunk doesn't narrow
// `.payload` from a `meta.requestStatus === 'fulfilled'` check (a known RTK
// typing gap — `AsyncThunk.fulfilled.match(...)` would narrow it properly,
// but that'd diverge from every other handler in this file, which all use
// the requestStatus check). The branch below is only reached when the
// dispatch genuinely fulfilled, so this assertion reflects a runtime-true
// invariant, not a guess.
interface SendInviteFulfilled {
  invite:          Invite;
  acceptUrl:       string;
  emailConfigured: boolean;
}

/** Copies text to the clipboard and surfaces the standard success/error toasts. */
const copyInviteLink = async (acceptUrl: string, successMessage: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(acceptUrl);
    toast.success(successMessage);
    return true;
  } catch {
    toast.error('Could not copy invite link — copy it manually');
    return false;
  }
};

const Team = () => {
  const { user }  = useAuth();
  const {
    members, invites, isLoading, error,
    fetchTeam, sendInvite, revokeInvite, updateMemberRole, removeMember, clearError,
  } = useTeam();

  const [showInviteForm, setShowInviteForm] = useState(false);
  const [copyingId, setCopyingId] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    fetchTeam();
  }, []);

  useEffect(() => {
    if (error) { toast.error(error); clearError(); }
  }, [error]);

  const handleSendInvite = async (email: string, role: MemberRole) => {
    const result = await sendInvite(email, role);
    if (result.meta.requestStatus === 'fulfilled') {
      const { acceptUrl, emailConfigured } = result.payload as SendInviteFulfilled;
      if (emailConfigured) {
        toast.success(`Invite sent to ${email}`);
      } else {
        // No real email provider configured (local dev) — the invite was
        // still created, but it can never arrive by email, so hand the
        // admin the link directly instead of leaving them to hunt for it.
        await copyInviteLink(acceptUrl, 'No email provider configured — invite link copied to clipboard');
      }
      setShowInviteForm(false);
    } else {
      throw result;
    }
  };

  const handleRoleChange = async (userId: string, role: MemberRole) => {
    const result = await updateMemberRole(userId, role);
    if (result.meta.requestStatus === 'fulfilled') {
      toast.success('Role updated');
    } else {
      toast.error('Failed to update role');
    }
  };

  const handleRemove = async (userId: string) => {
    const result = await removeMember(userId);
    if (result.meta.requestStatus === 'fulfilled') {
      toast.success('Member removed');
    } else {
      toast.error('Failed to remove member');
    }
  };

  const handleRevoke = async (id: string) => {
    const result = await revokeInvite(id);
    if (result.meta.requestStatus === 'fulfilled') {
      toast.success('Invite revoked');
    } else {
      toast.error('Failed to revoke invite');
    }
  };

  const handleResend = async (email: string, role: MemberRole) => {
    const result = await sendInvite(email, role);
    if (result.meta.requestStatus === 'fulfilled') {
      const { acceptUrl, emailConfigured } = result.payload as SendInviteFulfilled;
      if (emailConfigured) {
        toast.success(`Re-invite sent to ${email}`);
      } else {
        await copyInviteLink(acceptUrl, 'No email provider configured — invite link copied to clipboard');
      }
    } else {
      toast.error('Failed to re-invite');
    }
  };

  const handleCopyLink = async (id: string) => {
    setCopyingId(id);
    try {
      const res = await teamApi.getInviteLink(id);
      await copyInviteLink(res.data.data.acceptUrl, 'Invite link copied to clipboard');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Failed to fetch invite link');
    } finally {
      setCopyingId(null);
    }
  };

  const pendingInvites = invites.filter(i => i.status === 'pending');
  const historyInvites = invites.filter(i => i.status !== 'pending');

  return (
    <DashboardLayout
      title="Team"
      subtitle="Manage workspace members and invitations"
      actions={
        isAdmin && (
          <button
            onClick={() => setShowInviteForm(v => !v)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Invite Member
          </button>
        )
      }
    >
      <div className="max-w-3xl mx-auto space-y-8">

        {/* Invite form */}
        <AnimatePresence>
          {showInviteForm && isAdmin && (
            <InviteForm
              onSend={handleSendInvite}
              onCancel={() => setShowInviteForm(false)}
            />
          )}
        </AnimatePresence>

        {isLoading && members.length === 0 && (
          <section>
            <SectionHeading icon={Users} title="Members" />
            <RowsSkeleton rows={4} />
          </section>
        )}

        {/* Members section */}
        {!(isLoading && members.length === 0) && (
          <section>
            <SectionHeading icon={Users} title="Members" count={members.length} />
            {members.length === 0 ? (
              <div className="card shadow-soft p-8 text-center">
                <p className="text-gray-500 text-sm">No members yet.</p>
              </div>
            ) : (
              <div className="card shadow-soft divide-y divide-gray-100 overflow-hidden">
                {members.map((m, i) => (
                  <MemberCard
                    key={m.userId}
                    member={m}
                    index={i}
                    currentUserId={user?.id ?? ''}
                    isCurrentAdmin={isAdmin}
                    onRoleChange={handleRoleChange}
                    onRemove={handleRemove}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Pending invites */}
        {!isLoading && pendingInvites.length > 0 && (
          <section>
            <SectionHeading icon={Mail} title="Pending Invites" count={pendingInvites.length} />
            <div className="space-y-2">
              {pendingInvites.map((inv, i) => (
                <PendingInviteRow
                  key={inv._id}
                  invite={inv}
                  index={i}
                  isAdmin={isAdmin}
                  onRevoke={handleRevoke}
                  onResend={handleResend}
                  onCopyLink={handleCopyLink}
                  isCopyingLink={copyingId === inv._id}
                />
              ))}
            </div>
          </section>
        )}

        {/* Invite history */}
        {!isLoading && historyInvites.length > 0 && (
          <section>
            <SectionHeading icon={Mail} title="Invite History" />
            <div className="space-y-2">
              {historyInvites.map((inv, i) => (
                <PendingInviteRow
                  key={inv._id}
                  invite={inv}
                  index={i}
                  isAdmin={isAdmin}
                  onRevoke={handleRevoke}
                  onResend={handleResend}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Team;
