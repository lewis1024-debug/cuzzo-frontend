import axios from 'axios';
import { apiBaseUrl } from './apiConfig';

const addAdminToken = (config) => {
  const token = sessionStorage.getItem('adminToken');
  if (!token) return config;
  const url = new URL(axios.getUri(config), window.location.href);
  const backend = new URL(apiBaseUrl);
  if (url.origin === backend.origin && (url.pathname === backend.pathname || url.pathname.startsWith(`${backend.pathname}/`))) {
    config.headers['X-Admin-Token'] = token;
  }
  return config;
};

axios.interceptors.request.use(addAdminToken);
const api = axios.create({
  baseURL: apiBaseUrl,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return addAdminToken(config);
});

export default api;