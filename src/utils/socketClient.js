import { io } from 'socket.io-client';
import { apiOrigin as API_URL } from '../apiConfig';

let socket = null;
let activeToken = null;

export const connectSocket = (token) => {
  if (!token) {
    disconnectSocket();
    return null;
  }

  if (socket && activeToken === token) {
    return socket;
  }

  if (socket) {
    socket.disconnect();
  }

  socket = io(API_URL, {
    transports: ['websocket'],
    // Read on every (re)connect, so a refreshed token is picked up.
    auth: (send) => send({ token: localStorage.getItem('token') || token })
  });
  const connection = socket;
  connection.on('disconnect', (reason) => {
    if (reason === 'io server disconnect' && socket === connection) {
      connection.connect();
    }
  });
  activeToken = token;
  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  activeToken = null;
};
