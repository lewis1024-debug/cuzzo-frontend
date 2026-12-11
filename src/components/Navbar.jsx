import { NavLink, useNavigate } from 'react-router-dom';
import { FaFire, FaHeart, FaUser, FaSignOutAlt } from 'react-icons/fa';
import { useEffect, useState } from 'react';
import './Navbar.css';
import { FaComments } from 'react-icons/fa'; // for Chats
import { getUnreadMessagesCount, syncUnreadStateFromChats } from '../utils/chatState';

const API_URL = `${(import.meta.env.VITE_API_URL || (import.meta.env.PROD
  ? 'https://cuzzo-backend.onrender.com'
  : 'http://localhost:5000')).replace(/\/$/, '')}/api`;

function Navbar() {
  const navigate = useNavigate();
  const [clicked, setClicked] = useState(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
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

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login', { replace: true });
    window.location.reload();
  };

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

      {/* LOGOUT */}
      <button
        onClick={() => { handleClick('logout'); setShowLogoutConfirm(true); }}
        className={`nav-item logout ${clicked === 'logout' ? 'tap' : ''}`}
      >
        <FaSignOutAlt className="nav-icon" />
        <span className="nav-label">Logout</span>
      </button>

      {showLogoutConfirm && (
        <div className="logout-modal-backdrop" onClick={() => setShowLogoutConfirm(false)}>
          <div className="logout-modal" onClick={(event) => event.stopPropagation()}>
            <h3>Log out?</h3>
            <p>Are you sure you want to leave this session?</p>
            <div className="logout-actions">
              <button className="logout-cancel" onClick={() => setShowLogoutConfirm(false)}>Cancel</button>
              <button className="logout-confirm" onClick={() => { setShowLogoutConfirm(false); handleLogout(); }}>Yes, log out</button>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}

export default Navbar;