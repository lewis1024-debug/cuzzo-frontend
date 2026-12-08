import { io } from 'socket.io-client';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

let socket = null;
let activeUserId = null;

export const connectSocket = (userId) => {
  const token = localStorage.getItem('token');
  if (!token || !userId) {
    disconnectSocket();
    return null;
  }

  if (socket && socket.connected && activeUserId === userId) {
    return socket;
  }

  if (socket) {
    socket.disconnect();
  }

  socket = io(API_URL, { transports: ['websocket'] });
  activeUserId = userId;
  socket.on('connect', () => {
    socket.emit('register-user', userId);
  });

  if (socket.connected) {
    socket.emit('register-user', userId);
  }

  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  activeUserId = null;
};
