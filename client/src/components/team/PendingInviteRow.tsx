import { motion } from 'framer-motion';
import { Clock, X, Mail, RotateCcw, Link2, Loader2 } from 'lucide-react';
import RoleBadge from './RoleBadge';
import type { Invite } from '../../types/team.types';

interface Props {
  invite:        Invite;
  index:         number;
  isAdmin:       boolean;
  onRevoke:      (id: string) => void;
  onResend:      (email: string, role: Invite['role']) => void;
  /** Optional — only meaningful for pending invites (the copy-link action). */
  onCopyLink?:   (id: string) => void;
  isCopyingLink?: boolean;
}

const STATUS_META = {
  pending:  { color: 'text-amber-700',  bg: 'bg-amber-50',  label: 'Pending'  },
  accepted: { color: 'text-green-700',  bg: 'bg-green-50',  label: 'Accepted' },
  revoked:  { color: 'text-gray-500',   bg: 'bg-gray-100',  label: 'Revoked'  },
  expired:  { color: 'text-red-700',    bg: 'bg-red-50',    label: 'Expired'  },
};

const PendingInviteRow = ({ invite, index, isAdmin, onRevoke, onResend, onCopyLink, isCopyingLink }: Props) => {
  const meta    = STATUS_META[invite.status] ?? STATUS_META.pending;
  const isPending = invite.status === 'pending';
  const isExpiredOrRevoked = invite.status === 'expired' || invite.status === 'revoked';

  const daysLeft = isPending
    ? Math.max(0, Math.ceil((new Date(invite.expiresAt).getTime() - Date.now()) / 86400000))
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04 }}
      className="flex items-center gap-4 px-4 py-3 card shadow-soft group"
    >
      {/* Icon */}
      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${meta.bg}`}>
        <Mail className={`w-4 h-4 ${meta.color}`} />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-gray-900 text-sm font-medium truncate">{invite.email}</p>
        <p className="text-gray-400 text-xs mt-0.5">
          Invited {new Date(invite.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          {daysLeft !== null && ` · ${daysLeft}d remaining`}
        </p>
      </div>

      {/* Role */}
      <RoleBadge role={invite.role} size="sm" />

      {/* Status badge */}
      <span className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px]
        font-semibold ${meta.color} ${meta.bg}`}>
        {isPending && <Clock className="w-3 h-3" />}
        {meta.label}
      </span>

      {/* Admin actions */}
      {isAdmin && (
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {isExpiredOrRevoked && (
            <button
              onClick={() => onResend(invite.email, invite.role)}
              title="Re-invite"
              aria-label="Re-invite"
              className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {isPending && onCopyLink && (
            <button
              onClick={() => onCopyLink(invite._id)}
              disabled={isCopyingLink}
              title="Copy invite link"
              aria-label="Copy invite link"
              className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCopyingLink
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Link2 className="w-3.5 h-3.5" />}
            </button>
          )}
          {isPending && (
            <button
              onClick={() => onRevoke(invite._id)}
              title="Revoke invite"
              aria-label="Revoke invite"
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
};

export default PendingInviteRow;
