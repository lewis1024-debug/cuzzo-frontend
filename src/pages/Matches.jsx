import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { CalendarDays, Eye, Heart, MapPin, MessageCircle, Sparkles, X } from 'lucide-react';
import './Matches.css';
import { getProfileImage } from '../utils/avatar';
import ProfileSafetyActions from '../components/ProfileSafetyActions';
import { formatProfileLocation } from '../utils/locationData';
import FunLoading from '../components/FunLoading';
import { funCopy } from '../utils/funMessages';

function Matches() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [viewingPhoto, setViewingPhoto] = useState(null);
  const navigate = useNavigate();

  const token = localStorage.getItem('token');
  const selectedMatchLocation = selectedMatch
    ? formatProfileLocation(selectedMatch)
    : '';

  useEffect(() => {
    if (!selectedMatch && !viewingPhoto) return undefined;

    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (viewingPhoto) setViewingPhoto(null);
      else setSelectedMatch(null);
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedMatch, viewingPhoto]);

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
    let active = true;
    let fetching = false;
    const fetchMatches = async () => {
      if (fetching) return;
      fetching = true;
      try {
        const res = await api.get('/matches');
        if (!active) return;
        const nextMatches = normalizeMatches(res.data);
        setMatches(nextMatches);
        const newMatchIds = nextMatches.filter((match) => match.isNew && match.matchId).map((match) => match.matchId);
        if (newMatchIds.length) {
          await api.post('/matches/seen', { matchIds: newMatchIds });
          window.dispatchEvent(new Event('match-state-updated'));
        }
        if (active) setError('');
      } catch (err) {
        console.error(err);
        if (active) setError(err.response?.data?.message || 'Could not load your matches. Please try again.');
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    };
    if (!token) {
      setLoading(false);
      return undefined;
    }
    fetchMatches();
    const intervalId = window.setInterval(fetchMatches, 12000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [token, refreshTick]);

  const refreshMatches = () => {
    setError('');
    setLoading(true);
    setRefreshTick((current) => current + 1);
  };

  const handleStartChat = async (otherUserId) => {
    setError('');
    try {
      await api.post('/chats/start', { otherUserId })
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
      <FunLoading active={loading} kind="match" />
    </div>
  );

  return (
    <div className="matches-page">
      <h1 className="logo">CUZZO</h1>
      <h2 className="matches-title">Your Matches 🔥</h2>
      <p className="matches-subtitle">You matched with these people — start chatting now.</p>

      {error && <div role="alert"><p>{funCopy.matchError}</p><p>{error}</p><button type="button" onClick={refreshMatches}>{funCopy.retry}</button></div>}
      {matches.length === 0 && !error ? (
        <div className="no-matches-card">
          <p className="no-matches">{funCopy.matchEmpty}</p>
          <button type="button" onClick={refreshMatches}>{funCopy.refresh}</button>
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
            <button
              type="button"
              className="match-modal-close"
              onClick={() => setSelectedMatch(null)}
              aria-label="Close account details"
            >
              <X size={19} />
            </button>
            <div className="match-profile-cover">
              <img className="match-modal-pic" src={selectedMatch.profilePic} alt={selectedMatch.name} />
              <div className="match-profile-cover-shade" />
              <button
                type="button"
                className="match-photo-view-button match-photo-view-cover"
                onClick={() => setViewingPhoto({
                  src: selectedMatch.profilePic,
                  alt: `${selectedMatch.name}'s profile photo`
                })}
                aria-label={`View ${selectedMatch.name}'s profile photo`}
              >
                <Eye size={17} /> <span>View photo</span>
              </button>
              <div className="match-profile-cover-copy">
                <span className="match-profile-kicker"><Sparkles size={13} /> YOUR NEW CONNECTION</span>
                <h2>{selectedMatch.name}</h2>
                {selectedMatch.username && <p>@{selectedMatch.username}</p>}
                <div className="match-profile-meta">
                  {selectedMatch.age && (
                    <span><CalendarDays size={14} /> {selectedMatch.age}</span>
                  )}
                  {selectedMatchLocation && (
                    <span>
                      <MapPin size={14} />
                      {selectedMatchLocation}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="match-profile-content">
              {selectedMatch.bio && (
                <section className="match-profile-about">
                  <span className="match-profile-section-label">A LITTLE ABOUT ME</span>
                  <p>{selectedMatch.bio}</p>
                </section>
              )}
              {selectedMatch.aboutMe && (
                <section className="match-profile-about">
                  <span className="match-profile-section-label">GET TO KNOW {selectedMatch.name.toUpperCase()}</span>
                  <p>{selectedMatch.aboutMe}</p>
                </section>
              )}
              {Array.isArray(selectedMatch.photos) && selectedMatch.photos.length > 0 && (
                <section className="match-profile-gallery-section">
                  <div className="match-profile-gallery-heading">
                    <div>
                      <h3>More moments</h3>
                      <p>A few more glimpses of {selectedMatch.name}.</p>
                    </div>
                    <span>{selectedMatch.photos.length} photos</span>
                  </div>
                  <div className="match-modal-photos">
                    {selectedMatch.photos.map((photo, index) => {
                      const photoUrl = getProfileImage(photo, selectedMatch.name);
                      return (
                        <button
                          type="button"
                          className="match-gallery-photo"
                          key={`${photo}-${index}`}
                          onClick={() => setViewingPhoto({
                            src: photoUrl,
                            alt: `${selectedMatch.name}'s photo ${index + 2}`
                          })}
                          aria-label={`View ${selectedMatch.name}'s photo ${index + 2}`}
                        >
                          <img src={photoUrl} alt="" />
                          <span className="match-photo-view-button match-photo-view-gallery" aria-hidden="true">
                            <Eye size={16} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
              <button className="match-account-chat-btn" onClick={() => handleStartChat(selectedMatch._id)}>
                <MessageCircle size={17} />
                Start a conversation
                <Heart size={15} fill="currentColor" />
              </button>
              <ProfileSafetyActions
                userId={selectedMatch._id}
                onBlocked={(blockedUserId) => {
                  setMatches((current) => current.filter((user) => user._id !== blockedUserId));
                  setSelectedMatch(null);
                }}
              />
            </div>
          </section>
        </div>
      )}
      {viewingPhoto && (
        <div
          className="match-photo-viewer"
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={() => setViewingPhoto(null)}
        >
          <button
            type="button"
            className="match-photo-viewer-close"
            onClick={() => setViewingPhoto(null)}
            aria-label="Close photo viewer"
          >
            <X size={20} />
          </button>
          <img
            src={viewingPhoto.src}
            alt={viewingPhoto.alt}
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

export default Matches;