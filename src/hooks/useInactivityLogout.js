import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

export function useInactivityLogout() {
  const { logout } = useAuth();

  useEffect(() => {
    let timer;

    const doLogout = () => {
      logout();
      window.location.href = '/';
    };

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(doLogout, 15 * 60 * 1000); // 15 minutes in milliseconds
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, resetTimer));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, resetTimer));
    };
  }, [logout]);
}