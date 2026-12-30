import { useState, useEffect, useCallback } from 'react';
import userApi from '../api/userApi';
import { apiOrigin as API_URL } from '../apiConfig';
import './SwipePage.css';
import { useNavigate } from 'react-router-dom';
import { formatProfileLocation, rankProfilesByLocation } from '../utils/locationData';
import { BadgeCheck, Heart, MapPin, RotateCcw, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import ProfileSafetyActions from '../components/ProfileSafetyActions';
import InterestPicker from '../components/InterestPicker';
import { DISCOVER_INTERESTS } from '../utils/discoverOptions';
import { COUNTRIES } from '../utils/countries';
import FunLoading from '../components/FunLoading';
import { funCopy } from '../utils/funMessages';
import { usePrivacy } from '../context/PrivacyContext';
import { getOptionalProfileImage } from '../utils/avatar';

const FILTER_STORAGE_KEY = 'cuzzo-discover-filters-v1';
const DISTANCE_OPTIONS = [5, 10, 25, 50, 100];
const GENDER_OPTIONS = ['all', 'women', 'men', 'non-binary'];
const DEFAULT_FILTERS = {
  minAge: 18,
  maxAge: 60,
  country: 'All Countries',
  city: '',
  interests: [],
  gender: 'all',
  verifiedOnly: false,
  onlineOnly: false,
  distanceKm: null
};

const readSavedFilters = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return DEFAULT_FILTERS;
    const minAge = Number.isInteger(saved.minAge) ? Math.min(60, Math.max(18, saved.minAge)) : 18;
    const maxAge = Number.isInteger(saved.maxAge) ? Math.min(60, Math.max(minAge, saved.maxAge)) : 60;
    const legacyCities = ['Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Enugu', 'Kano', 'Other'];
    return {
      minAge,
      maxAge,
      country: COUNTRIES.includes(saved.country) ? saved.country : 'All Countries',
      city: typeof saved.city === 'string'
        ? saved.city.slice(0, 100)
        : legacyCities.includes(saved.location) ? saved.location : '',
      interests: Array.isArray(saved.interests)
        ? [...new Set(saved.interests.filter((interest) => DISCOVER_INTERESTS.includes(interest)))]
        : [],
      gender: GENDER_OPTIONS.includes(saved.gender) ? saved.gender : 'all',
      verifiedOnly: saved.verifiedOnly === true,
      onlineOnly: saved.onlineOnly === true,
      distanceKm: DISTANCE_OPTIONS.includes(saved.distanceKm) ? saved.distanceKm : null
    };
  } catch {
    return DEFAULT_FILTERS;
  }
};

function Swipe() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [match, setMatch] = useState(null);
  const [exitDir, setExitDir] = useState("");
  const [isActing, setIsActing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [filters, setFilters] = useState(readSavedFilters);
  const [draftFilters, setDraftFilters] = useState(readSavedFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [hasLocation, setHasLocation] = useState(false);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const navigate = useNavigate();
  const { preferences } = usePrivacy();
  const allowExternalMedia = preferences?.externalMedia === true;

  const fetchUsers = useCallback(async (token, selectedFilters) => {
    setLoading(true);
    setError("");
    const requestConfig = {
      url: `${API_URL}/api/users/discover`,
      params: {
        minAge: selectedFilters.minAge,
        maxAge: selectedFilters.maxAge,
        country: selectedFilters.country,
        city: selectedFilters.city,
        interests: selectedFilters.interests.join(','),
        gender: selectedFilters.gender,
        verifiedOnly: selectedFilters.verifiedOnly,
        onlineOnly: selectedFilters.onlineOnly,
        distanceKm: selectedFilters.distanceKm ?? undefined
      }
    };
    const requestUrl = userApi.getUri(requestConfig);
    try {
      const res = await userApi.get(requestConfig.url, {
        headers: { Authorization: `Bearer ${token}` },
        params: requestConfig.params
      });
      const savedUser = JSON.parse(localStorage.getItem('user') || '{}');
      const prioritizedProfiles = rankProfilesByLocation(res.data || [], {
        country: savedUser.country || savedUser.location || '',
        state: savedUser.state || ''
      });
      setUsers(prioritizedProfiles);
    } catch (err) {
      console.error('Failed to load users', {
        url: requestUrl,
        response: err.response || null,
        error: err
      });
      setError({
        title: 'Failed to load users',
        message: err.message || 'Unknown error',
        status: err.response?.status ?? 'No response received',
        url: requestUrl
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setError("Please login first");
      setLoading(false);
      navigate('/login');
      return;
    }
    fetchUsers(token, filters);
  }, [navigate, filters, fetchUsers]);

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
      const res = await userApi.post(`${API_URL}/api/swipe`,
        { likedUserId: currentUser._id, type: action },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const animationRemaining = 380 - (Date.now() - swipeStartedAt);
      if (animationRemaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, animationRemaining));
      }

      if (res.data.match) {
        setMatch(res.data.matchedUser);
        window.dispatchEvent(new Event('match-state-updated'));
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
    fetchUsers(token, filters);
  };

  const handleReset = async () => {
    if (isResetting || !window.confirm('Show passed profiles again? Your matches and chats will NOT be deleted.')) return;
    const token = localStorage.getItem('token');
    setIsResetting(true);
    try {
      await userApi.post(`${API_URL}/api/users/reset-swipes`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      await fetchUsers(token, filters);
    } catch (err) {
      console.error('Failed to reset passed profiles', err);
      setError(err.response?.data?.message || 'Could not show passed profiles again. Please try again.');
    } finally {
      setIsResetting(false);
    }
  };

  const currentProfile = users[0] || {};
  const activeFilterCount = Number(filters.minAge !== 18 || filters.maxAge !== 60)
    + Number(filters.country !== 'All Countries' || filters.city !== '')
    + filters.interests.length
    + Number(filters.gender !== 'all')
    + Number(filters.verifiedOnly)
    + Number(filters.onlineOnly)
    + Number(filters.distanceKm !== null);

  const openFilters = async () => {
    setDraftFilters({ ...filters, interests: [...filters.interests] });
    setShowFilters(true);
    setLocationMessage('');
    try {
      const token = localStorage.getItem('token');
      const response = await userApi.get(`${API_URL}/api/profile/location`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setHasLocation(response.data.enabled === true);
    } catch (locationError) {
      console.error('Failed to check distance-filter location', locationError);
      setLocationMessage(locationError.response?.data?.message || 'Could not check your location settings.');
    }
  };

  const enableDistanceFilters = () => {
    if (!navigator.geolocation) {
      setLocationMessage('This browser does not support location access.');
      return;
    }

    setIsUpdatingLocation(true);
    setLocationMessage('');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const token = localStorage.getItem('token');
        const response = await userApi.patch(`${API_URL}/api/profile/location`, {
          latitude: coords.latitude,
          longitude: coords.longitude
        }, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setHasLocation(response.data.enabled === true);
        setLocationMessage('Location is enabled for distance filtering only.');
      } catch (locationError) {
        console.error('Failed to enable distance filters', locationError);
        setLocationMessage(locationError.response?.data?.message || 'Could not save your location.');
      } finally {
        setIsUpdatingLocation(false);
      }
    }, (locationError) => {
      const message = locationError.code === 1
        ? 'Location permission was denied. Allow it in your browser settings to use distance filters.'
        : locationError.code === 3
          ? 'Location request timed out. Please try again.'
          : 'Your location could not be determined. Please try again.';
      setLocationMessage(message);
      setIsUpdatingLocation(false);
    }, { maximumAge: 300000, timeout: 10000 });
  };

  const disableDistanceFilters = async () => {
    setIsUpdatingLocation(true);
    setLocationMessage('');
    try {
      const token = localStorage.getItem('token');
      await userApi.patch(`${API_URL}/api/profile/location`, { clear: true }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const nextFilters = { ...filters, distanceKm: null };
      localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(nextFilters));
      setFilters(nextFilters);
      setDraftFilters((current) => ({ ...current, distanceKm: null }));
      setHasLocation(false);
      setLocationMessage('Distance filtering and your saved location are turned off.');
    } catch (locationError) {
      console.error('Failed to disable distance filters', locationError);
      setLocationMessage(locationError.response?.data?.message || 'Could not clear your saved location.');
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  const applyFilters = () => {
    if (draftFilters.distanceKm !== null && !hasLocation) {
      setLocationMessage('Enable location access before choosing a distance.');
      return;
    }
    const nextFilters = { ...draftFilters, interests: [...draftFilters.interests] };
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(nextFilters));
    setFilters(nextFilters);
    setShowFilters(false);
  };

  const clearFilters = () => {
    const clearedFilters = { ...DEFAULT_FILTERS, interests: [] };
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(clearedFilters));
    setDraftFilters(clearedFilters);
    setFilters(clearedFilters);
    setShowFilters(false);
  };

  const renderFilterButton = () => (
    <button
      type="button"
      className="discover-filter-button"
      onClick={openFilters}
      aria-label={`Filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}
    >
      <SlidersHorizontal size={16} aria-hidden="true" />
      <span>Filter</span>
      {activeFilterCount > 0 && <span className="discover-filter-count">{activeFilterCount}</span>}
    </button>
  );

  const filterDialog = showFilters ? (
    <div
      className="discover-filter-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) setShowFilters(false);
      }}
    >
      <section
        className="discover-filter-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="discover-filter-title"
      >
        <header className="discover-filter-heading">
          <div>
            <span className="swipe-eyebrow">PERSONALIZE YOUR DISCOVERY</span>
            <h2 id="discover-filter-title">Filters</h2>
          </div>
          <button type="button" className="discover-filter-close" onClick={() => setShowFilters(false)} aria-label="Close filters">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="discover-filter-fields">
          <fieldset className="discover-filter-age">
            <legend>Age range</legend>
            <label>
              Minimum age <strong>{draftFilters.minAge}</strong>
              <input
                type="range"
                min="18"
                max={draftFilters.maxAge}
                value={draftFilters.minAge}
                onChange={(event) => setDraftFilters((current) => ({
                  ...current,
                  minAge: Number(event.target.value)
                }))}
                aria-label="Minimum age"
              />
            </label>
            <label>
              Maximum age <strong>{draftFilters.maxAge}</strong>
              <input
                type="range"
                min={draftFilters.minAge}
                max="60"
                value={draftFilters.maxAge}
                onChange={(event) => setDraftFilters((current) => ({
                  ...current,
                  maxAge: Number(event.target.value)
                }))}
                aria-label="Maximum age"
              />
            </label>
            <div className="discover-filter-age-bounds"><span>18</span><span>60</span></div>
          </fieldset>

          <label className="discover-filter-location">
            <span>Country</span>
            <select
              value={draftFilters.country}
              onChange={(event) => setDraftFilters((current) => ({
                ...current,
                country: event.target.value
              }))}
            >
              <option value="All Countries">All Countries</option>
              {COUNTRIES.map((country) => (
                <option key={country} value={country}>{country}</option>
              ))}
            </select>
          </label>

          <label className="discover-filter-location">
            <span>City or region <small>(optional)</small></span>
            <input
              type="text"
              maxLength={100}
              value={draftFilters.city}
              onChange={(event) => setDraftFilters((current) => ({
                ...current,
                city: event.target.value
              }))}
              placeholder="Any city or region"
            />
          </label>

          <label className="discover-filter-location">
            <span>Gender</span>
            <select
              value={draftFilters.gender}
              onChange={(event) => setDraftFilters((current) => ({
                ...current,
                gender: event.target.value
              }))}
            >
              <option value="all">Any gender</option>
              <option value="women">Women</option>
              <option value="men">Men</option>
              <option value="non-binary">Non-binary</option>
            </select>
          </label>

          <fieldset className="discover-filter-toggles">
            <legend>Show me</legend>
            <label>
              <input
                type="checkbox"
                checked={draftFilters.verifiedOnly}
                onChange={(event) => setDraftFilters((current) => ({
                  ...current,
                  verifiedOnly: event.target.checked
                }))}
              />
              <span>Verified profiles only</span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={draftFilters.onlineOnly}
                onChange={(event) => setDraftFilters((current) => ({
                  ...current,
                  onlineOnly: event.target.checked
                }))}
              />
              <span>Online now only</span>
            </label>
          </fieldset>

          <fieldset className="discover-filter-distance">
            <legend>Distance</legend>
            <p>Your precise location is used only to calculate distance and is never shown on your profile.</p>
            {hasLocation ? (
              <>
                <label className="discover-filter-location">
                  <span>Within</span>
                  <select
                    value={draftFilters.distanceKm ?? ''}
                    onChange={(event) => setDraftFilters((current) => ({
                      ...current,
                      distanceKm: event.target.value ? Number(event.target.value) : null
                    }))}
                  >
                    <option value="">Any distance</option>
                    {DISTANCE_OPTIONS.map((distance) => (
                      <option key={distance} value={distance}>{distance} km</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="discover-location-opt-in"
                  onClick={disableDistanceFilters}
                  disabled={isUpdatingLocation}
                >
                  Turn off location
                </button>
              </>
            ) : (
              <button
                type="button"
                className="discover-location-opt-in"
                onClick={enableDistanceFilters}
                disabled={isUpdatingLocation}
              >
                {isUpdatingLocation ? 'Checking location…' : 'Enable distance filters'}
              </button>
            )}
            {locationMessage && <p className="discover-location-message" role="status">{locationMessage}</p>}
          </fieldset>

          <fieldset className="discover-filter-interests">
            <legend>Interests</legend>
            <p>Select any that you’d like to have in common.</p>
            <InterestPicker
              value={draftFilters.interests}
              onChange={(interests) => setDraftFilters((current) => ({ ...current, interests }))}
            />
          </fieldset>
        </div>

        <div className="discover-filter-actions">
          <button type="button" className="discover-filter-clear" onClick={clearFilters}>Clear</button>
          <button type="button" className="discover-filter-apply" onClick={applyFilters}>Apply</button>
        </div>
      </section>
    </div>
  ) : null;

  if (loading) return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
        {renderFilterButton()}
      </header>
      <div className="swipe-state-panel">
        <FunLoading active={loading} kind="match" />
      </div>
      {filterDialog}
    </div>
  );

  if (error) return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
        {renderFilterButton()}
      </header>
      <div className="swipe-state-panel swipe-error-panel">
        <div className="state-icon"><X size={25} /></div>
        <h2>{typeof error === 'string' ? error : funCopy.matchError}</h2>
        {typeof error === 'string' ? (
          <p>Something got in the way. Give it another try.</p>
        ) : null}
        <button onClick={handleReload} className="reload-btn">{funCopy.retry}</button>
      </div>
      {filterDialog}
    </div>
  );

  if (users.length === 0) return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
        {renderFilterButton()}
      </header>
      <div className="swipe-state-panel swipe-empty-panel">
        <div className="state-icon"><Sparkles size={25} /></div>
        <span className="swipe-eyebrow">YOU'RE ALL CAUGHT UP</span>
        <h2>No more profiles for now</h2>
        <p>{funCopy.matchEmpty}</p>
        <button onClick={handleReload} className="reload-btn" disabled={isResetting}>
          <RotateCcw size={17} /> {funCopy.refresh}
        </button>
        <button onClick={handleReset} className="reload-btn reload-btn-secondary" disabled={isResetting}>
          See passed profiles again
        </button>
      </div>
      {filterDialog}
    </div>
  );

  return (
    <div className="swipe-container">
      <header className="swipe-topbar">
        <h1 className="logo">CUZZO<span>.</span></h1>
        <div className="swipe-topbar-actions">
          <span className="swipe-count">{users.length} {users.length === 1 ? 'profile' : 'profiles'} left</span>
          {renderFilterButton()}
        </div>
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
                  src={getOptionalProfileImage(users[1].profilePic || users[1].photo, users[1].name, users[1]._id, allowExternalMedia)}
                  alt=""
                />
              </div>
            )}
            <article key={currentProfile._id} className={`card card-current ${exitDir}`}>
              <img
                src={getOptionalProfileImage(currentProfile.profilePic || currentProfile.photo, currentProfile.name, currentProfile._id, allowExternalMedia)}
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
                  {currentProfile.age != null && <span className="profile-age">{currentProfile.age}</span>}
                  {currentProfile.isVerified && <BadgeCheck className="swipe-verified-badge" size={19} aria-label={currentProfile.phoneVerified ? 'Email and phone verified' : 'Email verified'} />}
                  {currentProfile.isOnline && <span className="swipe-online-indicator" aria-label="Online" />}
                </div>
                {currentProfile.username && <p className="profile-location">@{currentProfile.username}</p>}
                {formatProfileLocation(currentProfile) && (
                  <p className="profile-location">
                    <MapPin size={15} />
                    {formatProfileLocation(currentProfile)}
                    {currentProfile.distanceKm != null && <span className="swipe-distance"> · {currentProfile.distanceKm} km away</span>}
                  </p>
                )}
                {currentProfile.bio && <p className="bio">{currentProfile.bio}</p>}
                <div className="profile-badge-row">
                  <span className="profile-badge">
                    {currentProfile.gender ? currentProfile.gender.charAt(0).toUpperCase() + currentProfile.gender.slice(1) : 'Other'}
                  </span>
                  {currentProfile.lookingFor ? <span className="profile-badge secondary">Looking for {currentProfile.lookingFor}</span> : null}
                  {currentProfile.seekingIntent ? <span className="profile-badge secondary">{currentProfile.seekingIntent}</span> : null}
                </div>
                {currentProfile.interests?.length > 0 && (
                  <div className="swipe-profile-interests">
                    {currentProfile.interests.slice(0, 3).map((interest) => <span key={interest}>{interest}</span>)}
                  </div>
                )}
                {currentProfile.promptAnswers?.filter((item) => item.prompt && item.answer).map((item) => (
                  <div className="swipe-profile-prompt" key={item.prompt}>
                    <span>{item.prompt}</span>
                    <p>{item.answer}</p>
                  </div>
                ))}
              </div>
            </article>
          </div>
        )}

        <div className="swipe-controls">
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
          <ProfileSafetyActions
            userId={currentProfile._id}
            onBlocked={(blockedUserId) => setUsers((prev) => prev.filter((user) => user._id !== blockedUserId))}
          />
        </div>
      </main>

      {match && (
        <div className="match-modal">
          <div className="match-content">
            <div className="match-sparkle"><Sparkles size={24} /></div>
            <div className="match-images">
              <img src={getOptionalProfileImage(JSON.parse(localStorage.getItem('user') || '{}').profilePic, 'You', 'you', allowExternalMedia)} alt="You" />
              <img src={getOptionalProfileImage(match.profilePic || match.photo, match.name, match._id, allowExternalMedia)} alt={match.name} />
            </div>
            <span className="swipe-eyebrow">IT'S MUTUAL</span>
            <h1>It's a match!</h1>
            <h2>You and {match.name} liked each other</h2>
            <div className="match-buttons">
              <button onClick={() => setMatch(null)} className="btn-secondary">Keep swiping</button>
              <button
                onClick={async () => {
                  const token = localStorage.getItem('token');
                  await userApi.post(`${API_URL}/api/chats/start`,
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
      {filterDialog}
    </div>
  );
}

export default Swipe;