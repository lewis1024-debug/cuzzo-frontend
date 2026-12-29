import { getTurnstileEnabled } from '../services/appSettings.js';

export default async function verifyTurnstile(req, res, next) {
  const token = req.body?.turnstileToken ?? req.body?.['cf-turnstile-response'];
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const reject = () => res.status(403).json({ message: 'Turnstile verification failed' });

  if (typeof token !== 'string' || !token.trim()) {
    return res.status(400).json({ message: 'Turnstile token required' });
  }
  if (token.length > 2048) return reject();
  if (!secret) {
    console.error('Turnstile secret is not configured.');
    return reject();
  }

  try {
    const body = new URLSearchParams({ secret, response: token });
    if (req.ip) body.set('remoteip', req.ip);
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(10000)
    });
    const result = await response.json();
    if (!response.ok || result.success !== true) {
      const errorCodes = Array.isArray(result['error-codes'])
        ? result['error-codes'].filter((code) => typeof code === 'string').slice(0, 10)
        : [];
      console.error('Cloudflare Turnstile verification rejected:', {
        status: response.status,
        errorCodes
      });
      return reject();
    }
    return next();
  } catch {
    console.error('Turnstile verification service could not be reached.');
    return reject();
  }
}

export async function verifyTurnstileWhenEnabled(req, res, next) {
  let enabled;
  try {
    enabled = await getTurnstileEnabled();
  } catch (error) {
    console.error('Could not load Cloudflare Turnstile setting:', error);
    return res.status(503).json({ message: 'Could not check verification settings' });
  }
  if (!enabled) return next();
  return verifyTurnstile(req, res, next);
}
