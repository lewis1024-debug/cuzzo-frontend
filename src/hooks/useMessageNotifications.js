import { useEffect, useRef } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { loadAppSettings } from '../utils/appSettings';
import { incrementUnreadConversation } from '../utils/chatState';
import { createMessageNotificationHandler, createMessageSound } from '../utils/messageNotifications';
import { connectSocket, disconnectSocket } from '../utils/socketClient';

export function useMessageNotifications(token, userId) {
  const { pathname } = useLocation();
  const activeConversation = useRef(null);
  activeConversation.current = matchPath('/chat/:userId', pathname)?.params.userId || null;

  useEffect(() => {
    if (!token || !userId) return undefined;
    const socket = connectSocket(token);
    const sound = createMessageSound();
    const handleNotification = createMessageNotificationHandler({
      currentUserId: userId,
      getActiveConversationId: () => activeConversation.current,
      getSettings: () => loadAppSettings(userId),
      playSound: sound.play,
      markUnread: incrementUnreadConversation
    });

    window.addEventListener('pointerdown', sound.unlock);
    window.addEventListener('keydown', sound.unlock);
    socket.on('new-message-notification', handleNotification);
    const heartbeat = () => {
      if (socket.connected) socket.emit('presence-heartbeat');
    };
    const heartbeatTimer = window.setInterval(heartbeat, 60_000);
    socket.on('connect', heartbeat);
    return () => {
      window.removeEventListener('pointerdown', sound.unlock);
      window.removeEventListener('keydown', sound.unlock);
      socket.off('new-message-notification', handleNotification);
      socket.off('connect', heartbeat);
      window.clearInterval(heartbeatTimer);
      sound.close();
      disconnectSocket();
    };
  }, [token, userId]);
}
