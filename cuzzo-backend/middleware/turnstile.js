export default async function verifyTurnstile(req, res, next) {
  const token = req.body?.turnstileToken;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const reject = () => res.status(403).json({ message: 'Verification failed. Please try again.' });

  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return reject();
  if (!secret) {
    console.error('Turnstile secret is not configured.');
    return reject();
  }

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok || (await response.json()).success !== true) return reject();
    return next();
  } catch {
    console.error('Turnstile verification service could not be reached.');
    return reject();
  }
}
