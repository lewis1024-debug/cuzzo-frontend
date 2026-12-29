import { io } from 'socket.io-client';
import { apiOrigin as API_URL } from '../apiConfig';

let socket = null;
let activeToken = null;
let activeAdminToken = null;

export const connectSocket = (token) => {
  if (!token) {
    disconnectSocket();
    return null;
  }

  const adminToken = sessionStorage.getItem('adminToken');
  if (socket && activeToken === token && activeAdminToken === adminToken) {
    return socket;
  }

  if (socket) {
    socket.disconnect();
  }

  socket = io(API_URL, { transports: ['websocket'], auth: { token, adminToken } });
  const connection = socket;
  connection.on('disconnect', (reason) => {
    if (reason === 'io server disconnect' && socket === connection) {
      connection.auth.adminToken = sessionStorage.getItem('adminToken');
      connection.connect();
    }
  });
  activeToken = token;
  activeAdminToken = adminToken;
  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  activeToken = null;
  activeAdminToken = null;
};
