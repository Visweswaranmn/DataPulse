import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import { loginUser, verifyMfaLogin, registerUser, acceptInvite, logout, clearError } from '../store/slices/authSlice';
import type { LoginCredentials, RegisterCredentials } from '../types/auth.types';

export const useAuth = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { user, token, isLoading, error, isAuthenticated } = useSelector(
    (state: RootState) => state.auth
  );

  return {
    user,
    token,
    isLoading,
    error,
    isAuthenticated,
    login: (credentials: LoginCredentials) => dispatch(loginUser(credentials)),
    verifyMfaLogin: (args: { mfaToken: string; code: string; rememberMe?: boolean }) =>
      dispatch(verifyMfaLogin(args)),
    register: (data: RegisterCredentials) => dispatch(registerUser(data)),
    acceptInvite: (args: { token: string; fullName?: string; password?: string }) =>
      dispatch(acceptInvite(args)),
    logout: () => dispatch(logout()),
    clearError: () => dispatch(clearError()),
  };
};
