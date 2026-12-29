import axios from 'axios';
import { apiBaseUrl } from '../apiConfig';

// Client for the normal app. It only ever sends the signed-in user's own token.
const userApi = axios.create({ baseURL: apiBaseUrl });

userApi.interceptors.request.use((config) => {
  const userToken = localStorage.getItem('token');
  if (userToken) config.headers.Authorization = `Bearer ${userToken}`;
  return config;
});

userApi.interceptors.response.use(undefined, (error) => {
  if (error.response?.status === 503 && error.response.data?.maintenanceMode === true) {
    window.dispatchEvent(new Event('cuzzo-maintenance-changed'));
  }
  return Promise.reject(error);
});

export default userApi;
