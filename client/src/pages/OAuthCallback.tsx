import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import type { AppDispatch } from '../store';
import { setCredentials } from '../store/slices/authSlice';
import { authApi } from '../api/auth.api';
import { TOKEN_KEY, USER_KEY } from '../utils/constants';
import Loader from '../components/common/Loader';

/**
 * Lands here after a successful /api/auth/{provider}/callback redirect. The
 * backend puts only a short-lived access token in the query string — this
 * page exchanges it for the full user profile via GET /auth/me (reusing the
 * existing JWT flow) rather than trusting any user data embedded in the URL.
 */
const OAuthCallback = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const [searchParams] = useSearchParams();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const token = searchParams.get('token');
    const isNew = searchParams.get('new') === '1';

    if (!token) {
      toast.error('Sign-in failed — no token received');
      navigate('/login', { replace: true });
      return;
    }

    (async () => {
      try {
        localStorage.setItem(TOKEN_KEY, token);
        const res = await authApi.me();
        const user = res.data.data.user;
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        dispatch(setCredentials({ user, token }));

        toast.success(isNew ? 'Welcome to DataPulse!' : 'Signed in successfully');
        navigate(user.isSuperAdmin ? '/admin/dashboard' : '/dashboard', { replace: true });
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        toast.error('Sign-in failed — please try again');
        navigate('/login', { replace: true });
      }
    })();
  }, [searchParams, dispatch, navigate]);

  return <Loader fullPage label="Finishing sign-in…" />;
};

export default OAuthCallback;
