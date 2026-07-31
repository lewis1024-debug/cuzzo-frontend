import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import './Chat.css';
import { getProfileImage } from '../utils/avatar';

const API_URL = 'http://localhost:5000/api';

const Chats = () => {
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);

  const token = localStorage.getItem('token');
  const userData = JSON.parse(localStorage.getItem('user') || '{}');
  const myId = userData?._id;

  useEffect(() => {
    const fetchChats = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await axios.get(`${API_URL}/chats`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setChats(res.data || []);
      } catch (err) {
        console.error('Error fetching chats:', err);
        setChats([]);
      }
      setLoading(false);
    };
    fetchChats();
  }, [token]);

  if (loading) return <div className="chat-container"><p>Loading chats...</p></div>;

  return (
    <div className="chats-page">
      <h2 className="chats-title">Messages</h2>

      {chats.length === 0? (
        <div className="empty-state">
          <p>No conversations yet</p>
          <span>Match with someone and start chatting!</span>
        </div>
      ) : (
        <div className="chat-list">
          {chats.map((chat) => {
            const otherUser = chat.user || chat;
            const lastMessage = chat.lastMessage || {};
            const lastText = lastMessage.text || 'Start a conversation';
            const isMine = lastMessage.sender === myId;

            return (
              <Link to={`/chat/${otherUser._id}`} key={otherUser._id} className="chat-item">
                <img
                  src={getProfileImage(otherUser.profilePic, otherUser.name)}
                  alt={otherUser.name}
                  className="chat-avatar"
                />
                <div className="chat-info">
                  <div className="chat-top">
                    <h3>{otherUser.name}</h3>
                    <span className="chat-time">{chat.time || ''}</span>
                  </div>
                  <p className="last-message">
                    {isMine ? 'You: ' : ''}{lastText}
                  </p>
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