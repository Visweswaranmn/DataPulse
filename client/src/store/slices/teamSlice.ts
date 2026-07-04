import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { teamApi } from '../../api/team.api';
import type { TeamState, MemberRole, TenantSettings } from '../../types/team.types';

const initial: TeamState = {
  members:   [],
  invites:   [],
  tenant:    null,
  isLoading: false,
  isSaving:  false,
  error:     null,
};

const msg = (err: unknown, fb: string) => {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? fb;
};

// ── Thunks ────────────────────────────────────────────────────────

export const fetchTeam = createAsyncThunk('team/fetchTeam', async (_: void, { rejectWithValue }) => {
  try {
    const [membersRes, invitesRes, tenantRes] = await Promise.all([
      teamApi.listMembers(),
      teamApi.listInvites(),
      teamApi.getMyTenant(),
    ]);
    return {
      members: membersRes.data.data.members,
      invites: invitesRes.data.data.invites,
      tenant:  tenantRes.data.data.tenant,
    };
  } catch (err) { return rejectWithValue(msg(err, 'Failed to load team data')); }
});

export const sendInvite = createAsyncThunk(
  'team/sendInvite',
  async ({ email, role }: { email: string; role: MemberRole }, { rejectWithValue }) => {
    try {
      const res = await teamApi.sendInvite(email, role);
      const { acceptUrl, emailConfigured, ...invite } = res.data.data.invite;
      return { invite, acceptUrl, emailConfigured };
    } catch (err) { return rejectWithValue(msg(err, 'Failed to send invite')); }
  }
);

export const revokeInvite = createAsyncThunk(
  'team/revokeInvite',
  async (id: string, { rejectWithValue }) => {
    try {
      await teamApi.revokeInvite(id);
      return id;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to revoke invite')); }
  }
);

export const updateMemberRole = createAsyncThunk(
  'team/updateMemberRole',
  async ({ userId, role }: { userId: string; role: MemberRole }, { rejectWithValue }) => {
    try {
      const res = await teamApi.updateMemberRole(userId, role);
      return res.data.data.result;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to update role')); }
  }
);

export const removeMember = createAsyncThunk(
  'team/removeMember',
  async (userId: string, { rejectWithValue }) => {
    try {
      await teamApi.removeMember(userId);
      return userId;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to remove member')); }
  }
);

export const updateTenant = createAsyncThunk(
  'team/updateTenant',
  async (
    data: { name?: string; logoUrl?: string; settings?: Partial<TenantSettings> },
    { rejectWithValue }
  ) => {
    try {
      const res = await teamApi.updateTenant(data);
      return res.data.data.tenant;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to update workspace')); }
  }
);

// ── Slice ─────────────────────────────────────────────────────────

const teamSlice = createSlice({
  name: 'team',
  initialState: initial,
  reducers: {
    clearTeamError(state) { state.error = null; },
  },
  extraReducers: (b) => {
    // fetchTeam
    b.addCase(fetchTeam.pending,   (s) => { s.isLoading = true; s.error = null; })
     .addCase(fetchTeam.fulfilled, (s, a) => {
       s.isLoading = false;
       s.members   = a.payload.members;
       s.invites   = a.payload.invites;
       s.tenant    = a.payload.tenant;
     })
     .addCase(fetchTeam.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

    // sendInvite
     .addCase(sendInvite.fulfilled, (s, a) => {
       s.invites = [a.payload.invite, ...s.invites];
     })

    // revokeInvite
     .addCase(revokeInvite.fulfilled, (s, a) => {
       s.invites = s.invites.map(i =>
         i._id === a.payload ? { ...i, status: 'revoked' as const } : i
       );
     })

    // updateMemberRole
     .addCase(updateMemberRole.fulfilled, (s, a) => {
       s.members = s.members.map(m =>
         m.userId === a.payload.userId ? { ...m, role: a.payload.newRole } : m
       );
     })

    // removeMember
     .addCase(removeMember.fulfilled, (s, a) => {
       s.members = s.members.filter(m => m.userId !== a.payload);
     })

    // updateTenant
     .addCase(updateTenant.pending,   (s) => { s.isSaving = true; s.error = null; })
     .addCase(updateTenant.fulfilled, (s, a) => { s.isSaving = false; s.tenant = a.payload; })
     .addCase(updateTenant.rejected,  (s, a) => { s.isSaving = false; s.error = a.payload as string; });
  },
});

export const { clearTeamError } = teamSlice.actions;
export default teamSlice.reducer;
