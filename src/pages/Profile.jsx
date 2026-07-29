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
  const navigate = useNavigate();
  const { logout } = useAuth();

  // FETCH USER WHEN PAGE LOADS
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(`${API_URL}/profile/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setUser(res.data);
        setFormData({
          name: res.data.name || '',
          email: res.data.email || '',
          bio: res.data.bio || '',
          phone: res.data.phone || ''
        });
        localStorage.setItem('user', JSON.stringify(res.data));
      } catch (err) {
        console.error('Failed to fetch user:', err);
      }
    };
    fetchUser();
  }, []);

  // HANDLE INPUT CHANGE
  const handleChange = (e) => {
    setFormData({...formData, [e.target.name]: e.target.value });
  };

  // HANDLE SAVE PROFILE
  const handleSave = async () => {
    setSaving(true);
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
      alert(err.response?.data?.message || 'Failed to update profile');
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
      console.log('Upload success:', res.data);
      setUser(res.data); // update state with new pic
      localStorage.setItem('user', JSON.stringify(res.data));
      alert('Profile photo updated!');
    } catch (err) {
      alert('Upload failed. Try again');
      console.error('Upload error:', err.response?.data || err);
    } finally {
      setUploading(false);
    }
  };

  const handleLogoutClick = () => {
    logout();
    navigate('/login');
  };

  if (!user) return <p style={{ textAlign: 'center', marginTop: '50px' }}>Loading...</p>;

  return (
    <div style={container}>
      <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@400;700&family=Poppins:wght@400;600;700&display=swap" rel="stylesheet" />

      <div style={card}>
        {/* PROFILE PICTURE WITH UPLOAD */}
        <div style={{ marginBottom: '20px' }}>
          <img
            src={user.profilePic || 'https://via.placeholder.com/200'}
            alt="profile"
            className="cursor-pointer hover:scale-105 transition"
            style={{
              width: '200px',
              height: '250px',
              borderRadius: '16px',
              objectFit: 'cover',
              border: '4px solid #f1e3a8',
              marginBottom: '10px'
            }}
          />
          <br />
          <label style={btnSecondary}>
            {uploading? 'Uploading...' : 'Change Photo'}
            <input type="file" accept="image/*" onChange={handleUpload} style={{ display: 'none' }} disabled={uploading} />
          </label>
        </div>

        {/* EDIT MODE */}
        {isEditing? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
            <input name="name" value={formData.name} onChange={handleChange} placeholder="Name" style={input} />
            <input name="email" value={formData.email} onChange={handleChange} placeholder="Email" style={input} />
            <input name="phone" value={formData.phone} onChange={handleChange} placeholder="Phone" style={input} />
            <textarea name="bio" value={formData.bio} onChange={handleChange} placeholder="Bio" maxLength="150" style={{...input, height: '80px', resize: 'none'}} />

            <div style={{ display: 'flex', gap: '10px' }}>
              <button style={btnPrimary} onClick={handleSave} disabled={saving}>
                {saving? 'Saving...' : 'Save'}
              </button>
              <button style={btnSecondary} onClick={() => setIsEditing(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: '30px' }}>
            <h2 style={{ color: '#1e3a8a', fontSize: '32px', margin: '0', fontFamily: 'Dancing Script, cursive' }}>
              {user.name || 'Cuzzo User'}
            </h2>
            <p style={{ color: '#64748b', marginBottom: '10px' }}>{user.email}</p>
            <p style={{ color: '#64748b', marginBottom: '10px' }}><b>Phone:</b> {user.phone || 'Not set'}</p>
            <p style={{ color: '#64748b', marginBottom: '20px' }}><b>Bio:</b> {user.bio || 'No bio yet'}</p>
            <button style={btnSecondary} onClick={() => setIsEditing(true)}>Edit Profile</button>
          </div>
        )}

        {/* BUTTONS */}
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
  padding: '40px',
  borderRadius: '30px',
  width: '100%',
  maxWidth: '400px',
  textAlign: 'center',
  boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
};

const btnGroup = {
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const btnPrimary = {
  padding: '14px',
  background: 'linear-gradient(90deg, #2563eb, #1e3a8a)',
  color: 'white',
  border: 'none',
  borderRadius: '12px',
  fontSize: '16px',
  fontWeight: '700',
  cursor: 'pointer'
};

const btnSecondary = {
  padding: '14px',
  background: 'white',
  color: '#2563eb',
  border: '2px solid #2563eb',
  borderRadius: '12px',
  fontSize: '16px',
  fontWeight: '700',
  cursor: 'pointer'
};

const btnDanger = {
  padding: '14px',
  background: '#ef4444',
  color: 'white',
  border: 'none',
  borderRadius: '12px',
  fontSize: '16px',
  fontWeight: '700',
  cursor: 'pointer',
  marginTop: '10px',
};

const input = {
  padding: '12px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  fontSize: '14px',
  fontFamily: 'Poppins, sans-serif',
  outline: 'none'
};