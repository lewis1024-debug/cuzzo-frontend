import { useState, useEffect } from 'react';
import axios from 'axios';
import './SwipePage.css';
import { useNavigate } from 'react-router-dom'; // NOTE 1: for navigation
import { rankProfilesByLocation } from '../utils/locationData';

function Swipe() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [match, setMatch] = useState(null);
  const [exitDir, setExitDir] = useState("");
  const navigate = useNavigate(); // NOTE 2: navigation hook

  // CHANGE THIS TO YOUR LAPTOP IP WHEN TESTING ON PHONE
  const API_URL = "http://localhost:5000";
  // Example: http://192.168.1.100:5000

  // FETCH USERS ON LOAD
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setError("Please login first");
      setLoading(false);
      navigate('/login');
      return;
    }
    fetchUsers(token);
  }, [navigate]);

  const fetchUsers = async (token) => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${API_URL}/api/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
      const prioritizedProfiles = rankProfilesByLocation(res.data || [], {
        country: savedUser.country || savedUser.location || '',
        state: savedUser.state || ''
      });
      setUsers(prioritizedProfiles);
      setLoading(false);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load users");
      setLoading(false);
    }
  };

  // HANDLE LIKE / PASS
  const handleAction = async (action) => {
    if (users.length === 0) return;

    const currentUser = users[0];
    if (!currentUser) return;

    setExitDir(action === 'like' ? 'card-exit-right' : 'card-exit-left');

    const token = localStorage.getItem('token');
    try {
      const res = await axios.post(`${API_URL}/api/swipe`, // FIX 1: Changed route to /api/swipe
        { likedUserId: currentUser._id, type: action }, // FIX 2: send type and likedUserId
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.match) {
        setMatch(res.data.matchedUser);
      }

      setUsers((prev) => prev.slice(1));
    } catch (err) {
      setError("Action failed");
      console.log(err);
    }
    setExitDir("");
  };

  // RELOAD PROFILES
  const handleReload = () => {
    const token = localStorage.getItem('token');
    fetchUsers(token);
  };

  // RESET SWIPES
  const handleReset = async () => {
    const token = localStorage.getItem('token');
    try {
      await axios.post(`${API_URL}/api/users/reset-swipes`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchUsers(token);
      alert("Reset done! Swiping from start 🎉");
    } catch (err) {
      setError("Reset failed");
    }
  };

  const currentProfile = users[0] || {};

  // LOADING STATE
  if (loading) return (
    <div className="swipe-container">
      <h1 className="logo">CUZZO</h1>
      <div className="loader"></div>
    </div>
  );

  // ERROR STATE
  if (error) return (
    <div className="swipe-container">
      <h1 className="logo">CUZZO</h1>
      <h2>{error}</h2>
    </div>
  );

  // NO MORE USERS
  if (users.length === 0) return (
    <div className="swipe-container">
      <h1 className="logo">CUZZO</h1>
      <div className="empty-state">
        <h2>No more profiles 👌</h2>
        <p>Check back later for new people in Lagos</p>
        <button onClick={handleReload} className="reload-btn">
          Reload Profiles
        </button>
        <button
          onClick={handleReset}
          className="reload-btn"
          style={{ marginTop: '10px', background: 'linear-gradient(45deg, #ff416c, #ff4b2b)' }}
        >
          🔄 Reset & Start Again
        </button>
      </div>
    </div>
  );

  // MAIN SWIPE CARD
  return (
    <div className="swipe-container">
      <h1 className="logo">CUZZO</h1>

      {/* CARD */}
      {currentProfile._id && (
        <div className={`card ${exitDir}`}>
          <img
            src={currentProfile.profilePic || currentProfile.photo || `https://i.pravatar.cc/400?u=${currentProfile._id}`}
            alt={currentProfile.name}
            className="card-img"
          />
          <div className="card-gradient"></div>
          <div className="card-info">
            <h2>{currentProfile.name}, {currentProfile.age || 24}</h2>
            <p>{currentProfile.location || "Lagos, NG"}</p>
            <p className="bio">{currentProfile.bio || "CEO energy. Building the future."}</p>
            <div className="profile-badge-row">
              <span className="profile-badge">
                {currentProfile.gender ? currentProfile.gender.charAt(0).toUpperCase() + currentProfile.gender.slice(1) : 'Other'}
              </span>
              {currentProfile.lookingFor ? <span className="profile-badge secondary">Looking for {currentProfile.lookingFor}</span> : null}
            </div>
          </div>
        </div>
      )}

      {/* BUTTONS */}
      <div className="buttons">
        <button onClick={() => handleAction('pass')} className="btn btn-pass">
          <span>X</span>
        </button>
        <button onClick={() => handleAction('like')} className="btn btn-like">
          <span>❤️</span>
        </button>
      </div>

      {/* MATCH MODAL */}
      {match && (
        <div className="match-modal">
          <div className="match-content">
            <div className="match-images">
              <img src={JSON.parse(localStorage.getItem('user') || '{}').profilePic || `https://i.pravatar.cc/150?u=you`} alt="You" />
              <img src={match.profilePic || match.photo || `https://i.pravatar.cc/150?u=${match._id}`} alt={match.name} />
            </div>
            <h1>IT'S A MATCH! 🔥</h1>
            <h2>You and {match.name} liked each other</h2>
            <div className="match-buttons">
              <button onClick={() => setMatch(null)} className="btn-secondary">
                Keep Swiping
              </button>
              
              {/* THIS IS THE UPDATED BUTTON */}
              <button 
                onClick={async () => {
                  // 1. Create chat history first
                  const token = localStorage.getItem('token');
                  await axios.post(`${API_URL}/api/chats/start`, 
                    { otherUserId: match._id },
                    { headers: { Authorization: `Bearer ${token}` } }
                  );
                  
                  // 2. Close modal and go to chat
                  setMatch(null);
                  navigate(`/chat/${match._id}`); // GO TO CHAT PAGE
                }}
                className="btn-primary"
              >
                Send Message
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Swipe;