import { useLayoutEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { isInvalidSessionResponse } from '../utils/session';

export function useSessionExpiry() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  useLayoutEffect(() => {
    const handleError = (error) => {
      if (isInvalidSessionResponse(error, localStorage.getItem('token'))) {
        logout();
        navigate('/', { replace: true });
      }
      return Promise.reject(error);
    };

    const defaultInterceptor = axios.interceptors.response.use(undefined, handleError);
    const apiInterceptor = api.interceptors.response.use(undefined, handleError);
    return () => {
      axios.interceptors.response.eject(defaultInterceptor);
      api.interceptors.response.eject(apiInterceptor);
    };
  }, [logout, navigate]);
}
