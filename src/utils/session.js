export function isInvalidSessionResponse(error, currentToken) {
  const authorization = error.config?.headers?.Authorization;
  const requestToken = typeof authorization === 'string' && authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : null;
  return error.response?.status === 401 && Boolean(requestToken) && requestToken === currentToken;
}
