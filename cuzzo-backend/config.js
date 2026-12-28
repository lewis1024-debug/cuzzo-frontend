export function getFrontendUrl() {
  const url = new URL(process.env.FRONTEND_URL || process.env.APP_URL || 'https://www.cuzzo.com.ng');
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Frontend URL must use HTTP or HTTPS');
  return url.origin;
}
