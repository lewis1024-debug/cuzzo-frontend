import { useState, useEffect } from 'react';
import axios from 'axios';
import './SwipePage.css';
import { useNavigate } from 'react-router-dom';
import { rankProfilesByLocation } from '../utils/locationData';
import { Heart, MapPin, RotateCcw, Sparkles, X } from 'lucide-react';

function Swipe() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [match, setMatch] = useState(null);
  const [exitDir, setExitDir] = useState("");
  const [isActing, setIsActing] = useState(false);
  const navigate = useNavigate();

  const API_URL = "http://localhost:5000";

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

  const handleAction = async (action) => {
    if (users.length === 0 || isActing) return;

    const currentUser = users[0];
    if (!currentUser) return;

    const swipeStartedAt = Date.now();
    setIsActing(true);
    setError("");
    setExitDir(action === 'like' ? 'card-exit-right' : 'card-exit-left');

    const token = localStorage.getItem('token');
    try {
      const res = await axios.post(`${API_URL}/api/swipe`,
        { likedUserId: currentUser._id, type: action },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const animationRemaining = 380 - (Date.now() - swipeStartedAt);
      if (animationRemaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, animationRemaining));
      }

      if (res.data.match) {
        setMatch(res.data.matchedUser);
      }

      setUsers((prev) => prev.slice(1));
    } catch (err) {
      setError("Action failed");
      console.log(err);
    } finally {
      setExitDir("");
      setIsActing(false);
    }
  };

  const handleReload = () => {
    const token = localStorage.getItem('token');
    fetchUsers(token);
  };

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

  if (loading) return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
      </header>
      <div className="swipe-state-panel">
        <div className="loader" />
        <p>Finding your next connection…</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
      </header>
      <div className="swipe-state-panel swipe-error-panel">
        <div className="state-icon"><X size={25} /></div>
        <h2>{error}</h2>
        <p>Something got in the way. Give it another try.</p>
        <button onClick={handleReload} className="reload-btn">Try again</button>
      </div>
    </div>
  );

  if (users.length === 0) return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
      </header>
      <div className="swipe-state-panel swipe-empty-panel">
        <div className="state-icon"><Sparkles size={25} /></div>
        <span className="swipe-eyebrow">YOU'RE ALL CAUGHT UP</span>
        <h2>No more profiles for now</h2>
        <p>Check back soon to discover someone new.</p>
        <button onClick={handleReload} className="reload-btn">
          <RotateCcw size={17} /> Reload profiles
        </button>
        <button onClick={handleReset} className="reload-btn reload-btn-secondary">
          Reset and start again
        </button>
      </div>
    </div>
  );

  return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
        <span className="swipe-count">{users.length} {users.length === 1 ? 'profile' : 'profiles'} left</span>
      </header>

      <main className="swipe-main">
        <div className="swipe-intro">
          <span className="swipe-eyebrow"><Sparkles size={14} /> YOUR NEXT CONNECTION</span>
          <h2>Meet someone<br />{' '}<span>worth knowing.</span></h2>
          <p>Good conversations start with a little curiosity.</p>
        </div>

        {currentProfile._id && (
          <div className="swipe-card-stack">
            {users[1] && (
              <div className="card card-next" aria-hidden="true">
                <img
                  src={users[1].profilePic || users[1].photo || `https://i.pravatar.cc/400?u=${users[1]._id}`}
                  alt=""
                />
              </div>
            )}
            <article key={currentProfile._id} className={`card card-current ${exitDir}`}>
              <img
                src={currentProfile.profilePic || currentProfile.photo || `https://i.pravatar.cc/400?u=${currentProfile._id}`}
                alt={currentProfile.name}
                className="card-img"
              />
              <div className="card-gradient" />
              <div className="card-topline">
                <span className="profile-suggestion"><Sparkles size={13} /> Picked for you</span>
                <span className="profile-index">{String(users.length).padStart(2, '0')}</span>
              </div>
              <div className="card-info">
                <div className="profile-name-row">
                  <h2>{currentProfile.name}</h2>
                  <span className="profile-age">{currentProfile.age || 24}</span>
                </div>
                <p className="profile-location"><MapPin size={15} /> {currentProfile.location || "Lagos, NG"}</p>
                <p className="bio">{currentProfile.bio || "CEO energy. Building the future."}</p>
                <div className="profile-badge-row">
                  <span className="profile-badge">
                    {currentProfile.gender ? currentProfile.gender.charAt(0).toUpperCase() + currentProfile.gender.slice(1) : 'Other'}
                  </span>
                  {currentProfile.lookingFor ? <span className="profile-badge secondary">Looking for {currentProfile.lookingFor}</span> : null}
                </div>
              </div>
            </article>
          </div>
        )}

        <div className="buttons" aria-label="Choose whether to pass or like">
          <button
            type="button"
            onClick={() => handleAction('pass')}
            className="swipe-action swipe-action-pass"
            disabled={isActing}
            aria-label="Pass on this profile"
            title="Pass"
          >
            <X size={25} strokeWidth={2.5} />
            <span>Pass</span>
          </button>
          <button
            type="button"
            onClick={() => handleAction('like')}
            className="swipe-action swipe-action-like"
            disabled={isActing}
            aria-label="Like this profile"
            title="Like"
          >
            <Heart size={25} strokeWidth={2.5} />
            <span>Like</span>
          </button>
        </div>
      </main>

      {match && (
        <div className="match-modal">
          <div className="match-content">
            <div className="match-sparkle"><Sparkles size={24} /></div>
            <div className="match-images">
              <img src={JSON.parse(localStorage.getItem('user') || '{}').profilePic || `https://i.pravatar.cc/150?u=you`} alt="You" />
              <img src={match.profilePic || match.photo || `https://i.pravatar.cc/150?u=${match._id}`} alt={match.name} />
            </div>
            <span className="swipe-eyebrow">IT'S MUTUAL</span>
            <h1>It's a match!</h1>
            <h2>You and {match.name} liked each other</h2>
            <div className="match-buttons">
              <button onClick={() => setMatch(null)} className="btn-secondary">Keep swiping</button>
              <button
                onClick={async () => {
                  const token = localStorage.getItem('token');
                  await axios.post(`${API_URL}/api/chats/start`,
                    { otherUserId: match._id },
                    { headers: { Authorization: `Bearer ${token}` } }
                  );
                  setMatch(null);
                  navigate(`/chat/${match._id}`);
                }}
                className="btn-primary"
              >
                Send a message
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Swipe;