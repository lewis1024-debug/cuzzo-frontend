import { useEffect, useState } from 'react';
import api from '../api/userApi';

const REFRESH_MS = 30_000;

// Runs now, every 30s, and when the user comes back to the app. Returns the cleanup.
function keepFresh(refresh) {
  const onReturn = () => {
    if (document.visibilityState === 'visible') refresh();
  };
  refresh();
  const timer = window.setInterval(refresh, REFRESH_MS);
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('focus', onReturn);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onReturn);
    window.removeEventListener('focus', onReturn);
  };
}

export function useHeartbeat(token) {
  useEffect(() => {
    if (!token) return undefined;
    return keepFresh(() => {
      api.post('/users/heartbeat').catch((error) => console.error('Heartbeat failed:', error));
    });
  }, [token]);
}

// Ids without a known status are absent from the result, so nothing is assumed online.
export function usePresenceStatuses(userIds) {
  const [statuses, setStatuses] = useState({});
  const key = userIds.filter(Boolean).join(',');

  useEffect(() => {
    setStatuses({});
    if (!key) return undefined;
    let active = true;
    const stop = keepFresh(async () => {
      const entries = await Promise.all(key.split(',').map(async (id) => {
        try {
          return [id, (await api.get(`/users/${id}/status`)).data];
        } catch (error) {
          console.error('Could not load online status:', error);
          return [id, null];
        }
      }));
      if (active) setStatuses(Object.fromEntries(entries));
    });
    return () => {
      active = false;
      stop();
    };
  }, [key]);

  return statuses;
}
