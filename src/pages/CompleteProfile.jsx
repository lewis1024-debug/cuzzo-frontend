import { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './Auth.css';

const inputStyle = {
  width: '100%',
  marginBottom: '10px',
  padding: '12px 14px',
  borderRadius: '12px',
  border: '1px solid #e2e8f0',
  fontSize: '14px',
  fontFamily: 'Poppins, sans-serif',
  outline: 'none',
  boxSizing: 'border-box'
};

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

const emptyForm = {
  name: '',
  bio: '',
  phone: '',
  country: '',
  aboutMe: '',
  lookingFor: '',
  gender: ''
};

export default function CompleteProfile() {
  const [formData, setFormData] = useState(emptyForm);
  const [selectedFile, setSelectedFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    const fetchProfile = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/profile/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        const user = res.data || {};
        setFormData({
          name: user.name || '',
          bio: user.bio || '',
          phone: user.phone || '',
          country: user.country || user.location || '',
          aboutMe: user.aboutMe || '',
          lookingFor: user.lookingFor || '',
          gender: user.gender || ''
        });
        setPhotoPreview(user.profilePic || '');
      } catch (err) {
        console.error('Failed to load profile', err);
        setError('We could not load your profile. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [navigate]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const uploadPhoto = async () => {
    if (!selectedFile) {
      return photoPreview || '';
    }

    const token = localStorage.getItem('token');
    setUploading(true);

    try {
      const formDataUpload = new FormData();
      formDataUpload.append('profilePic', selectedFile);

      const res = await axios.post(`${API_URL}/api/profile/upload`, formDataUpload, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });

      return res.data?.profilePic || '';
    } catch (err) {
      throw new Error(err.response?.data?.message || 'Photo upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!photoPreview) {
      setError('Please upload a profile picture before continuing.');
      return;
    }

    const requiredFields = ['bio', 'phone', 'country', 'aboutMe', 'lookingFor'];
    const missing = requiredFields.find((field) => !String(formData[field]).trim());

    if (missing) {
      setError('Please complete your bio, phone number, country, about me, and looking for.');
      return;
    }

    const token = localStorage.getItem('token');
    setSaving(true);

    try {
      const uploadedProfilePic = await uploadPhoto();
      const payload = {
        ...formData,
        name: formData.name.trim(),
        bio: formData.bio.trim(),
        phone: formData.phone.trim(),
        country: formData.country.trim(),
        aboutMe: formData.aboutMe.trim(),
        lookingFor: formData.lookingFor.trim().toLowerCase(),
        gender: formData.gender ? formData.gender.trim().toLowerCase() : '',
        ...(uploadedProfilePic ? { profilePic: uploadedProfilePic } : {})
      };

      const res = await axios.put(`${API_URL}/api/profile/update`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      localStorage.setItem('user', JSON.stringify(res.data));
      navigate('/swipe');
    } catch (err) {
      setError(err.message || 'We could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="auth-container">
        <div className="auth-box">
          <h2>Setting up your profile</h2>
          <p>Loading your details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <div className="auth-box" style={{ maxWidth: '560px', padding: '32px 28px' }}>
        <h1 className="logo">CUZZO'S ✨</h1>
        <h2 style={{ marginBottom: '6px' }}>Complete your profile</h2>
        <p style={{ color: '#64748b', marginBottom: '18px', fontSize: '14px' }}>
          Add a photo and share a little more about yourself before you start swiping.
        </p>

        {error && <p className="auth-error">{error}</p>}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '12px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700, color: '#334155' }}>
              Profile picture
            </label>
            {photoPreview ? (
              <img src={photoPreview} alt="Preview" style={{ width: '100%', maxHeight: '220px', objectFit: 'cover', borderRadius: '16px', marginBottom: '8px' }} />
            ) : null}
            <input type="file" accept="image/*" onChange={handleFileChange} style={{ width: '100%', padding: '10px 0' }} />
          </div>

          <input name="name" value={formData.name} onChange={handleChange} placeholder="Name" style={inputStyle} />
          <textarea name="bio" value={formData.bio} onChange={handleChange} placeholder="Short bio" maxLength="140" required style={{ ...inputStyle, minHeight: '90px' }} />
          <input name="phone" value={formData.phone} onChange={handleChange} placeholder="Phone number" required style={inputStyle} />
          <input name="country" value={formData.country} onChange={handleChange} placeholder="Country" required style={inputStyle} />
          <textarea name="aboutMe" value={formData.aboutMe} onChange={handleChange} placeholder="About me" maxLength="260" required style={{ ...inputStyle, minHeight: '100px' }} />

          <select name="gender" value={formData.gender} onChange={handleChange} style={inputStyle}>
            <option value="">I am...</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="both">Other</option>
          </select>

          <select name="lookingFor" value={formData.lookingFor} onChange={handleChange} required style={{ ...inputStyle, marginBottom: '12px' }}>
            <option value="">Looking for...</option>
            <option value="male">Men</option>
            <option value="female">Women</option>
            <option value="both">Both</option>
          </select>

          <button type="submit" className="btn-primary" disabled={saving || uploading}>
            {saving ? 'Saving...' : uploading ? 'Uploading image...' : 'Continue to Swipe'}
          </button>
        </form>
      </div>
    </div>
  );
}
