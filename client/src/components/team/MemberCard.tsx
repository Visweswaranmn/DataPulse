import { useState } from 'react';
import { motion } from 'framer-motion';
import { MoreVertical, Shield, Pencil, Trash2, Check } from 'lucide-react';
import RoleBadge from './RoleBadge';
import type { Member, MemberRole } from '../../types/team.types';

interface Props {
  member:           Member;
  currentUserId:    string;
  isCurrentAdmin:   boolean;
  index:            number;
  onRoleChange:     (userId: string, role: MemberRole) => void;
  onRemove:         (userId: string) => void;
}

const ROLES: MemberRole[] = ['viewer', 'editor', 'admin'];

const MemberCard = ({
  member, currentUserId, isCurrentAdmin, index, onRoleChange, onRemove,
}: Props) => {
  const [menuOpen,    setMenuOpen]    = useState(false);
  const [editingRole, setEditingRole] = useState(false);
  const [selectedRole, setSelectedRole] = useState<MemberRole>(member.role);

  const isSelf    = member.userId === currentUserId;
  const user      = member.user;
  const initials  = user?.fullName?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() ?? '?';

  const handleRoleSave = () => {
    if (selectedRole !== member.role) onRoleChange(member.userId, selectedRole);
    setEditingRole(false);
    setMenuOpen(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04 }}
      className="flex items-center gap-4 px-4 py-3.5 hover:bg-gray-50
        transition-colors group relative"
    >
      {/* Avatar */}
      <div className="w-10 h-10 rounded-full brand-gradient flex items-center
        justify-center text-white text-sm font-semibold shrink-0">
        {initials}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-gray-900 text-sm font-medium truncate">
            {user?.fullName ?? 'Unknown'}
          </p>
          {isSelf && (
            <span className="text-[10px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded font-semibold">You</span>
          )}
        </div>
        <p className="text-gray-500 text-xs truncate">{user?.email ?? member.userId}</p>
        <p className="text-gray-400 text-xs mt-0.5">
          Joined {new Date(member.joinedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
      </div>

      {/* Role (inline edit mode) */}
      {editingRole && !isSelf ? (
        <div className="flex items-center gap-2">
          <select
            value={selectedRole}
            onChange={e => setSelectedRole(e.target.value as MemberRole)}
            className="bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs text-gray-900 focus:outline-none focus:border-indigo-500"
          >
            {ROLES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
          </select>
          <button
            onClick={handleRoleSave}
            aria-label="Save role"
            className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <RoleBadge role={member.role} />
      )}

      {/* Actions menu (admin only, not for self) */}
      {isCurrentAdmin && !isSelf && !editingRole && (
        <div className="relative">
          <button
            onClick={() => setMenuOpen(v => !v)}
            aria-label="Member actions"
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors
              opacity-0 group-hover:opacity-100 focus:opacity-100"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <>
              {/* Click-outside overlay */}
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-gray-200
                rounded-xl shadow-lift overflow-hidden min-w-[160px]">
                <button
                  onClick={() => { setEditingRole(true); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" /> Change role
                </button>
                <button
                  onClick={() => { onRemove(member.userId); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove member
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Owner indicator */}
      {member.role === 'admin' && !isSelf && (
        <Shield className="w-4 h-4 text-gray-300 shrink-0" />
      )}
    </motion.div>
  );
};

export default MemberCard;
