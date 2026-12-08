import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Matches.css';
import { getProfileImage } from '../utils/avatar';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

function Matches() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedMatch, setSelectedMatch] = useState(null);
  const navigate = useNavigate();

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
      } catch (err) {
        console.error(err);
        setError(err.response?.data?.message || 'Could not load your matches. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    if (token) fetchMatches();
    else setLoading(false);
  }, [token]);

  const handleStartChat = async (otherUserId) => {
    setError('');
    try {
      await axios.post(`${API_URL}/api/chats/start`,
        { otherUserId },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      navigate(`/chat/${otherUserId}`);
    } catch (err) {
      console.error("Failed to start chat:", err);
      setError(err.response?.data?.message || 'Could not start this chat. Please try again.');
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

      {error && <p className="matches-error" role="alert">{error}</p>}
      {matches.length === 0 && !error ? (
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
              <div className="match-actions">
                <button className="view-account-btn" onClick={() => setSelectedMatch(user)}>
                  View Account
                </button>
                <button className="lets-talk-btn" onClick={() => handleStartChat(user._id)}>
                  Chat
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {selectedMatch && (
        <div className="match-modal-backdrop" onClick={() => setSelectedMatch(null)}>
          <section
            className="match-account-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedMatch.name}'s account`}
            onClick={(event) => event.stopPropagation()}
          >
            <button className="match-modal-close" onClick={() => setSelectedMatch(null)} aria-label="Close account details">
              ×
            </button>
            <img className="match-modal-pic" src={selectedMatch.profilePic} alt={selectedMatch.name} />
            <h2>{selectedMatch.name}</h2>
            {selectedMatch.age && <p><b>Age:</b> {selectedMatch.age}</p>}
            {(selectedMatch.country || selectedMatch.location) && (
              <p><b>Location:</b> {selectedMatch.country || selectedMatch.location}</p>
            )}
            {selectedMatch.bio && <p>{selectedMatch.bio}</p>}
            {selectedMatch.aboutMe && <p>{selectedMatch.aboutMe}</p>}
            {Array.isArray(selectedMatch.photos) && selectedMatch.photos.length > 0 && (
              <div className="match-modal-photos">
                {selectedMatch.photos.map((photo, index) => (
                  <img key={`${photo}-${index}`} src={photo} alt={`${selectedMatch.name}'s photo ${index + 2}`} />
                ))}
              </div>
            )}
            <button className="lets-talk-btn" onClick={() => handleStartChat(selectedMatch._id)}>
              Chat
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

export default Matches;