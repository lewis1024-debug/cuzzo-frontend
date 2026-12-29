import { useEffect, useState } from 'react';
import userApi from '../api/userApi';

export default function useTurnstileEnabled() {
  const [enabled, setEnabled] = useState(null);

  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    const refresh = async () => {
      const request = ++latestRequest;
      try {
        const { data } = await userApi.get('/settings/public', { timeout: 15000 });
        if (typeof data.turnstileEnabled !== 'boolean') throw new Error('Invalid Turnstile setting');
        if (active && request === latestRequest) setEnabled(data.turnstileEnabled);
      } catch (error) {
        if (!active || request !== latestRequest) return;
        console.error('Could not load Cloudflare Turnstile setting:', error);
        setEnabled(true);
      }
    };

    refresh();
    const interval = window.setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      latestRequest++;
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  return enabled;
}
