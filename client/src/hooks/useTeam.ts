import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import {
  fetchTeam, sendInvite, revokeInvite,
  updateMemberRole, removeMember, updateTenant, clearTeamError,
} from '../store/slices/teamSlice';
import type { MemberRole, TenantSettings } from '../types/team.types';

export const useTeam = () => {
  const dispatch = useDispatch<AppDispatch>();
  const state    = useSelector((s: RootState) => s.team);

  return {
    ...state,
    fetchTeam:        ()                                                   => dispatch(fetchTeam()),
    sendInvite:       (email: string, role: MemberRole)                   => dispatch(sendInvite({ email, role })),
    revokeInvite:     (id: string)                                        => dispatch(revokeInvite(id)),
    updateMemberRole: (userId: string, role: MemberRole)                  => dispatch(updateMemberRole({ userId, role })),
    removeMember:     (userId: string)                                     => dispatch(removeMember(userId)),
    updateTenant:     (data: { name?: string; logoUrl?: string; settings?: Partial<TenantSettings> }) =>
                        dispatch(updateTenant(data)),
    clearError:       ()                                                   => dispatch(clearTeamError()),
  };
};
