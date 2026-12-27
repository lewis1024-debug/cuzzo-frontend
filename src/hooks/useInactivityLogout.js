import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const INACTIVITY_LIMIT = 15 * 60 * 1000;
const ACTIVITY_KEY = 'cuzzo-last-activity';

export function useInactivityLogout() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) return undefined;
    let timer;

    const doLogout = () => {
      if (localStorage.getItem('token') !== token) return;
      logout();
      navigate('/', { replace: true });
    };

    const scheduleTimeout = () => {
      clearTimeout(timer);
      const lastActivity = Number(localStorage.getItem(ACTIVITY_KEY)) || Date.now();
      const remaining = INACTIVITY_LIMIT - (Date.now() - lastActivity);
      if (remaining <= 0) {
        doLogout();
      } else {
        timer = setTimeout(scheduleTimeout, remaining);
      }
    };

    const recordActivity = () => {
      const lastActivity = Number(localStorage.getItem(ACTIVITY_KEY)) || Date.now();
      if (Date.now() - lastActivity >= INACTIVITY_LIMIT) {
        doLogout();
        return;
      }
      if (Date.now() - lastActivity < 1000) return;
      localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
      scheduleTimeout();
    };

    const handleStorage = (event) => {
      if (event.key === ACTIVITY_KEY && event.newValue) scheduleTimeout();
      if (event.key === 'token' && !event.newValue && !localStorage.getItem('token')) {
        logout();
        navigate('/', { replace: true });
      }
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((event) => window.addEventListener(event, recordActivity));
    window.addEventListener('storage', handleStorage);
    if (!localStorage.getItem(ACTIVITY_KEY)) localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    scheduleTimeout();

    return () => {
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, recordActivity));
      window.removeEventListener('storage', handleStorage);
    };
  }, [token, logout, navigate]);
}
