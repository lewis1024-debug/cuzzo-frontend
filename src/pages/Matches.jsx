import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Matches.css';
import { getProfileImage } from '../utils/avatar';

function Matches() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const API_URL = "http://localhost:5000";
  const token = localStorage.getItem('token');

  const normalizeMatches = (data) => {
    if (!Array.isArray(data)) return [];
    return data
      .filter(Boolean)
      .map((user) => ({
        ...user,
        _id: user._id || user.id,
        name: user.name || 'New Match',
        profilePic: getProfileImage(user.profilePic, user.name || 'Match')
      }));
  };

  useEffect(() => {
    const fetchMatches = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/matches`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setMatches(normalizeMatches(res.data));
        setLoading(false);
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };
    fetchMatches();
  }, [token]);

  // NEW FUNCTION: This creates the Chat history first
  const handleStartChat = async (otherUserId) => {
    try {
      // 1. Create Chat doc in DB so it shows in Chats navbar later
      await axios.post(`${API_URL}/api/chats/start`, 
        { otherUserId }, 
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      // 2. Then navigate to chat
      navigate(`/chat/${otherUserId}`);
    } catch (err) {
      console.error("Failed to start chat:", err);
      // Even if error, still navigate so user can chat
      navigate(`/chat/${otherUserId}`);
    }
  };

  if (loading) return (
    <div className="matches-page">
      <h1 className="logo">CUZZO</h1>
      <div className="loader"></div>
    </div>
  );

  return (
    <div className="matches-page">
      <h1 className="logo">CUZZO</h1>
      <h2 className="matches-title">Your Matches 🔥</h2>
      <p className="matches-subtitle">You matched with these people — start chatting now.</p>

      {matches.length === 0 ? (
        <div className="no-matches-card">
          <p className="no-matches">No matches yet. Keep swiping!</p>
          <span className="match-hint">A match will appear here as soon as someone likes you back.</span>
        </div>
      ) : (
        <div className="matches-grid">
          {matches.map((user) => (
            <div key={user._id} className="match-card">
              <div className="match-badge">Matched</div>
              <img 
                src={user.profilePic} 
                alt={user.name}
                className="match-pic"
              />
              <h3>{user.name}</h3>
              <p className="match-message">{user.preview || 'You both liked each other. Say hi 👋'}</p>
              <button 
                className="lets-talk-btn"
                onClick={() => handleStartChat(user._id)}
              >
                Let's Talk
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Matches;