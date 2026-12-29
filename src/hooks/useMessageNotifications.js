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

    const markDelivered = (notification) => {
      if (notification?.messageId) socket.emit('message-delivered', { messageId: notification.messageId });
    };

    window.addEventListener('pointerdown', sound.unlock);
    window.addEventListener('keydown', sound.unlock);
    socket.on('new-message-notification', handleNotification);
    socket.on('new-message-notification', markDelivered);
    return () => {
      window.removeEventListener('pointerdown', sound.unlock);
      window.removeEventListener('keydown', sound.unlock);
      socket.off('new-message-notification', handleNotification);
      socket.off('new-message-notification', markDelivered);
      sound.close();
      disconnectSocket();
    };
  }, [token, userId]);
}
