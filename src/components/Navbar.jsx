import { NavLink } from 'react-router-dom';
import { FaBell, FaComments, FaCog, FaFire, FaHeart, FaUser } from 'react-icons/fa';
import { useEffect, useState } from 'react';
import axios from 'axios';
import api from '../api';
import { apiBaseUrl as API_URL } from '../apiConfig';
import './Navbar.css';
import { getUnreadMessagesCount, syncUnreadStateFromChats } from '../utils/chatState';

function Navbar() {
  const [clicked, setClicked] = useState(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [newMatchesCount, setNewMatchesCount] = useState(0);
  const [alertCount, setAlertCount] = useState(0);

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
        const res = await axios.get(`${API_URL}/chats`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = res.data;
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

  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    const refreshMatches = async () => {
      const requestId = ++latestRequest;
      try {
        const response = await api.get('/matches');
        if (active && requestId === latestRequest && Array.isArray(response.data)) {
          setNewMatchesCount(response.data.filter((match) => match.isNew).length);
        }
      } catch (error) {
        console.error('Failed to refresh new matches:', error);
      }
    };

    refreshMatches();
    const intervalId = window.setInterval(refreshMatches, 12000);
    window.addEventListener('match-state-updated', refreshMatches);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('match-state-updated', refreshMatches);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const refreshAlerts = async () => {
      try {
        const { data } = await api.get('/notifications');
        if (active) setAlertCount(data.unreadCount || 0);
      } catch (error) {
        console.error('Failed to refresh alerts:', error);
      }
    };

    refreshAlerts();
    const intervalId = window.setInterval(refreshAlerts, 20000);
    window.addEventListener('alerts-updated', refreshAlerts);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('alerts-updated', refreshAlerts);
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
        aria-label={newMatchesCount ? `Matches, ${newMatchesCount} new` : 'Matches'}
        onClick={() => handleClick('matches')}
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${clicked === 'matches' ? 'tap' : ''}`}
      >
        <div className="nav-icon-wrapper">
          <FaHeart className="nav-icon" />
          {newMatchesCount > 0 && <span className="badge">{newMatchesCount > 99 ? '99+' : newMatchesCount}</span>}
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

      {/* ALERTS */}
      <NavLink
        to="/alerts"
        aria-label={alertCount ? `Alerts, ${alertCount} unread` : 'Alerts'}
        onClick={() => handleClick('alerts')}
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''} ${clicked === 'alerts' ? 'tap' : ''}`}
      >
        <div className="nav-icon-wrapper">
          <FaBell className="nav-icon" />
          {alertCount > 0 && <span className="badge">{alertCount > 99 ? '99+' : alertCount}</span>}
        </div>
        <span className="nav-label">Alerts</span>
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