import axios from 'axios';
import { apiBaseUrl } from '../apiConfig';

// Client for the Admin Panel. The admin token is only sent to /admin/* routes.
const adminApi = axios.create({ baseURL: apiBaseUrl });

adminApi.interceptors.request.use((config) => {
  const adminToken = sessionStorage.getItem('adminToken');
  if (adminToken && config.url?.startsWith('/admin/')) config.headers.Authorization = `Bearer ${adminToken}`;
  return config;
});

export default adminApi;
