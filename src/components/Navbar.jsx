import { NavLink, useNavigate } from 'react-router-dom';
import { FaFire, FaHeart, FaUser, FaSignOutAlt } from 'react-icons/fa';
import { useState } from 'react';
import './Navbar.css';
import { FaComments } from 'react-icons/fa'; // for Chats

function Navbar() {
  const navigate = useNavigate();
  const [clicked, setClicked] = useState(null);
  const newMatchesCount = 0; // Later connect to API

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
        <FaComments className="nav-icon" />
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
        onClick={() => { handleClick('logout'); handleLogout(); }}
        className={`nav-item logout ${clicked === 'logout' ? 'tap' : ''}`}
      >
        <FaSignOutAlt className="nav-icon" />
        <span className="nav-label">Logout</span>
      </button>
    </nav>
  );
}

export default Navbar;