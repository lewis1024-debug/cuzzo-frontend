export function resolveApiOrigin(env) {
  const url = env.PROD
    ? 'https://cuzzo-backend.onrender.com'
    : (env.VITE_API_URL || 'http://localhost:5000');
  return url.replace(/\/+$/, '').replace(/\/api$/, '');
}

export const apiOrigin = resolveApiOrigin(import.meta.env ?? {});
export const apiBaseUrl = `${apiOrigin}/api`;
