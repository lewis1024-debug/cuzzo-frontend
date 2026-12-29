import { useEffect } from 'react';
import userApi from '../api/userApi';
import { ACTIVITY_KEY, IDLE_LIMIT_MS } from './useInactivityLogout';

const HEARTBEAT_MS = 60 * 1000;

// Login can issue a token without a session record. There is nothing to extend, and the server would answer 401.
const lacksSessionRecord = (token) => {
  try {
    return !JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sid;
  } catch {
    return false;
  }
};

// Tells the server the session is in use. It never counts as user activity, and stops once the user is idle.
export function useSessionHeartbeat(token) {
  useEffect(() => {
    if (!token || lacksSessionRecord(token)) return undefined;
    let lastSent = 0;
    const beat = () => {
      const lastActivity = Number(localStorage.getItem(ACTIVITY_KEY)) || Date.now();
      if (Date.now() - lastActivity >= IDLE_LIMIT_MS) return;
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
  }, [token]);
}
