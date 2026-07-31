import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

const API_URL = 'http://localhost:5000/api'; // change to your backend URL

export default function Profile() {
  const [user, setUser] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', bio: '', phone: '' });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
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
          phone: profileUser.phone || ''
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
              phone: parsed.phone || ''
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
    setFormData({...formData, [e.target.name]: e.target.value });
  };

  // HANDLE SAVE PROFILE
  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const res = await axios.put(`${API_URL}/profile/update`, formData, {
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

  // HANDLE UPLOAD
  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    const formDataUpload = new FormData();
    formDataUpload.append('profilePic', file); // must match backend: upload.single('profilePic')

    const token = localStorage.getItem('token');
    try {
      const res = await axios.post(`${API_URL}/profile/upload`, formDataUpload, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });

      const updatedUser = res.data;
      const updatedProfilePic = updatedUser.profilePic || URL.createObjectURL(file);

      setUser({ ...updatedUser, profilePic: updatedProfilePic });
      localStorage.setItem('user', JSON.stringify({ ...updatedUser, profilePic: updatedProfilePic }));
      setError('');
      alert('Profile photo updated!');
    } catch (err) {
      setError('Upload failed. Please try again.');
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
            <input type="file" accept="image/*" onChange={handleUpload} style={{ display: 'none' }} disabled={uploading} />
          </label>
        </div>

        {error && <div style={errorBox}>{error}</div>}

        {isEditing ? (
          <div style={formGroup}>
            <input name="name" value={formData.name} onChange={handleChange} placeholder="Name" style={input} />
            <input name="email" value={formData.email} onChange={handleChange} placeholder="Email" style={input} />
            <input name="phone" value={formData.phone} onChange={handleChange} placeholder="Phone" style={input} />
            <textarea name="bio" value={formData.bio} onChange={handleChange} placeholder="Bio" maxLength="150" style={{ ...input, height: '84px', resize: 'none' }} />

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
            <button style={btnSecondary} onClick={() => setIsEditing(true)}>Edit Profile</button>
          </div>
        )}

        <div style={btnGroup}>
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