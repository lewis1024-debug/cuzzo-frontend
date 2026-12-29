import { useEffect, useState } from 'react';
import api from '../api/userApi';

export const USERNAME_HINT = 'Use 3–20 letters and numbers, including at least one of each.';
export const normalizeUsername = (value) => value.trim().toLowerCase();
export const isValidUsername = (value) => /^(?=.*[a-z])(?=.*\d)[a-z\d]{3,20}$/.test(value);

export default function useUsernameAvailability(value) {
  const username = normalizeUsername(value);
  const [result, setResult] = useState({ username: '', status: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isValidUsername(username)) return undefined;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await api.get('/usernames/availability', {
          params: { username },
          signal: controller.signal
        });
        if (active) setResult({ username, status: response.data.available ? 'available' : 'taken' });
      } catch (error) {
        if (active) setResult({ username, status: 'error', message: error.response?.data?.message || 'Could not check availability. Please try again.' });
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [username, attempt]);

  const retry = () => {
    setResult({ username: '', status: 'idle' });
    setAttempt((current) => current + 1);
  };
  if (!username) return { status: 'idle', retry };
  if (!isValidUsername(username)) return { status: 'invalid', retry };
  return { ...(result.username === username ? result : { status: 'checking' }), retry };
}
