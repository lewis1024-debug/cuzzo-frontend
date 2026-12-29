import { useEffect, useLayoutEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import userApi from '../api/userApi';
import { useAuth } from '../context/AuthContext';
import { isInvalidSessionResponse } from '../utils/session';

const HEARTBEAT_MS = 60 * 1000;

// Login can issue a token without a session record. There is nothing to extend, and the server would answer 401.
const lacksSessionRecord = (token) => {
  try {
    return !JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sid;
  } catch {
    return false;
  }
};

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

  // The server ends a session after 15 idle minutes unless the app reports in.
  // A 401 here is handled by the interceptor above; other failures wait for the next beat.
  useEffect(() => {
    if (!token || onLandingPage || lacksSessionRecord(token)) return undefined;
    let lastSent = 0;
    const beat = () => {
      lastSent = Date.now();
      userApi.post('/auth/session/activity')
        .catch((error) => console.error('Could not extend the session:', error));
    };
    const onActivity = () => {
      if (Date.now() - lastSent >= HEARTBEAT_MS) beat();
    };
    beat();
    const interval = window.setInterval(beat, HEARTBEAT_MS);
    window.addEventListener('click', onActivity);
    window.addEventListener('keydown', onActivity);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('click', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [token, onLandingPage]);
}
