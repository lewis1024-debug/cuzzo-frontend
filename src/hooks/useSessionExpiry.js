import { useLayoutEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import userApi from '../api/userApi';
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

    const interceptor = userApi.interceptors.response.use(undefined, handleError);
    return () => userApi.interceptors.response.eject(interceptor);
  }, [logout, navigate]);
}
