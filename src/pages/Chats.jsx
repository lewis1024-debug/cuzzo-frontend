import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import userApi from '../api/userApi';
import { apiBaseUrl as API_URL } from '../apiConfig';
import './Chat.css';
import { getProfileImage } from '../utils/avatar';
import { getConversationMeta, markConversationRead, syncUnreadStateFromChats } from '../utils/chatState';
import FunLoading from '../components/FunLoading';
import PresenceStatus from '../components/PresenceStatus';
import TypingIndicator from '../components/chat/TypingIndicator';
import '../components/chat/chat.css';
import { usePresenceStatuses } from '../hooks/usePresence';
import { connectSocket } from '../utils/socketClient';

const Chats = () => {
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [, setRefreshTick] = useState(0);
  const [typingUsers, setTypingUsers] = useState({});

  const token = localStorage.getItem('token');
  const userData = JSON.parse(localStorage.getItem('user') || '{}');
  const myId = userData?._id;

  const statuses = usePresenceStatuses(chats.map((chat) => (chat.user || chat)._id).sort());

  const sortedChats = [...chats].sort((a, b) => {
    const aTime = a?.lastMessageTime || a?.updatedAt || a?.createdAt || 0;
    const bTime = b?.lastMessageTime || b?.updatedAt || b?.createdAt || 0;
    return new Date(bTime) - new Date(aTime);
  });

  useEffect(() => {
    const handleRefresh = () => setRefreshTick((value) => value + 1);

    const fetchChats = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await userApi.get(`${API_URL}/chats`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const nextChats = res.data || [];
        setChats(nextChats);
        syncUnreadStateFromChats(nextChats);
      } catch (err) {
        console.error('Error fetching chats:', err);
        setChats([]);
      }
      setLoading(false);
    };

    if (!token) {
      setLoading(false);
      return undefined;
    }

    handleRefresh();
    fetchChats();
    const intervalId = window.setInterval(fetchChats, 12000);
    window.addEventListener('chat-state-updated', handleRefresh);

    const socket = connectSocket(token);
    const timers = new Map();
    const setTyping = (id, isTyping) => {
      window.clearTimeout(timers.get(id));
      if (isTyping) timers.set(id, window.setTimeout(() => setTyping(id, false), 5000));
      setTypingUsers((current) => ({ ...current, [id]: isTyping }));
    };
    const handlers = {
      'user:typing': ({ userId }) => setTyping(userId, true),
      'user:stoppedTyping': ({ userId }) => setTyping(userId, false),
      'receive-message': fetchChats,
      'new-message-notification': fetchChats,
      'message:edited': fetchChats,
      'message:deleted': fetchChats
    };
    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('chat-state-updated', handleRefresh);
      timers.forEach((timer) => window.clearTimeout(timer));
      Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
    };
  }, [token]);

  if (loading) return <div className="chat-container"><FunLoading active={loading} kind="chat" /></div>;

  return (
    <div className="chats-page">
      <h2 className="chats-title">Messages</h2>

      {sortedChats.length === 0? (
        <div className="empty-state">
          <p>No conversations yet</p>
          <span>Match with someone and start chatting!</span>
        </div>
      ) : (
        <div className="chat-list">
          {sortedChats.map((chat) => {
            const otherUser = chat.user || chat;
            const lastMessage = typeof chat.lastMessage === 'string'
              ? { text: chat.lastMessage, sender: chat.lastMessageSender }
              : chat.lastMessage || {};
            const lastText = lastMessage.text || 'Start a conversation';
            const isMine = lastMessage.sender === myId;
            const previewText = lastText;
            const previewTime = chat.lastMessageTime || '';
            const unreadCount = getConversationMeta(otherUser._id).unreadCount || 0;

            return (
              <Link
                to={`/chat/${otherUser._id}`}
                key={otherUser._id}
                className={`chat-item ${unreadCount > 0 ? 'has-unread' : ''}`}
                onClick={() => markConversationRead(otherUser._id)}
              >
                <img
                  src={getProfileImage(otherUser.profilePic, otherUser.name)}
                  alt={otherUser.name}
                  className="chat-avatar"
                />
                <div className="chat-info">
                  <div className="chat-top">
                    <h3>{otherUser.name}</h3>
                    <span className="chat-time">{previewTime ? new Date(previewTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</span>
                  </div>
                  <PresenceStatus status={statuses[otherUser._id]} />
                  <div className="chat-preview-row">
                    <p className="last-message">
                      {typingUsers[otherUser._id]
                        ? <TypingIndicator name={otherUser.name} />
                        : <>{isMine ? 'You: ' : ''}{previewText}</>}
                    </p>
                    {unreadCount > 0 && (
                      <span className="unread-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Chats;