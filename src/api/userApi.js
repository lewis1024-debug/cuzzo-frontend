import axios from 'axios';
import { apiBaseUrl } from '../apiConfig';
import { isInvalidSessionResponse } from '../utils/session';

// Client for the normal app. It only ever sends the signed-in user's own token.
const userApi = axios.create({ baseURL: apiBaseUrl });
const refreshClient = axios.create({ baseURL: apiBaseUrl, timeout: 15000 });
let refreshing = null;
let replacedToken = null;

// Requests that fail together share one refresh.
const refreshUserToken = (expired) => {
  refreshing ||= refreshClient
    .post('/auth/session/refresh', null, { headers: { Authorization: `Bearer ${expired}` } })
    .then(({ data }) => {
      if (localStorage.getItem('token') !== expired) return;
      localStorage.setItem('token', data.token);
      replacedToken = expired;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
};

userApi.interceptors.request.use((config) => {
  const userToken = localStorage.getItem('token');
  if (userToken) config.headers.Authorization = `Bearer ${userToken}`;
  return config;
});

userApi.interceptors.response.use(undefined, async (error) => {
  if (error.response?.status === 503 && error.response.data?.maintenanceMode === true) {
    window.dispatchEvent(new Event('cuzzo-maintenance-changed'));
  }
  if (error.response?.status !== 401 || error.config?.retried) throw error;

  if (isInvalidSessionResponse(error, localStorage.getItem('token'))) {
    try {
      await refreshUserToken(localStorage.getItem('token'));
    } catch (refreshError) {
      // Refused: pass on the original 401, which signs the user out. Anything else is temporary.
      throw [401, 403, 404].includes(refreshError.response?.status) ? error : refreshError;
    }
  } else if (!replacedToken || error.config.headers.Authorization !== `Bearer ${replacedToken}`) {
    throw error;
  }
  return userApi({ ...error.config, retried: true });
});

export default userApi;
