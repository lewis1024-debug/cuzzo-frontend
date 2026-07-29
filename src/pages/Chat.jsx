import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { io } from 'socket.io-client';
import './Chat.css';

const API_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

const Chat = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [otherUser, setOtherUser] = useState(null);
  const [roomId, setRoomId] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [typingUser, setTypingUser] = useState('');
  const socket = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeout = useRef(null);
  const receivedIds = useRef(new Set()); // BLOCK DUPLICATES

  const userData = JSON.parse(localStorage.getItem('user'));
  const myId = userData?._id;
  const token = localStorage.getItem('token');

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (!myId ||!id) return;

    const room = [String(myId), String(id)].sort().join('_');
    setRoomId(room);

    const setupChat = async () => {
      try {
        const userRes = await axios.get(`${API_URL}/users/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setOtherUser(userRes.data);

        const msgRes = await axios.get(`${API_URL}/messages/${room}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setMessages(msgRes.data);
        receivedIds.current = new Set(msgRes.data.map(m => m._id));

        // KILL OLD SOCKET FIRST
        if (socket.current) {
          socket.current.disconnect();
        }

        // CONNECT NEW SOCKET
        socket.current = io(SOCKET_URL);
        socket.current.emit("user-online", myId);
        socket.current.emit("join-room", room);

        const handleReceiveMessage = (data) => {
          // BLOCK DUPLICATE
          if (receivedIds.current.has(data._id)) return;
          receivedIds.current.add(data._id);

          if (data.sender === myId) {
            // Replace temp message
            setMessages(prev => prev.map(msg => 
              msg._id.startsWith('temp-') && msg.text === data.text? data : msg
            ));
          } else {
            setMessages(prev => [...prev, data]);
          }
        };

        const handleStatusChange = ({ userId, isOnline, lastSeen }) => {
          if (userId === id) {
            setOtherUser(prev => ({...prev, isOnline, lastSeen }));
          }
        };

        const handleTyping = ({ userId, isTyping }) => {
          if (userId === id) {
            setIsTyping(isTyping);
            setTypingUser(otherUser?.name);
          }
        };

        // ATTACH LISTENERS
        socket.current.on("receive-message", handleReceiveMessage);
        socket.current.on("status-change", handleStatusChange);
        socket.current.on("typing", handleTyping);

      } catch (err) {
        console.error("Error setting up chat:", err);
      }
    };

    setupChat();

    // CLEANUP WHEN YOU LEAVE CHAT
    return () => {
      if (socket.current) {
        socket.current.emit("user-offline", myId);
        socket.current.disconnect();
      }
    };
  }, [id, myId, token]); // Add dependencies

  const handleTyping = (e) => {
    setNewMessage(e.target.value);
    if (roomId) {
      socket.current.emit("typing", { room: roomId, userId: myId, isTyping: true });
      clearTimeout(typingTimeout.current);
      typingTimeout.current = setTimeout(() => {
        socket.current.emit("typing", { room: roomId, userId: myId, isTyping: false });
      }, 2000);
    }
  };

  const sendMessage = () => {
    if (newMessage.trim() === '' ||!roomId) return;

    const messageData = {
      room: roomId,
      sender: myId,
      receiver: id,
      text: newMessage,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const tempId = `temp-${Date.now()}`;
    const tempMsg = {...messageData, _id: tempId };
    setMessages(prev => [...prev, tempMsg]);

    socket.current.emit("send-message", messageData);
    setNewMessage('');
    socket.current.emit("typing", { room: roomId, userId: myId, isTyping: false });
  };

  const formatLastSeen = (date) => {
    if (!date) return 'recently';
    return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!otherUser) return <div className="chat-page">Loading chat...</div>

  return (
    <div className="chat-page">
      <div className="chat-header">
        <button onClick={() => navigate('/matches')} className="back-btn">←</button>
        <img
          src={otherUser.profilePic || `https://ui-avatars.com/api/?name=${otherUser.name}&background=ff4757&color=fff`}
          alt="profile"
          className="chat-profile-pic"
        />
        <div className="chat-header-info">
          <h2>{otherUser.name}</h2>
          <p className="status">
            {otherUser.isOnline? "Online" : `last seen ${formatLastSeen(otherUser.lastSeen)}`}
          </p>
        </div>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && <p className="no-messages">Say hi to {otherUser.name} 👋</p>}
        {messages.map((msg) => (
          <div key={msg._id} className={`message-bubble ${msg.sender === myId? "me" : "them"}`}>
            <p>{msg.text}</p>
            <span className="time">{msg.time}</span>
          </div>
        ))}
        {isTyping && (
          <div className="message-bubble them typing">
            <p>{typingUser} is typing<span>.</span><span>.</span><span>.</span></p>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-area">
        <input
          type="text"
          value={newMessage}
          onChange={handleTyping}
          onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
          placeholder="Type a message..."
        />
        <button onClick={sendMessage}>Send</button>
      </div>
    </div>
  );
};

export default Chat;