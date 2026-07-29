import { NavLink, useNavigate } from 'react-router-dom';
import './Navbar.css';

function Navbar() {
  const navigate = useNavigate();

  const handleLogout = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user'); // clear user too if you save am
  navigate('/login', { replace: true }); // force redirect
  window.location.reload(); // force refresh to clear everything
};

  return (
    <nav className="navbar">
      <NavLink to="/swipe" className="nav-item">
        <span className="nav-icon">🔥</span>
        <span className="nav-label">Swipe</span>
      </NavLink>

      <NavLink to="/matches" className="nav-item">
        <span className="nav-icon">💌</span>
        <span className="nav-label">Matches</span>
      </NavLink>

      <NavLink to="/profile" className="nav-item">
        <span className="nav-icon">👤</span>
        <span className="nav-label">Profile</span>
      </NavLink>

      <button onClick={handleLogout} className="nav-item logout">
        <span className="nav-icon">🚪</span>
        <span className="nav-label">Logout</span>
      </button>
    </nav>
  );
}

export default Navbar;