export const getAuthErrorMessage = (err, fallback) => {
  const data = err?.response?.data;

  if (typeof data === 'string') {
    return data;
  }

  const message = data?.message || data?.error || data?.msg || err?.message;

  if (!message) {
    return fallback;
  }

  if (err?.response?.status) {
    return `${message} (Status ${err.response.status})`;
  }

  return message;
};
