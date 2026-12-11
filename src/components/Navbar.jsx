import { NavLink } from 'react-router-dom';
import { FaComments, FaCog, FaFire, FaHeart, FaUser } from 'react-icons/fa';
import { useEffect, useState } from 'react';
import './Navbar.css';
import { getUnreadMessagesCount, syncUnreadStateFromChats } from '../utils/chatState';

const API_URL = `${(import.meta.env.VITE_API_URL || (import.meta.env.PROD
  ? 'https://cuzzo-backend.onrender.com'
  : 'http://localhost:5000')).replace(/\/$/, '')}/api`;

function Navbar() {
  const [clicked, setClicked] = useState(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const newMatchesCount = 0; // Later connect to API

  useEffect(() => {
    let hasSyncedUnreadFromServer = false;
    const syncUnreadCount = () => {
      if (hasSyncedUnreadFromServer) {
        setUnreadChatCount(getUnreadMessagesCount());
      }
    };

    const refreshChatsFromServer = async () => {
      const token = localStorage.getItem('token');
      if (!token) return;

      try {
        const res = await fetch(`${API_URL}/chats`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error(`Failed to load chats (${res.status})`);
        const data = await res.json();
        if (Array.isArray(data)) {
          syncUnreadStateFromChats(data);
          hasSyncedUnreadFromServer = true;
          setUnreadChatCount(getUnreadMessagesCount());
        }
      } catch (error) {
        console.error('Failed to refresh unread chat count:', error);
      }
    };

    refreshChatsFromServer();
    const intervalId = window.setInterval(refreshChatsFromServer, 12000);
    window.addEventListener('chat-state-updated', syncUnreadCount);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('chat-state-updated', syncUnreadCount);
    };
  }, []);

  const handleClick = (name) => {
    setClicked(name);
    setTimeout(() => setClicked(null), 200); // reset animation
  };

  return (
    <nav className="navbar">
      {/* SWIPE */}
      <NavLink
        to="/swipe"
        onClick={() => handleClick('swipe')}
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${clicked === 'swipe' ? 'tap' : ''}`}
      >
        <FaFire className="nav-icon" />
        <span className="nav-label">Swipe</span>
      </NavLink>

      {/* MATCHES */}
      <NavLink
        to="/matches"
        onClick={() => handleClick('matches')}
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${clicked === 'matches' ? 'tap' : ''}`}
      >
        <div className="nav-icon-wrapper">
          <FaHeart className="nav-icon" />
          {newMatchesCount > 0 && <span className="badge">{newMatchesCount}</span>}
        </div>
        <span className="nav-label">Matches</span>
      </NavLink>

      {/* CHATS - NEW BUTTON */}
      <NavLink
        to="/chats"
        onClick={() => handleClick('chats')}
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${clicked === 'chats' ? 'tap' : ''}`}
      >
        <div className="nav-icon-wrapper">
          <FaComments className="nav-icon" />
          {unreadChatCount > 0 && (
            <span className="badge">{unreadChatCount > 99 ? '99+' : unreadChatCount}</span>
          )}
        </div>
        <span className="nav-label">Chats</span>
      </NavLink>

      {/* PROFILE */}
      <NavLink
        to="/profile"
        onClick={() => handleClick('profile')}
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${clicked === 'profile' ? 'tap' : ''}`}
      >
        <FaUser className="nav-icon" />
        <span className="nav-label">Profile</span>
      </NavLink>
      <NavLink
        to="/settings"
        onClick={() => handleClick('settings')}
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${clicked === 'settings' ? 'tap' : ''}`}
      >
        <FaCog className="nav-icon" />
        <span className="nav-label">Settings</span>
      </NavLink>
    </nav>
  );
}

export default Navbar;