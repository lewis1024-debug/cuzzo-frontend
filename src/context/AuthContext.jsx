import { createContext, useCallback, useContext, useState } from 'react';
import api from '../api';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

const readStoredUser = () => {
  try {
    const savedUser = localStorage.getItem('user');
    return savedUser ? JSON.parse(savedUser) : null;
  } catch {
    return null;
  }
};

const persistAuth = (newUser, newToken) => {
  localStorage.setItem('token', newToken);
  localStorage.setItem('user', JSON.stringify(newUser));
  localStorage.setItem('myId', newUser?._id || '');
  localStorage.setItem('myName', newUser?.name || '');
  localStorage.setItem('cuzzo-last-activity', String(Date.now()));
};

const clearAuth = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('myId');
  localStorage.removeItem('myName');
  localStorage.removeItem('cuzzo-last-activity');
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [user, setUser] = useState(readStoredUser);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const login = useCallback((newUser, newToken) => {
    persistAuth(newUser, newToken);
    setIsLoggingOut(false);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const logout = useCallback(() => {
    const activeToken = localStorage.getItem('token');
    if (activeToken) {
      fetch(`${api.defaults.baseURL}/auth/session/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${activeToken}`,
          ...(sessionStorage.getItem('adminToken') ? { 'X-Admin-Token': sessionStorage.getItem('adminToken') } : {})
        },
        keepalive: true
      }).then((response) => {
        if (!response.ok && response.status !== 401) console.error('Could not revoke the server session:', response.status);
      }).catch((error) => console.error('Could not revoke the server session:', error));
    }
    clearAuth();
    setToken(null);
    setUser(null);
    setIsLoggingOut(true);
  }, []);

  const finishLogout = useCallback(() => setIsLoggingOut(false), []);

  const updateUser = useCallback((updatedUser) => {
    if (!updatedUser) return;
    localStorage.setItem('user', JSON.stringify(updatedUser));
    localStorage.setItem('myId', updatedUser._id || '');
    localStorage.setItem('myName', updatedUser.name || '');
    setUser(updatedUser);
  }, []);

  return (
    <AuthContext.Provider value={{ token, user, login, logout, finishLogout, isLoggingOut, updateUser, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
};