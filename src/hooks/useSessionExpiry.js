import { useLayoutEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import userApi from '../api/userApi';
import { useAuth } from '../context/AuthContext';
import { isInvalidSessionResponse } from '../utils/session';
import { useSessionHeartbeat } from './useSessionHeartbeat';

export function useSessionExpiry() {
  const { logout, token } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onLandingPage = pathname === '/' || pathname === '/landing';

  useLayoutEffect(() => {
    const handleError = (error) => {
      if (isInvalidSessionResponse(error, localStorage.getItem('token'))) {
        logout();
        navigate('/', { replace: true });
      }
      return Promise.reject(error);
    };

    const interceptor = userApi.interceptors.response.use(undefined, handleError);
    return () => userApi.interceptors.response.eject(interceptor);
  }, [logout, navigate]);

  // A 401 that survives userApi's one refresh attempt is handled by the interceptor above.
  useSessionHeartbeat(onLandingPage ? null : token);
}
