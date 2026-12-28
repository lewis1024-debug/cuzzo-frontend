import ImageCropper from '../components/ImageCropper';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { apiBaseUrl as API_URL } from '../apiConfig';
import {
  ArrowLeft, BadgeCheck, BriefcaseBusiness, Check, ChevronLeft, ChevronRight, CircleHelp,
  Eye, GraduationCap, Heart, ImagePlus, LogOut, MapPin, Pencil, ShieldCheck, Sparkles,
  Trash2, UserRound, X
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import InterestPicker from '../components/InterestPicker';
import PhoneVerification from '../components/PhoneVerification';
import FunLoading from '../components/FunLoading';
import { funCopy } from '../utils/funMessages';
import { countryOptions, formatProfileLocation, getStateOptions, updateLocationFields } from '../utils/locationData';
import './Profile.css';

const EMPTY_PRIVACY = {
  whoCanSeeMe: 'everyone',
  showInSwipe: true,
  showAge: true,
  showDistance: true,
  showCity: true,
  incognito: false
};


const PROFILE_PROMPTS = [
  'My ideal Sunday is...',
  'Green flag in a person is...',
  'The quickest way to my heart is...',
  'A little thing that makes my day...',
  'I could talk for hours about...',
  'Together, we should...'
];
const DETAIL_OPTIONS = {
  gender: ['Woman', 'Man', 'Non-binary', 'Other'],
  lookingFor: ['Women', 'Men', 'Everyone'],
  relationshipStatus: ['Single', 'Separated', 'Divorced', 'Widowed'],
  education: ['High school', 'Some college', 'Undergraduate degree', 'Graduate degree', 'Trade school'],
  smoking: ['Prefer not to say', 'Never', 'Socially', 'Often'],
  drinking: ['Prefer not to say', 'Never', 'Socially', 'Often'],
  seekingIntent: ['Friendship', 'Dating', 'Serious', 'Just vibing']
};
const AUTH_HEADER = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

function getGallery(profile) {
  const photos = [profile?.profilePic, ...(Array.isArray(profile?.photos) ? profile.photos : [])]
    .filter((photo) => typeof photo === 'string' && photo && !photo.includes('via.placeholder.com'));
  return [...new Set(photos)].slice(0, 6);
}

function toProfileForm(profile) {
  const privacy = profile?.profilePrivacy || {};
  return {
    name: profile?.name || '',
    age: profile?.age || '',
    location: profile?.location && profile.location !== profile.country ? profile.location : '',
    country: profile?.country || '',
    state: profile?.state || '',
    bio: profile?.bio || '',
    aboutMe: profile?.aboutMe || '',
    gender: profile?.gender || '',
    lookingFor: profile?.lookingFor || '',
    height: profile?.height || '',
    relationshipStatus: profile?.relationshipStatus || '',
    job: profile?.job || '',
    education: profile?.education || '',
    religion: profile?.religion || '',
    languages: Array.isArray(profile?.languages) ? profile.languages : [],
    smoking: profile?.smoking || '',
    drinking: profile?.drinking || '',
    seekingIntent: profile?.seekingIntent || '',
    promptAnswers: Array.isArray(profile?.promptAnswers)
      ? [...profile.promptAnswers.slice(0, 3), ...Array(Math.max(0, 3 - profile.promptAnswers.length)).fill(null)]
        .map((item) => ({ prompt: item?.prompt || '', answer: item?.answer || '' }))
      : Array.from({ length: 3 }, () => ({ prompt: '', answer: '' })),
    interests: Array.isArray(profile?.interests) ? profile.interests : [],
    photos: getGallery(profile),
    profilePrivacy: { ...EMPTY_PRIVACY, ...privacy },
    showOnlineStatus: profile?.preferences?.showOnlineStatus !== false
  };
}

function getCompletion(form, phoneVerified) {
  const checks = [
    Boolean(form.name.trim()),
    Number(form.age) >= 18,
    Boolean(form.bio.trim()),
    Boolean(form.location.trim() || form.country.trim()),
    form.photos.length >= 6,
    form.interests.length >= 3,
    Boolean(form.gender),
    Boolean(form.height),
    Boolean(form.seekingIntent),
    form.promptAnswers.some((item) => item.prompt && item.answer.trim()),
    phoneVerified
  ];
  const complete = checks.filter(Boolean).length;
  const remainingPhotos = Math.max(0, 6 - form.photos.length);
  const missing = [
    !form.name.trim() && 'Add your name',
    Number(form.age) < 18 && 'Add your age',
    !form.bio.trim() && 'Write a short bio',
    !(form.location.trim() || form.country.trim()) && 'Add your location',
    remainingPhotos > 0 && `Add ${remainingPhotos} more photo${remainingPhotos === 1 ? '' : 's'}`,
    form.interests.length < 3 && 'Choose at least 3 interests',
    !form.gender && 'Add your gender',
    !form.height && 'Add your height',
    !form.seekingIntent && 'Choose what you are looking for',
    !form.promptAnswers.some((item) => item.prompt && item.answer.trim()) && 'Answer a profile prompt',
    !phoneVerified && 'Verify your phone number'
  ].filter(Boolean);
  return { percent: Math.round((complete / checks.length) * 100), missing };
}

function Toggle({ label, description, checked, onChange }) {
  return (
    <div className="profile-toggle-row">
      <span className="profile-toggle-copy">
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <button
        type="button"
        className={`profile-toggle ${checked ? 'is-on' : ''}`}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

function Field({ label, icon: Icon, children, className = '' }) {
  return (
    <label className={`profile-editor-field ${className}`}>
      <span className="profile-field-label">
        {Icon && <Icon size={16} aria-hidden="true" />}
        {label}
      </span>
      {children}
    </label>
  );
}

export default function Profile() {
  const [user, setUser] = useState(null);
  const [form, setForm] = useState(null);
  const [savedForm, setSavedForm] = useState(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const [draggedPhoto, setDraggedPhoto] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [failedPhoto, setFailedPhoto] = useState(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [blockedError, setBlockedError] = useState('');
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const fileInputRef = useRef(null);
  const longPressTimer = useRef(null);
  const longPressFired = useRef(false);
  const touchStartX = useRef(null);
  const navigate = useNavigate();
  const { updateUser, logout } = useAuth();
  const [cropImageSrc, setCropImageSrc] = useState(null);

  const isDirty = useMemo(
    () => Boolean(form && savedForm && JSON.stringify(form) !== JSON.stringify(savedForm)),
    [form, savedForm]
  );
  const completion = useMemo(() => form ? getCompletion(form, user?.phoneVerified === true) : { percent: 0, missing: [] }, [form, user?.phoneVerified]);
  const currentPhoto = form?.photos[activePhoto];
  const isProfileOnline = Boolean(user?.isOnline || form?.showOnlineStatus);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setError('');
      const profileResponse = await axios.get(`${API_URL}/profile/me`, { headers: AUTH_HEADER() });
      const nextForm = toProfileForm(profileResponse.data);
      setUser(profileResponse.data);
      setForm(nextForm);
      setSavedForm(nextForm);
      localStorage.setItem('user', JSON.stringify(profileResponse.data));
      updateUser?.(profileResponse.data);
      try {
        const blockedResponse = await axios.get(`${API_URL}/blocked`, { headers: AUTH_HEADER() });
        setBlockedUsers(Array.isArray(blockedResponse.data) ? blockedResponse.data : []);
        setBlockedError('');
      } catch (blockedRequestError) {
        setBlockedError(blockedRequestError.response?.data?.message || 'Could not load blocked users.');
      }
    } catch (requestError) {
      console.error('Failed to load profile:', requestError);
      setError(requestError.response?.data?.message || 'We could not load your profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [navigate, updateUser]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => () => window.clearTimeout(longPressTimer.current), []);

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice('');
  };

  const handleSave = async () => {
    if (!form || saving) return;
    setFailedPhoto(null);
    setSaveFailed(false);
    if ((form.country !== savedForm.country || form.state !== savedForm.state) && (!form.country || !form.state)) {
      setError('Select a country and state or region before saving.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      name: form.name.trim(),
      ...(form.age !== '' ? { age: Number(form.age) } : {}),
      bio: form.bio.trim(),
      aboutMe: form.aboutMe.trim(),
      location: form.location.trim(),
      country: form.country,
      state: form.state,
      gender: form.gender,
      lookingFor: form.lookingFor,
      height: form.height,
      relationshipStatus: form.relationshipStatus,
      job: form.job.trim(),
      education: form.education,
      religion: form.religion.trim(),
      languages: [...new Set(form.languages.map((language) => language.trim()).filter(Boolean))],
      smoking: form.smoking,
      drinking: form.drinking,
      seekingIntent: form.seekingIntent,
      promptAnswers: form.promptAnswers.filter((item) => item.prompt && item.answer.trim()),
      interests: form.interests,
      profilePic: form.photos[0] || '',
      photos: form.photos.slice(1),
      profilePrivacy: form.profilePrivacy,
      preferences: { showOnlineStatus: form.showOnlineStatus }
    };

    try {
      const response = await axios.put(`${API_URL}/profile/update`, payload, { headers: AUTH_HEADER() });
      const updatedProfile = response.data;
      const nextForm = toProfileForm(updatedProfile);
      setUser(updatedProfile);
      setForm(nextForm);
      setSavedForm(nextForm);
      localStorage.setItem('user', JSON.stringify(updatedProfile));
      updateUser?.(updatedProfile);
      setActivePhoto(0);
      setNotice('Saved — your Swipe profile is up to date.');
    } catch (saveError) {
      setError(saveError.response?.data?.message || 'We could not save your profile. Please try again.');
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  const addPhoto = async (file) => {
  if (!file || !form) return;
    setFailedPhoto(null);
    setSaveFailed(false);
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setError('Choose an image no larger than 5 MB.');
      return;
    }
    if (form.photos.length >= 6) {
      setError('You can add up to 6 profile photos.');
      return;
    }
    setUploading(true);
    setUploadProgress(null);
    setError('');
    const uploadData = new FormData();
    uploadData.append('photo', file);
    try {
      const response = await axios.post(`${API_URL}/profile/photo`, uploadData, {
        headers: AUTH_HEADER(),
        onUploadProgress: (event) => {
          if (event.total) setUploadProgress(Math.round(event.loaded * 100 / event.total));
        }
      });
      const updatedProfile = response.data;
      const uploadedGallery = getGallery(updatedProfile);
      const oldGallery = getGallery(user);
      const addedPhoto = uploadedGallery.find((photo) => !oldGallery.includes(photo)) || uploadedGallery.at(-1);
      const nextForm = { ...form, photos: [...form.photos, addedPhoto].filter(Boolean).slice(0, 6) };
      const nextSavedForm = { ...savedForm, photos: uploadedGallery };
      setUser(updatedProfile);
      setForm(nextForm);
      setSavedForm(nextSavedForm);
      localStorage.setItem('user', JSON.stringify(updatedProfile));
      updateUser?.(updatedProfile);
      setActivePhoto(Math.max(0, nextForm.photos.length - 1));
      setNotice('Photo added to your profile.');
    } catch (uploadError) {
      setError(uploadError.response?.data?.message || 'Could not upload this photo. Please try again.');
      setFailedPhoto(file);
    } finally {
      setUploading(false);
    }
  };

  const setMainPhoto = (index) => {
    if (!form || index === 0 || index < 0 || index >= form.photos.length) return;
    const photos = [...form.photos];
    const [photo] = photos.splice(index, 1);
    photos.unshift(photo);
    updateForm('photos', photos);
    setActivePhoto(0);
  };

  const removePhoto = (index) => {
    if (!form) return;
    setForm((current) => ({ ...current, photos: current.photos.filter((_, photoIndex) => photoIndex !== index) }));
    setActivePhoto((current) => Math.min(current, Math.max(0, form.photos.length - 2)));
    setNotice('');
  };

  const handlePhotoPointerDown = (index) => {
    longPressFired.current = false;
    longPressTimer.current = window.setTimeout(() => {
      longPressFired.current = true;
      removePhoto(index);
    }, 650);
  };

  const cancelLongPress = () => window.clearTimeout(longPressTimer.current);

  const reorderPhoto = (targetIndex) => {
    if (draggedPhoto === null || draggedPhoto === targetIndex) return;
    setForm((current) => {
      const photos = [...current.photos];
      const [photo] = photos.splice(draggedPhoto, 1);
      photos.splice(targetIndex, 0, photo);
      return { ...current, photos };
    });
    setActivePhoto(targetIndex);
    setDraggedPhoto(null);
    setNotice('');
  };

  const handleCarouselTouchEnd = (event) => {
    if (touchStartX.current === null || !form.photos.length) return;
    const change = event.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(change) > 40) {
      setActivePhoto((current) => Math.max(0, Math.min(form.photos.length - 1, current + (change < 0 ? 1 : -1))));
    }
    touchStartX.current = null;
  };

  const unblockUser = async (userId) => {
    try {
      await axios.post(`${API_URL}/unblock/${userId}`, {}, { headers: AUTH_HEADER() });
      setBlockedUsers((current) => current.filter((item) => item._id !== userId));
      setBlockedError('');
    } catch (unblockError) {
      setBlockedError(unblockError.response?.data?.message || 'Could not unblock this user.');
    }
  };

  const confirmLogout = () => {
    setShowLogoutConfirmation(false);
    logout();
    navigate('/', { replace: true });
  };

  const deleteAccount = async () => {
    if (deleteConfirmation !== 'DELETE' || deletingAccount) return;
    setDeletingAccount(true);
    setDeleteError('');
    try {
      await axios.delete(`${API_URL}/users/me`, { headers: AUTH_HEADER() });
      logout();
      navigate('/register', { replace: true, state: { accountDeleted: true } });
    } catch (deleteRequestError) {
      setDeleteError(deleteRequestError.response?.data?.message || 'Could not delete your account. Please try again.');
      setDeletingAccount(false);
    }
  };

  if (loading) {
    return (
      <main className="profile-page">
        <div className="profile-shell profile-loading">
          <div className="profile-glass-card"><Sparkles size={24} /><p>Getting your profile ready…</p></div>
        </div>
      </main>
    );
  }

  if (!form || !user) {
    return (
      <main className="profile-page">
        <div className="profile-shell">
          <div className="profile-glass-card" role="alert">
            <p className="profile-error">{error || 'We could not load your profile.'}</p>
            <button type="button" className="profile-button profile-button-primary" onClick={fetchProfile}>Try again</button>
          </div>
        </div>
      </main>
    );
  }

  const updatePrivacy = (key, value) => {
    setForm((current) => ({
      ...current,
      profilePrivacy: { ...current.profilePrivacy, [key]: value }
    }));
    setNotice('');
  };
  const updatePrompt = (index, key, value) => {
    setForm((current) => ({
      ...current,
      promptAnswers: current.promptAnswers.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [key]: value } : item
      ))
    }));
    setNotice('');
  };
  const setField = (name) => (event) => updateForm(name, event.target.value);
  const updateLocation = (event) => {
    const { name, value } = event.target;
    setForm((current) => updateLocationFields(current, name, value));
    setNotice('');
    setError('');
  };
  const showAge = form.profilePrivacy.showAge;
  const locationLabel = formatProfileLocation(form, form.profilePrivacy.showCity);

  return (
    <main className="profile-page">
      <div className="profile-shell">
        <header className="profile-page-header">
          <button type="button" className="profile-back-button" onClick={() => navigate('/swipe')}>
            <ArrowLeft size={17} aria-hidden="true" /> Back to Swipe
          </button>
          <div>
            <p className="profile-eyebrow">YOUR SPACE, YOUR WAY</p>
            <h1>My profile</h1>
            <p className="profile-header-copy">Make your profile feel like you.</p>
          </div>
          <span className={`profile-unsaved-indicator ${isDirty ? 'is-dirty' : ''}`} aria-live="polite">
            <span />{isDirty ? 'Unsaved changes' : 'All changes saved'}
          </span>
        </header>

        {error && <div className={`profile-alert ${failedPhoto || saveFailed ? 'fun-error' : 'profile-alert-error'}`} role="alert">{failedPhoto && <span>{funCopy.uploadError} </span>}{error} {(failedPhoto || saveFailed) && <button type="button" onClick={() => failedPhoto ? addPhoto(failedPhoto) : handleSave()}>{funCopy.retry}</button>}</div>}
        {notice && <div className="profile-alert profile-alert-success" role="status"><Check size={16} />{notice}</div>}

        <section className="profile-card profile-hero-card" aria-label="Profile photos and identity">
          <div
            className="profile-cover"
            onTouchStart={(event) => { touchStartX.current = event.touches[0].clientX; }}
            onTouchEnd={handleCarouselTouchEnd}
          >
            {currentPhoto ? (
              <img className={uploading || saving ? 'fun-busy-image' : undefined} src={currentPhoto} alt={`${form.name || 'Your'} profile photo ${activePhoto + 1}`} />
            ) : (
              <div className="profile-empty-cover"><ImagePlus size={38} /><span>Your main photo goes here</span></div>
            )}
            {form.photos.length > 1 && (
              <>
                <button
                  type="button"
                  className="profile-cover-arrow previous"
                  aria-label="Previous photo"
                  onClick={() => setActivePhoto((current) => Math.max(0, current - 1))}
                  disabled={activePhoto === 0}
                >
                  <ChevronLeft size={22} />
                </button>
                <button
                  type="button"
                  className="profile-cover-arrow next"
                  aria-label="Next photo"
                  onClick={() => setActivePhoto((current) => Math.min(form.photos.length - 1, current + 1))}
                  disabled={activePhoto === form.photos.length - 1}
                >
                  <ChevronRight size={22} />
                </button>
                <div className="profile-photo-dots" aria-label={`Photo ${activePhoto + 1} of ${form.photos.length}`}>
                  {form.photos.map((photo, index) => (
                    <button
                      type="button"
                      key={`${photo}-${index}`}
                      className={index === activePhoto ? 'is-active' : ''}
                      aria-label={`Show photo ${index + 1}`}
                      aria-current={index === activePhoto ? 'true' : undefined}
                      onClick={() => setActivePhoto(index)}
                    />
                  ))}
                </div>
              </>
            )}
            <div className="profile-cover-count">{form.photos.length} / 6 photos</div>
          </div>

          <div className="profile-identity">
            <div className="profile-identity-copy">
              <p className="profile-eyebrow">YOUR PROFILE</p>
              <h2>{form.name || 'Your name'}{form.age && showAge ? <span>, {form.age}</span> : null}
                {user.isVerified && user.phoneVerified && <BadgeCheck className="profile-verified" size={22} aria-label="Phone verified" />}
                {isProfileOnline && <span className="profile-online-dot" aria-label="Online" />}
              </h2>
              <p>{user.username ? `@${user.username}` : 'No username yet'} · <button type="button" className="profile-username-link" onClick={() => navigate('/settings')}>{user.username ? 'Change in Settings' : 'Choose in Settings'}</button></p>
              <p className="profile-location-line"><MapPin size={16} />{locationLabel || 'Add your location below'}</p>
            </div>
            <button type="button" className="profile-outline-button" onClick={() => setShowPreview(true)}>
              <Eye size={16} /> Preview
            </button>
          </div>
          <label className="profile-city-visibility">
            <span><MapPin size={16} /> Show my city and state on my profile</span>
            <input
              type="checkbox"
              checked={form.profilePrivacy.showCity}
              onChange={(event) => updatePrivacy('showCity', event.target.checked)}
            />
            <span className="profile-checkbox" aria-hidden="true"><Check size={13} /></span>
          </label>

          <div className="profile-gallery-heading">
            <div><h3>Your photo gallery</h3><p>Tap to set a main photo · drag to reorder · hold to remove</p></div>
            <span>{form.photos.length} of 6</span>
          </div>
          <div className="profile-gallery-grid">
            {form.photos.map((photo, index) => (
              <div
                className={`profile-gallery-photo ${index === 0 ? 'is-main' : ''} ${draggedPhoto === index ? 'is-dragging' : ''}`}
                key={`${photo}-${index}`}
                draggable
                onDragStart={() => { cancelLongPress(); setDraggedPhoto(index); }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => reorderPhoto(index)}
                onDragEnd={() => setDraggedPhoto(null)}
                onPointerDown={() => handlePhotoPointerDown(index)}
                onPointerUp={cancelLongPress}
                onPointerLeave={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onContextMenu={(event) => {
                  event.preventDefault();
                  if (longPressFired.current) longPressFired.current = false;
                  else removePhoto(index);
                }}
              >
                <button
                  type="button"
                  className="profile-gallery-select"
                  aria-label={index === 0 ? 'Main profile photo' : `Set photo ${index + 1} as main profile photo`}
                  onClick={() => {
                    if (longPressFired.current) {
                      longPressFired.current = false;
                      return;
                    }
                    setMainPhoto(index);
                  }}
                >
                  <img src={photo} alt={`Profile photo ${index + 1}`} />
                </button>
                {index === 0 && <span className="profile-main-photo-tag">MAIN</span>}
                <button
                  type="button"
                  className="profile-gallery-delete"
                  aria-label={`Delete photo ${index + 1}`}
                  onClick={() => removePhoto(index)}
                ><X size={14} /></button>
              </div>
            ))}
            {form.photos.length < 6 && (
              <button
                type="button"
                className="profile-add-photo"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? <span className="profile-spinner" /> : <ImagePlus size={23} />}
                <strong>{uploading ? 'Uploading…' : 'Add photo'}</strong>
                <small>{6 - form.photos.length} left</small>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="profile-visually-hidden"
              onChange={(e) => {
                const file = e.target.files[0];
                if (file) 
              setCropImageSrc(URL.createObjectURL(file));
                e.target.value = '';
              }}
              disabled={uploading || form.photos.length >= 6}
            />
          </div>
        </section>

        <FunLoading active={uploading || saving} kind="upload" progress={uploading ? uploadProgress : null} />
        <section className="profile-card profile-completion-card">
          <div className="profile-completion-top">
            <div><p className="profile-eyebrow">FIRST IMPRESSIONS</p><h2>Profile completeness</h2></div>
            <strong>{completion.percent}%</strong>
          </div>
          <div className="profile-progress-track" role="progressbar" aria-valuenow={completion.percent} aria-valuemin="0" aria-valuemax="100">
            <span style={{ width: `${completion.percent}%` }} />
          </div>
          <button type="button" className="profile-missing-toggle" onClick={() => setShowMissing((visible) => !visible)}>
            <span>{completion.missing.length ? completion.missing[0] : 'Your profile is looking great!'}</span>
            <ChevronRight size={17} className={showMissing ? 'is-open' : ''} />
          </button>
          {showMissing && (
            <ul className="profile-missing-list">
              {completion.missing.length
                ? completion.missing.map((item) => <li key={item}><CircleHelp size={15} />{item}</li>)
                : <li><Check size={15} />Everything is complete</li>}
            </ul>
          )}
        </section>

        <section className="profile-card profile-section-card" aria-label="Phone verification">
          <PhoneVerification
            phone={user.phone || ''}
            phoneVerified={user.phoneVerified === true}
            disabled={saving}
            onVerified={(result) => {
              const updatedUser = { ...user, ...result };
              setUser(updatedUser);
              updateUser?.(updatedUser);
            }}
          />
        </section>

        <section className="profile-card profile-section-card" aria-labelledby="about-heading">
          <div className="profile-editor-section-heading">
            <span className="profile-section-icon"><Heart size={19} /></span>
            <div><p className="profile-eyebrow">THE GOOD STUFF</p><h2 id="about-heading">About you</h2></div>
          </div>
          <label className="profile-editor-field profile-bio-field">
            <span className="profile-field-label">Your bio</span>
            <textarea
              value={form.bio}
              onChange={(event) => updateForm('bio', event.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Tell people what makes you you..."
            />
            <small className="profile-character-count">{form.bio.length} / 500</small>
          </label>
          <label className="profile-editor-field">
            <span className="profile-field-label">A little more about me</span>
            <textarea
              value={form.aboutMe}
              onChange={(event) => updateForm('aboutMe', event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Share a little more about yourself..."
            />
          </label>

          <div className="profile-interests-heading">
            <div><h3>Interests</h3><p>Your shared interests make it easier to break the ice.</p></div>
            <span>{form.interests.length} selected</span>
          </div>
          <InterestPicker value={form.interests} onChange={(interests) => updateForm('interests', interests)} />
        </section>

        <section className="profile-card profile-section-card" aria-labelledby="details-heading">
          <div className="profile-editor-section-heading">
            <span className="profile-section-icon"><UserRound size={19} /></span>
            <div><p className="profile-eyebrow">THE DETAILS</p><h2 id="details-heading">A little more about you</h2></div>
          </div>
          <div className="profile-details-grid">
            <Field label="Name" icon={UserRound}>
              <input value={form.name} onChange={setField('name')} maxLength={80} placeholder="Your name" />
            </Field>
            <Field label="Age">
              <input type="number" min="18" max="60" value={form.age} onChange={setField('age')} placeholder="18+" />
            </Field>
            <Field label="Gender">
              <select value={form.gender} onChange={setField('gender')}>
                <option value="">Choose one</option>
                {DETAIL_OPTIONS.gender.map((item) => <option key={item} value={item.toLowerCase()}>{item}</option>)}
                {!DETAIL_OPTIONS.gender.includes(form.gender) && form.gender && <option value={form.gender}>{form.gender}</option>}
              </select>
            </Field>
            <Field label="Looking for">
              <select value={form.lookingFor} onChange={setField('lookingFor')}>
                <option value="">Choose one</option>
                {DETAIL_OPTIONS.lookingFor.map((item) => <option key={item} value={item.toLowerCase()}>{item}</option>)}
                {!DETAIL_OPTIONS.lookingFor.map((item) => item.toLowerCase()).includes(form.lookingFor) && form.lookingFor && (
                  <option value={form.lookingFor}>{form.lookingFor}</option>
                )}
              </select>
            </Field>
            <Field label="Height">
              <input value={form.height} onChange={setField('height')} maxLength={20} placeholder="e.g. 5' 8&quot;" />
            </Field>
            <Field label="Relationship status" icon={Heart}>
              <select value={form.relationshipStatus} onChange={setField('relationshipStatus')}>
                <option value="">Choose one</option>
                {DETAIL_OPTIONS.relationshipStatus.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
            <Field label="Job / School" icon={BriefcaseBusiness}>
              <input value={form.job} onChange={setField('job')} maxLength={100} placeholder="What do you do?" />
            </Field>
            <Field label="Education" icon={GraduationCap}>
              <select value={form.education} onChange={setField('education')}>
                <option value="">Choose one</option>
                {DETAIL_OPTIONS.education.map((item) => <option key={item} value={item}>{item}</option>)}
                {!DETAIL_OPTIONS.education.includes(form.education) && form.education && <option value={form.education}>{form.education}</option>}
              </select>
            </Field>
            <Field label="Religion / Faith" icon={ShieldCheck}>
              <input value={form.religion} onChange={setField('religion')} maxLength={100} placeholder="Optional" />
            </Field>
            <Field label="Languages" className="profile-full-field">
              <input
                value={form.languages.join(', ')}
                onChange={(event) => updateForm('languages', event.target.value.split(',').slice(0, 20))}
                placeholder="English, Yoruba..."
              />
              <small>Separate languages with commas.</small>
            </Field>
            <Field label="Smoking">
              <select value={form.smoking} onChange={setField('smoking')}>
                <option value="">Prefer not to say</option>
                {DETAIL_OPTIONS.smoking.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
            <Field label="Drinking">
              <select value={form.drinking} onChange={setField('drinking')}>
                <option value="">Prefer not to say</option>
                {DETAIL_OPTIONS.drinking.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
            <Field label="What are you looking for?" className="profile-full-field">
              <select value={form.seekingIntent} onChange={setField('seekingIntent')}>
                <option value="">Choose one</option>
                {DETAIL_OPTIONS.seekingIntent.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </Field>
          </div>

          <div className="profile-location-fields">
            <div className="profile-subheading"><MapPin size={17} /><div><h3>Location</h3><p>Only your city, state and country are shown — never your precise location.</p></div></div>
            <div className="profile-details-grid">
              <Field label="Country">
                <select name="country" value={form.country} onChange={updateLocation}>
                  <option value="">Choose a country</option>
                  {countryOptions.map((country) => <option key={country} value={country}>{country}</option>)}
                  {!countryOptions.includes(form.country) && form.country && <option value={form.country}>{form.country}</option>}
                </select>
              </Field>
              <Field label="State or region">
                <select name="state" value={form.state} onChange={updateLocation} disabled={!form.country}>
                  <option value="">Select state or region</option>
                  {getStateOptions(form.country).map((state) => <option key={state} value={state}>{state}</option>)}
                  {form.state && !getStateOptions(form.country).includes(form.state) && <option value={form.state}>{form.state}</option>}
                </select>
              </Field>
              <Field label="City (optional)">
                <input value={form.location} onChange={setField('location')} maxLength={100} placeholder="Your city" />
              </Field>
            </div>
          </div>

          <div className="profile-prompts">
            <div className="profile-subheading"><Sparkles size={17} /><div><h3>Prompt answers</h3><p>Pick up to three prompts that sound like you.</p></div></div>
            {form.promptAnswers.map((item, index) => (
              <div className="profile-prompt-row" key={`prompt-${index}`}>
                <select
                  value={item.prompt}
                  onChange={(event) => updatePrompt(index, 'prompt', event.target.value)}
                  aria-label={`Prompt ${index + 1}`}
                >
                  <option value="">Choose a prompt</option>
                  {PROFILE_PROMPTS.map((prompt) => <option key={prompt} value={prompt}>{prompt}</option>)}
                </select>
                <input
                  value={item.answer}
                  onChange={(event) => updatePrompt(index, 'answer', event.target.value)}
                  maxLength={300}
                  placeholder="Write your answer..."
                  aria-label={`Answer ${index + 1}`}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="profile-card profile-section-card" aria-labelledby="privacy-heading">
          <div className="profile-editor-section-heading">
            <span className="profile-section-icon"><ShieldCheck size={19} /></span>
            <div><p className="profile-eyebrow">YOU'RE IN CONTROL</p><h2 id="privacy-heading">Privacy &amp; discovery</h2></div>
          </div>
          <div className="profile-visibility-control">
            <div><strong>Who can see me</strong><small>Choose who can discover your profile.</small></div>
            <div className="profile-segmented-control" role="group" aria-label="Who can see me">
              {[
                ['everyone', 'Everyone'],
                ['verified', 'Verified only']
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={form.profilePrivacy.whoCanSeeMe === value ? 'is-selected' : ''}
                  aria-pressed={form.profilePrivacy.whoCanSeeMe === value}
                  onClick={() => updatePrivacy('whoCanSeeMe', value)}
                >{label}</button>
              ))}
            </div>
          </div>
          <Toggle
            label="Show me in Swipe"
            description="Turn this off to pause your profile."
            checked={form.profilePrivacy.showInSwipe}
            onChange={(value) => updatePrivacy('showInSwipe', value)}
          />
          <Toggle
            label="Show my age"
            description="Hide your age while keeping your profile visible."
            checked={form.profilePrivacy.showAge}
            onChange={(value) => updatePrivacy('showAge', value)}
          />
          <Toggle
            label="Show my distance"
            description="Let people see how far away you are."
            checked={form.profilePrivacy.showDistance}
            onChange={(value) => updatePrivacy('showDistance', value)}
          />
          <Toggle
            label="Show online status"
            description="Let people see when you’re active."
            checked={form.showOnlineStatus}
            onChange={(value) => updateForm('showOnlineStatus', value)}
          />
          <Toggle
            label="Incognito"
            description="Hide from Swipe while keeping your chats."
            checked={form.profilePrivacy.incognito}
            onChange={(value) => updatePrivacy('incognito', value)}
          />
          <div className="profile-blocked-section">
            <div className="profile-subheading"><ShieldCheck size={17} /><div><h3>Blocked users</h3><p>Blocked profiles won’t appear in your Swipe deck.</p></div></div>
            {blockedError && <p className="profile-inline-error" role="alert">{blockedError}</p>}
            {blockedUsers.length ? (
              <ul className="profile-blocked-list">
                {blockedUsers.map((blockedUser) => (
                  <li key={blockedUser._id}>
                    <img src={blockedUser.profilePic} alt="" />
                    <span>{blockedUser.name || 'Cuzzo member'}</span>
                    <button type="button" onClick={() => unblockUser(blockedUser._id)}>Unblock</button>
                  </li>
                ))}
              </ul>
            ) : <p className="profile-empty-note">You haven’t blocked anyone.</p>}
            <button type="button" className="profile-text-link" onClick={() => navigate('/settings')}>Manage safety settings <ChevronRight size={15} /></button>
          </div>
        </section>

        <section className="profile-card profile-danger-card" aria-labelledby="danger-heading">
          <div className="profile-editor-section-heading">
            <span className="profile-section-icon is-danger"><CircleHelp size={19} /></span>
            <div><p className="profile-eyebrow">ACCOUNT</p><h2 id="danger-heading">Settings &amp; account</h2></div>
          </div>
          <button type="button" className="profile-danger-link" onClick={() => navigate('/settings')}>
            <Pencil size={17} /><span><strong>Settings</strong><small>Appearance, notifications and more</small></span><ChevronRight size={17} />
          </button>
          <button type="button" className="profile-danger-link" onClick={() => setShowLogoutConfirmation(true)}>
            <LogOut size={17} /><span><strong>Log out</strong><small>Sign out of Cuzzo on this device</small></span><ChevronRight size={17} />
          </button>
          <button type="button" className="profile-danger-link is-delete" onClick={() => setShowDeleteConfirmation(true)}>
            <Trash2 size={17} /><span><strong>Delete account</strong><small>Permanently remove your account and data</small></span><ChevronRight size={17} />
          </button>
        </section>
      </div>

      {isDirty && (
        <div className="profile-save-bar">
          <span><span className="profile-save-dot" /> {error || 'Unsaved changes'}</span>
          <button type="button" className="profile-button profile-button-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      )}

      {showPreview && (
        <div className="profile-modal-backdrop" onClick={() => setShowPreview(false)}>
          <section className="profile-preview-modal" role="dialog" aria-modal="true" aria-labelledby="profile-preview-heading" onClick={(event) => event.stopPropagation()}>
            <div className="profile-modal-heading">
              <div><p className="profile-eyebrow">THE WAY OTHERS SEE YOU</p><h2 id="profile-preview-heading">Profile preview</h2></div>
              <button type="button" className="profile-icon-button" onClick={() => setShowPreview(false)} aria-label="Close preview"><X size={20} /></button>
            </div>
            <div className="profile-preview-card">
              {form.photos[0] ? <img className="profile-preview-photo" src={form.photos[0]} alt="" /> : <div className="profile-preview-placeholder"><ImagePlus size={32} /></div>}
                <div className="profile-preview-copy">
                  <h3>{form.name || 'Your name'}{showAge && form.age ? `, ${form.age}` : ''}
                  {user.isVerified && user.phoneVerified && <BadgeCheck size={19} className="profile-verified" aria-label="Phone verified" />}
                  {isProfileOnline && form.showOnlineStatus && <span className="profile-online-dot" />}
                </h3>
                {user.username && <p>@{user.username}</p>}
                {locationLabel && <p className="profile-preview-location"><MapPin size={14} />{locationLabel}</p>}
                {form.bio && <p>{form.bio}</p>}
                <div className="profile-preview-chips">
                  {[form.gender || 'Other', form.lookingFor && `Looking for ${form.lookingFor}`, form.seekingIntent]
                    .filter(Boolean)
                    .map((detail) => <span key={detail}>{detail}</span>)}
                </div>
                {form.interests.length > 0 && (
                  <div className="profile-preview-chips">
                    {form.interests.slice(0, 3).map((interest) => <span key={interest}>{interest}</span>)}
                  </div>
                )}
                {form.promptAnswers.filter((item) => item.prompt && item.answer.trim()).map((item) => (
                  <div className="profile-preview-prompt" key={item.prompt}>
                    <strong>{item.prompt}</strong>
                    <span>{item.answer}</span>
                  </div>
                ))}
                {form.profilePrivacy.showDistance && <small className="profile-preview-distance">Distance is shared only when location is available.</small>}
              </div>
            </div>
            <p className="profile-preview-note"><Eye size={15} /> This preview uses your current edits. Save changes to update your Swipe profile.</p>
            <button type="button" className="profile-button profile-button-primary profile-preview-close" onClick={() => setShowPreview(false)}>Done</button>
          </section>
        </div>
      )}

      {showLogoutConfirmation && (
        <div className="profile-modal-backdrop" onClick={() => setShowLogoutConfirmation(false)}>
          <section className="profile-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="profile-logout-heading" onClick={(event) => event.stopPropagation()}>
            <span className="profile-confirm-icon"><LogOut size={22} /></span>
            <h2 id="profile-logout-heading">Log out?</h2>
            <p>You can sign back in whenever you’re ready.</p>
            <div className="profile-modal-actions">
              <button type="button" className="profile-button profile-button-soft" onClick={() => setShowLogoutConfirmation(false)}>Cancel</button>
              <button type="button" className="profile-button profile-button-primary" onClick={confirmLogout}>Log out</button>
            </div>
          </section>
        </div>
      )}

      {showDeleteConfirmation && (
        <div className="profile-modal-backdrop" onClick={() => !deletingAccount && setShowDeleteConfirmation(false)}>
          <section className="profile-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="profile-delete-heading" onClick={(event) => event.stopPropagation()}>
            <span className="profile-confirm-icon is-danger"><Trash2 size={22} /></span>
            <h2 id="profile-delete-heading">Delete your account?</h2>
            <p>This permanently deletes your account and associated data. This can’t be undone.</p>
            <label className="profile-delete-confirmation">
              Type DELETE to confirm
              <input value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} disabled={deletingAccount} autoComplete="off" />
            </label>
            {deleteError && <p className="profile-inline-error" role="alert">{deleteError}</p>}
            <div className="profile-modal-actions">
              <button type="button" className="profile-button profile-button-soft" onClick={() => setShowDeleteConfirmation(false)} disabled={deletingAccount}>Cancel</button>
              <button type="button" className="profile-button profile-button-danger" onClick={deleteAccount} disabled={deleteConfirmation !== 'DELETE' || deletingAccount}>
                {deletingAccount ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </section>
        </div>
      )}
        {cropImageSrc && (
          <ImageCropper
            imageSrc={cropImageSrc}
            onCancel={() => setCropImageSrc(null)}
            onCropDone={(croppedBlob) => {
              const croppedFile = new 
        File([croppedBlob], 'photo.jpg', { type: 'image/jpeg' });
              addPhoto(croppedFile);
              setCropImageSrc(null);
            }}
          />
        )}
     </main>
    );
    }
