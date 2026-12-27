import { useEffect, useRef, useState } from 'react';

const siteKey = import.meta.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
let scriptPromise;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('Could not load verification'));
      };
      document.head.appendChild(script);
    }).catch((error) => {
      scriptPromise = undefined;
      throw error;
    });
  }
  return scriptPromise;
}

export default function Turnstile({ onVerify }) {
  const containerRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let widgetId;
    if (!siteKey) {
      setError('Verification is unavailable. Please contact support.');
      return undefined;
    }

    loadTurnstile().then(() => {
      if (!active) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token) => {
          if (!active) return;
          setError('');
          onVerify(token);
        },
        'expired-callback': () => {
          if (!active) return;
          onVerify('');
          setError('Verification expired. Please complete it again.');
        },
        'error-callback': () => {
          if (!active) return true;
          onVerify('');
          setError('Verification failed. Please try again.');
          return true;
        }
      });
    }).catch(() => {
      if (active) setError('Could not load verification. Please reload the page.');
    });

    return () => {
      active = false;
      if (widgetId !== undefined) window.turnstile.remove(widgetId);
    };
  }, [onVerify]);

  return (
    <div>
      <div ref={containerRef} />
      {error && <p className="auth-error" role="alert">{error}</p>}
    </div>
  );
}
