import { authenticateSession } from '../utils/authSession.js';

export const SOCKET_RECHECK_MS = 15 * 60 * 1000;

// A socket is authenticated when it connects, so its session is checked again for as long as it stays open.
export function watchSocketSession(socket) {
  const timer = setInterval(async () => {
    try {
      // With a session record, the record decides: the handshake token may have expired since connecting.
      const auth = await authenticateSession(socket.handshake.auth.token, { allowExpired: Boolean(socket.data.sessionId) });
      if (!auth) socket.disconnect(true);
    } catch (error) {
      console.error('Could not recheck socket session:', error);
    }
  }, SOCKET_RECHECK_MS);
  socket.on('disconnect', () => clearInterval(timer));
}
