import { useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { countryOptions, getStateOptions } from '../utils/locationData';
import InterestPicker from '../components/InterestPicker';
import { DISCOVER_LOCATIONS } from '../utils/discoverOptions';

const API_URL = `${(import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '')}/api`;

export default function Profile() {
  const [user, setUser] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', bio: '', phone: '', country: '', state: '', location: '', aboutMe: '', gender: '', lookingFor: '', interests: [] });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [cropImage, setCropImage] = useState(null);
  const [cropState, setCropState] = useState({ x: 0, y: 0, width: 100, height: 100 });
  const [isCropping, setIsCropping] = useState(false);
  const fileInputRef = useRef(null);
  const navigate = useNavigate();
  const { logout } = useAuth();

  // FETCH USER WHEN PAGE LOADS
  useEffect(() => {
    const fetchUser = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      try {
        setError('');
        const res = await axios.get(`${API_URL}/profile/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        const profileUser = res.data || {};
        setUser(profileUser);
        setFormData({
          name: profileUser.name || '',
          email: profileUser.email || '',
          bio: profileUser.bio || '',
          phone: profileUser.phone || '',
          country: profileUser.country || profileUser.location || '',
          state: profileUser.state || '',
          location: DISCOVER_LOCATIONS.includes(profileUser.location) ? profileUser.location : '',
          aboutMe: profileUser.aboutMe || '',
          gender: profileUser.gender || '',
          lookingFor: profileUser.lookingFor || '',
          interests: Array.isArray(profileUser.interests) ? profileUser.interests : []
        });
        localStorage.setItem('user', JSON.stringify(profileUser));
      } catch (err) {
        console.error('Failed to fetch user:', err);
        setError('We could not load your profile right now.');
        const savedUser = localStorage.getItem('user');
        if (savedUser) {
          try {
            const parsed = JSON.parse(savedUser);
            setUser(parsed);
            setFormData({
              name: parsed.name || '',
              email: parsed.email || '',
              bio: parsed.bio || '',
              phone: parsed.phone || '',
              country: parsed.country || parsed.location || '',
              state: parsed.state || '',
              location: DISCOVER_LOCATIONS.includes(parsed.location) ? parsed.location : '',
              aboutMe: parsed.aboutMe || '',
              gender: parsed.gender || '',
              lookingFor: parsed.lookingFor || '',
              interests: Array.isArray(parsed.interests) ? parsed.interests : []
            });
          } catch {
            // ignore parse errors
          }
        }
      }
    };

    fetchUser();
  }, [navigate]);

  // HANDLE INPUT CHANGE
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'country' ? { state: '' } : {})
    }));
  };

  // HANDLE SAVE PROFILE
  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const { email, location, ...profileData } = formData;
      const res = await axios.put(`${API_URL}/profile/update`, {
        ...profileData,
        ...(location ? { location } : {})
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUser(res.data);
      localStorage.setItem('user', JSON.stringify(res.data));
      setIsEditing(false);
      alert('Profile updated successfully!');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update profile');
      console.error('Update error:', err);
    }
    setSaving(false);
  };

  const handleImageSelection = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setCropImage(reader.result);
      setCropState({ x: 0, y: 0, width: 100, height: 100 });
      setIsCropping(true);
    };
    reader.readAsDataURL(file);
  };

  const handleCropChange = (e) => {
    const { name, value } = e.target;
    setCropState((prev) => ({
      ...prev,
      [name]: Number(value)
    }));
  };

  const handleCropConfirm = async () => {
    if (!cropImage) return;

    const img = new Image();
    img.src = cropImage;

    await new Promise((resolve) => {
      img.onload = resolve;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 750;
    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    const sourceWidth = img.width;
    const sourceHeight = img.height;
    const cropWidth = (cropState.width / 100) * sourceWidth;
    const cropHeight = (cropState.height / 100) * sourceHeight;
    const offsetX = (cropState.x / 100) * sourceWidth;
    const offsetY = (cropState.y / 100) * sourceHeight;

    ctx.drawImage(img, offsetX, offsetY, cropWidth, cropHeight, 0, 0, 600, 750);

    const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const blob = await fetch(croppedDataUrl).then((res) => res.blob());
    const file = new File([blob], 'profile-picture.jpg', { type: 'image/jpeg' });

    setUploading(true);
    const formDataUpload = new FormData();
    formDataUpload.append('profilePic', file);

    const token = localStorage.getItem('token');
    try {
      const res = await axios.post(`${API_URL}/profile/upload`, formDataUpload, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const updatedUser = res.data;
      const updatedProfilePic = updatedUser.profilePic || croppedDataUrl;

      setUser({ ...updatedUser, profilePic: updatedProfilePic });
      localStorage.setItem('user', JSON.stringify({ ...updatedUser, profilePic: updatedProfilePic }));
      setError('');
      setIsCropping(false);
      setCropImage(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      alert('Profile photo updated!');
    } catch (err) {
      setError(err.response?.data?.message
        || (err.response
          ? `Upload failed (${err.response.status}). Please try again.`
          : 'Could not reach the upload server. Check your connection and try again.'));
      console.error('Upload error:', err.response?.data || err);
    } finally {
      setUploading(false);
    }
  };

  const handleLogoutClick = () => {
    logout();
    navigate('/login');
  };

  if (!user) return (
    <div style={container}>
      <div style={card}>
        <h2 style={heading}>Loading your profile...</h2>
        <p style={mutedText}>Please wait a moment.</p>
      </div>
    </div>
  );

  return (
    <div style={container}>
      <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@400;700&family=Poppins:wght@400;600;700&display=swap" rel="stylesheet" />

      <div style={card}>
        <div style={avatarWrap}>
          <img
            src={user.profilePic || 'https://via.placeholder.com/200'}
            alt="profile"
            style={avatar}
          />
          <label style={uploadLabel}>
            {uploading ? 'Uploading...' : 'Change Photo'}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageSelection} style={{ display: 'none' }} disabled={uploading} />
          </label>
        </div>

        {error && <div style={errorBox}>{error}</div>}

        {isCropping && cropImage && (
          <div style={cropPanel}>
            <img src={cropImage} alt="Crop preview" style={cropPreview} />
            <div style={cropControls}>
              <label style={cropLabel}>Left</label>
              <input type="range" name="x" min="0" max="100" value={cropState.x} onChange={handleCropChange} />
              <label style={cropLabel}>Top</label>
              <input type="range" name="y" min="0" max="100" value={cropState.y} onChange={handleCropChange} />
              <label style={cropLabel}>Width</label>
              <input type="range" name="width" min="40" max="100" value={cropState.width} onChange={handleCropChange} />
              <label style={cropLabel}>Height</label>
              <input type="range" name="height" min="40" max="100" value={cropState.height} onChange={handleCropChange} />
            </div>
            <div style={inlineButtons}>
              <button style={btnPrimary} onClick={handleCropConfirm} disabled={uploading}>
                {uploading ? 'Saving photo...' : 'Save photo'}
              </button>
              <button style={btnSecondary} onClick={() => { setIsCropping(false); setCropImage(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {isEditing ? (
          <div style={formGroup}>
            <input name="name" value={formData.name} onChange={handleChange} placeholder="Name" style={input} />
            <div style={readonlyField}> 
              <span style={readonlyLabel}>Email</span>
              <span style={readonlyValue}>{formData.email}</span>
            </div>
            <input name="phone" value={formData.phone} onChange={handleChange} placeholder="Phone" style={input} />
            <textarea name="bio" value={formData.bio} onChange={handleChange} placeholder="Bio" maxLength="150" style={{ ...input, height: '84px', resize: 'none' }} />
            <textarea name="aboutMe" value={formData.aboutMe} onChange={handleChange} placeholder="About me" maxLength="260" style={{ ...input, height: '84px', resize: 'none' }} />
            <div style={{ textAlign: 'left' }}>
              <p style={{ ...mutedText, marginBottom: '8px' }}>Interests</p>
              <InterestPicker
                value={formData.interests}
                onChange={(interests) => setFormData((current) => ({ ...current, interests }))}
              />
            </div>
            <select name="country" value={formData.country} onChange={handleChange} style={input}>
              <option value="">Select country</option>
              {countryOptions.map((country) => <option key={country} value={country}>{country}</option>)}
            </select>
            <select name="state" value={formData.state} onChange={handleChange} style={input} disabled={!formData.country}>
              <option value="">Select state</option>
              {getStateOptions(formData.country).map((stateName) => <option key={stateName} value={stateName}>{stateName}</option>)}
            </select>
            <select name="location" value={formData.location} onChange={handleChange} style={input}>
              <option value="">Select location</option>
              {DISCOVER_LOCATIONS.filter((location) => location !== 'All').map((location) => (
                <option key={location} value={location}>{location}</option>
              ))}
            </select>
            <select name="gender" value={formData.gender} onChange={handleChange} style={input}>
              <option value="">I am...</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="both">Other</option>
            </select>
            <select name="lookingFor" value={formData.lookingFor} onChange={handleChange} style={input}>
              <option value="">Looking for...</option>
              <option value="male">Men</option>
              <option value="female">Women</option>
              <option value="both">Both</option>
            </select>

            <div style={inlineButtons}>
              <button style={btnPrimary} onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button style={btnSecondary} onClick={() => setIsEditing(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div style={profileInfo}>
            <h2 style={heading}>{user.name || 'Cuzzo User'}</h2>
            <p style={mutedText}>{user.email}</p>
            <p style={mutedText}><b>Phone:</b> {user.phone || 'Not set'}</p>
            <p style={mutedText}><b>Bio:</b> {user.bio || 'No bio yet'}</p>
            <p style={mutedText}><b>Location:</b> {DISCOVER_LOCATIONS.includes(user.location) ? user.location : user.state ? `${user.state}, ${user.country || user.location || 'Unknown'}` : user.country || user.location || 'Not set'}</p>
            <p style={mutedText}><b>About:</b> {user.aboutMe || 'Tell people more about yourself'}</p>
            <p style={mutedText}><b>Interests:</b> {user.interests?.join(', ') || 'Not set'}</p>
            <p style={mutedText}><b>Looking for:</b> {user.lookingFor || 'Not set'}</p>
            <button style={btnSecondary} onClick={() => setIsEditing(true)}>Edit Profile</button>
          </div>
        )}

        <div style={btnGroup}>
          <button style={btnSecondary} onClick={() => navigate('/settings')}>
            Settings &amp; blocked users
          </button>
          <button style={btnPrimary} onClick={() => navigate('/complete-profile')}>
            Complete Your Profile
          </button>
          <button style={btnPrimary} onClick={() => navigate('/swipe')}>
            Start Swiping
          </button>
          <button style={btnSecondary} onClick={() => navigate('/matches')}>
            My Matches
          </button>
          <button style={btnDanger} onClick={handleLogoutClick}>
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}

// STYLES
const container = {
  minHeight: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
  fontFamily: 'Poppins, sans-serif',
  padding: '20px',
};

const card = {
  background: 'white',
  padding: '32px 24px',
  borderRadius: '24px',
  width: '100%',
  maxWidth: '420px',
  textAlign: 'center',
  boxShadow: '0 20px 60px rgba(0,0,0,0.28)',
};

const avatarWrap = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '10px',
  marginBottom: '18px',
};

const avatar = {
  width: '180px',
  height: '220px',
  borderRadius: '18px',
  objectFit: 'cover',
  border: '4px solid #f1e3a8',
};

const uploadLabel = {
  padding: '10px 14px',
  background: 'white',
  color: '#2563eb',
  border: '2px solid #2563eb',
  borderRadius: '999px',
  fontSize: '14px',
  fontWeight: '700',
  cursor: 'pointer',
};

const errorBox = {
  background: '#fef2f2',
  color: '#b91c1c',
  padding: '10px 12px',
  borderRadius: '10px',
  marginBottom: '12px',
  fontSize: '14px',
};

const cropPanel = {
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  marginBottom: '14px',
  padding: '12px',
  border: '1px solid #e2e8f0',
  borderRadius: '14px',
  background: '#f8fafc',
};

const cropPreview = {
  width: '100%',
  maxHeight: '220px',
  objectFit: 'cover',
  borderRadius: '12px',
  border: '1px solid #cbd5e1',
};

const cropControls = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
};

const cropLabel = {
  fontSize: '12px',
  fontWeight: '700',
  color: '#475569',
};

const formGroup = {
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  marginBottom: '18px',
};

const profileInfo = {
  marginBottom: '20px',
};

const heading = {
  color: '#1e3a8a',
  fontSize: '28px',
  margin: '0 0 6px',
  fontFamily: 'Dancing Script, cursive',
};

const mutedText = {
  color: '#64748b',
  margin: '0 0 8px',
  fontSize: '14px',
};

const btnGroup = {
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const inlineButtons = {
  display: 'flex',
  gap: '10px',
};

const btnPrimary = {
  padding: '12px 14px',
  background: 'linear-gradient(90deg, #2563eb, #1e3a8a)',
  color: 'white',
  border: 'none',
  borderRadius: '12px',
  fontSize: '15px',
  fontWeight: '700',
  cursor: 'pointer',
};

const btnSecondary = {
  padding: '12px 14px',
  background: 'white',
  color: '#2563eb',
  border: '2px solid #2563eb',
  borderRadius: '12px',
  fontSize: '15px',
  fontWeight: '700',
  cursor: 'pointer',
};

const btnDanger = {
  padding: '12px 14px',
  background: '#ef4444',
  color: 'white',
  border: 'none',
  borderRadius: '12px',
  fontSize: '15px',
  fontWeight: '700',
  cursor: 'pointer',
  marginTop: '8px',
};

const input = {
  padding: '12px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  fontSize: '14px',
  fontFamily: 'Poppins, sans-serif',
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
};

const readonlyField = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '4px',
  padding: '12px',
  borderRadius: '10px',
  border: '1px solid #e2e8f0',
  background: '#f8fafc',
  color: '#475569',
  fontSize: '14px',
};

const readonlyLabel = {
  fontSize: '12px',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: '#64748b',
  fontWeight: '700',
};

const readonlyValue = {
  fontSize: '14px',
  color: '#0f172a',
  fontWeight: '600',
};