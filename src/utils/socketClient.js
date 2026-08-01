import { io } from 'socket.io-client';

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

  socket = io('http://localhost:5000', { transports: ['websocket'] });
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
