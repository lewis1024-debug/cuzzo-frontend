import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Matches.css';

function Matches() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const API_URL = "http://localhost:5000";

  useEffect(() => {
    const fetchMatches = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/matches`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        setMatches(res.data);
        setLoading(false);
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };
    fetchMatches();
  }, []);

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

      {matches.length === 0 ? (
        <div className="empty-matches">
          <div className="empty-icon">💔</div>
          <h3>No matches yet</h3>
          <p>Keep swiping to find your cuzzo</p>
          <button onClick={() => navigate('/swipe')} className="btn-primary">
            Start Swiping
          </button>
        </div>
      ) : (
        <div className="matches-grid">
          {matches.map((match) => (
            <div 
              key={match._id} 
              className="match-card"
              onClick={() => navigate(`/chat/${match._id}`)}
            >
              <div className="match-img-wrapper">
                <img 
                  src={match.photo || `https://i.pravatar.cc/300?u=${match._id}`} 
                  alt={match.name} 
                />
                <div className="online-dot"></div>
              </div>
              <div className="match-info">
                <h3>{match.name}</h3>
                <p className="last-message">Let's talk! 💬</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Matches;