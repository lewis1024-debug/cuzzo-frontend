import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { io } from 'socket.io-client';
import './Chat.css';
import { getProfileImage } from '../utils/avatar';

function Chat() {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [otherUser, setOtherUser] = useState({});
  const [socket, setSocket] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [presence, setPresence] = useState('online');
  const { userId } = useParams();
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);
  const typingTimerRef = useRef(null);

  const API_URL = 'http://localhost:5000';
  const token = localStorage.getItem('token');
  const storedUser = JSON.parse(localStorage.getItem('user') || '{}');

  const isDuplicateMessage = (candidate, existing) => {
    if (!candidate || !existing) return false;
    if (candidate._id && existing._id && candidate._id === existing._id) return true;
    return (
      candidate.senderId === existing.senderId &&
      candidate.receiverId === existing.receiverId &&
      candidate.text === existing.text &&
      (candidate.createdAt || '') === (existing.createdAt || '')
    );
  };
  const decodedToken = token ? (() => {
    try {
      return JSON.parse(atob(token.split('.')[1]));
    } catch {
      return {};
    }
  })() : {};
  const myId = storedUser?._id || decodedToken.id || null;
  const roomId = [myId, userId].filter(Boolean).sort().join('_');
  const storageKey = `cuzzo-chat-${userId}`;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (!userId) return;

    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (saved.length) {
        setMessages(saved);
      }
    } catch {
      localStorage.removeItem(storageKey);
    }
  }, [storageKey, userId]);

  useEffect(() => {
    if (!userId) return;
    localStorage.setItem(storageKey, JSON.stringify(messages));
  }, [messages, storageKey, userId]);

  useEffect(() => {
    if (!token || !myId || !userId) return;

    const newSocket = io(API_URL, { transports: ['websocket'] });
    setSocket(newSocket);

    const fetchMessages = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/messages/${userId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        const loadedMessages = (res.data || []).map((msg) => ({
          ...msg,
          senderId: msg.senderId || msg.sender || null,
          receiverId: msg.receiverId || msg.receiver || null,
          text: msg.text || msg.message || ''
        }));

        setMessages(loadedMessages);
      } catch (err) {
        console.log('Failed to load chat', err);
      }
    };

    const fetchUser = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/users/all/${userId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setOtherUser(res.data || {});
      } catch (err) {
        console.log('Failed to load user', err);
      }
    };

    fetchMessages();
    fetchUser();
    newSocket.emit('join-room', roomId);

    newSocket.on('receive-message', (message) => {
      const normalized = {
        ...message,
        senderId: message.senderId || message.sender || null,
        receiverId: message.receiverId || message.receiver || null,
        text: message.text || message.message || ''
      };

      setMessages((prev) => {
        if (prev.some((existing) => isDuplicateMessage(normalized, existing))) {
          return prev;
        }
        return [...prev, normalized];
      });
    });

    newSocket.on('typing', ({ userId: typingUserId }) => {
      if (typingUserId !== myId) {
        setIsTyping(true);
        setPresence('typing');
      }
    });

    newSocket.on('stop-typing', ({ userId: typingUserId }) => {
      if (typingUserId !== myId) {
        setIsTyping(false);
        setPresence('online');
      }
    });

    return () => {
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      newSocket.disconnect();
    };
  }, [userId, token, myId, roomId]);

  const handleSend = () => {
    if (!newMessage.trim() || !socket || !myId || !userId) return;

    const messageData = {
      room: roomId,
      sender: myId,
      receiver: userId,
      senderId: myId,
      receiverId: userId,
      text: newMessage.trim()
    };

    socket.emit('send-message', messageData);
    socket.emit('stop-typing', { room: roomId, userId: myId });
    setNewMessage('');
    setIsTyping(false);
    setPresence('online');
  };

  const handleTyping = (e) => {
    setNewMessage(e.target.value);

    if (!socket || !myId || !userId) return;

    socket.emit('typing', { room: roomId, userId: myId });

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    typingTimerRef.current = setTimeout(() => {
      socket.emit('stop-typing', { room: roomId, userId: myId });
    }, 1400);
  };

  return (
    <div className="chat-page">
      <div className="chat-header">
        <button className="back-btn" onClick={() => navigate('/matches')}>
          ←
        </button>
        <img
          src={getProfileImage(otherUser.profilePic, otherUser.name || 'Chat')}
          alt={otherUser.name || 'Chat'}
          className="chat-profile-pic"
        />
        <div className="chat-header-info">
          <h2>{otherUser.name || 'Chat'}</h2>
          <p className="status">
            <span className={`status-dot ${presence === 'typing' ? 'typing' : 'online'}`} />
            {presence === 'typing' ? 'typing…' : 'Online now'}
          </p>
        </div>
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="empty-state">
            <p>No messages yet.</p>
            <span>Start the conversation with a friendly hello ✨</span>
          </div>
        ) : (
          messages.map((msg, i) => (
            <div
              key={msg._id || `${msg.senderId}-${msg.text}-${i}`}
              className={msg.senderId === myId ? 'message-bubble me' : 'message-bubble them'}
            >
              <p>{msg.text}</p>
              <span className="time">{msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}</span>
            </div>
          ))
        )}

        {isTyping && (
          <div className="message-bubble them typing-pill">
            <p>
              <span />
              <span />
              <span />
            </p>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-area">
        <input
          value={newMessage}
          onChange={handleTyping}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          onBlur={() => socket?.emit('stop-typing', { room: roomId, userId: myId })}
          placeholder="Write a message..."
        />
        <button onClick={handleSend}>Send</button>
      </div>
    </div>
  );
}

export default Chat;