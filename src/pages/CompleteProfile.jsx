import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Eye, ImagePlus, Trash2, X } from 'lucide-react';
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

const photoUploadSection = {
  marginBottom: '18px',
  padding: '16px',
  border: '2px dashed #cbd5e1',
  borderRadius: '16px',
  background: '#f8fafc',
  textAlign: 'left'
};

const photoUploadTitle = {
  display: 'block',
  marginBottom: '4px',
  color: '#334155',
  fontWeight: 700
};

const photoUploadHint = {
  color: '#64748b',
  margin: '0 0 12px',
  fontSize: '13px'
};

const photoSlots = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: '8px',
  marginBottom: '12px'
};

const photoSlot = {
  minWidth: 0,
};

const photoSlotImage = {
  position: 'relative',
  height: '90px',
  overflow: 'hidden',
  border: '1px solid #cbd5e1',
  borderRadius: '12px',
  background: '#e2e8f0'
};

const photoActionButton = {
  position: 'absolute',
  top: '5px',
  right: '5px',
  width: '30px',
  height: '30px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 'none',
  borderRadius: '50%',
  background: 'rgba(255, 255, 255, 0.94)',
  color: '#b91c1c',
  cursor: 'pointer',
  boxShadow: '0 1px 5px rgba(15, 23, 42, 0.25)'
};

const photoPreviewActionButton = {
  ...photoActionButton,
  right: '5px',
  color: '#1d4ed8'
};

const photoDeleteActionButton = {
  ...photoActionButton,
  right: '41px'
};

const previewBackdrop = {
  position: 'fixed',
  inset: 0,
  zIndex: 200,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '20px',
  background: 'rgba(15, 23, 42, 0.82)'
};

const previewDialog = {
  position: 'relative',
  maxWidth: 'min(90vw, 760px)',
  maxHeight: '90vh'
};

const expandedPhoto = {
  display: 'block',
  maxWidth: '90vw',
  maxHeight: '85vh',
  objectFit: 'contain',
  borderRadius: '12px'
};

const closePreviewButton = {
  position: 'absolute',
  top: '-14px',
  right: '-14px',
  width: '36px',
  height: '36px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 'none',
  borderRadius: '50%',
  background: 'white',
  color: '#0f172a',
  cursor: 'pointer'
};

const profilePhotoButton = {
  width: '100%',
  marginTop: '6px',
  padding: '7px 4px',
  border: '1px solid #2563eb',
  borderRadius: '8px',
  background: 'white',
  color: '#2563eb',
  fontSize: '11px',
  fontWeight: 700,
  cursor: 'pointer'
};

const replacePhotoButton = {
  ...profilePhotoButton,
  marginTop: '6px',
  padding: '7px 4px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '4px',
  fontSize: '11px'
};

const selectedProfilePhotoButton = {
  ...profilePhotoButton,
  background: '#2563eb',
  color: 'white'
};

const photoPreview = {
  width: '100%',
  height: '100%',
  objectFit: 'cover'
};

const photoPlaceholder = {
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#64748b',
  fontSize: '12px',
  fontWeight: 600
};

const photoCount = {
  color: '#64748b',
  margin: 0,
  textAlign: 'center',
  fontSize: '12px'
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
  const [photoItems, setPhotoItems] = useState([]);
  const [profilePhotoIndex, setProfilePhotoIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const replacePhotoInputRef = useRef(null);
  const replacePhotoIndexRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!previewPhoto) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setPreviewPhoto(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [previewPhoto]);

  useEffect(() => {
    const objectUrls = photoItems
      .map((photo) => photo?.preview)
      .filter((preview) => preview?.startsWith('blob:'));
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }, [photoItems]);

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

        const existingPhotos = [user.profilePic, ...(user.photos || [])].filter(Boolean);
        const savedPhotos = existingPhotos.slice(0, 3).map((preview) => ({ preview, file: null }));
        setPhotoItems([...savedPhotos, ...Array(3 - savedPhotos.length).fill(null)]);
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

  const handleReplacePhoto = (e) => {
    const file = e.target.files?.[0];
    const index = replacePhotoIndexRef.current;
    e.target.value = '';
    replacePhotoIndexRef.current = null;
    if (!file || index === null) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setError('Choose an image no larger than 5 MB.');
      return;
    }

    setError('');
    if (!photoItems.some(Boolean)) setProfilePhotoIndex(index);
    setPhotoItems((current) => {
      const next = [...current];
      next[index] = { preview: URL.createObjectURL(file), file };
      return next;
    });
  };

  const handleDeletePhoto = (index) => {
    const nextPrimaryIndex = photoItems.findIndex((photo, itemIndex) => itemIndex !== index && photo);
    setPhotoItems((current) => current.map((photo, itemIndex) => itemIndex === index ? null : photo));
    setProfilePhotoIndex((current) => {
      if (current === index) return nextPrimaryIndex === -1 ? 0 : nextPrimaryIndex;
      return current;
    });
  };

  const uploadPhotos = async () => {
    const filesToUpload = photoItems
      .map((photo, index) => photo ? { ...photo, index } : null)
      .filter(Boolean)
      .filter((photo) => photo.file);
    if (filesToUpload.length === 0) return photoItems.map((photo) => photo?.preview || null);

    const token = localStorage.getItem('token');
    setUploading(true);

    try {
      const formDataUpload = new FormData();
      const primaryPhoto = photoItems[profilePhotoIndex];
      if (primaryPhoto?.file) {
        formDataUpload.append('profilePic', primaryPhoto.file);
      }
      const galleryIndexes = [];
      filesToUpload.forEach(({ file, index }) => {
        if (index !== profilePhotoIndex) {
          formDataUpload.append('photos', file);
          galleryIndexes.push(index);
        }
      });

      const res = await axios.post(`${API_URL}/api/profile/upload`, formDataUpload, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const uploaded = res.data || {};
      const uploadedGallery = uploaded.photos || [];
      return photoItems.map((photo, index) => {
        if (!photo) return null;
        if (index === profilePhotoIndex && photo.file) return uploaded.profilePic;
        if (!photo.file) return photo.preview;
        return uploadedGallery[galleryIndexes.indexOf(index)];
      }).filter(Boolean);
    } catch (err) {
      const message = err.response?.data?.message
        || (err.response
          ? `Photo upload failed (${err.response.status}).`
          : 'Could not reach the upload server. Check your connection and try again.');
      throw new Error(message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!photoItems.some(Boolean)) {
      setError('Please upload at least one profile picture before continuing.');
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
      const uploadedPhotos = await uploadPhotos();
      const payload = {
        ...formData,
        name: formData.name.trim(),
        bio: formData.bio.trim(),
        phone: formData.phone.trim(),
        country: formData.country.trim(),
        aboutMe: formData.aboutMe.trim(),
        lookingFor: formData.lookingFor.trim().toLowerCase(),
        gender: formData.gender ? formData.gender.trim().toLowerCase() : ''
      };
      payload.profilePic = uploadedPhotos[profilePhotoIndex] || '';
      payload.photos = uploadedPhotos.filter((_, index) => index !== profilePhotoIndex && uploadedPhotos[index]);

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
          <div style={photoUploadSection}>
            <label style={photoUploadTitle}>Profile pictures</label>
            <p style={photoUploadHint}>Add or replace each photo separately. Images must be 5 MB or smaller.</p>
            <div style={photoSlots}>
              {Array.from({ length: 3 }, (_, index) => {
                const photo = photoItems[index] || null;
                const preview = photo?.preview;
                return (
                  <div key={index} style={photoSlot}>
                    <div style={photoSlotImage}>
                      {preview ? (
                        <img src={preview} alt={`Profile photo ${index + 1} preview`} style={photoPreview} />
                      ) : (
                        <span style={photoPlaceholder}>+ Photo {index + 1}</span>
                      )}
                      {preview && (
                        <>
                          <button
                            type="button"
                            style={photoDeleteActionButton}
                            onClick={() => handleDeletePhoto(index)}
                            disabled={uploading || saving}
                            aria-label={`Delete photo ${index + 1}`}
                            title="Delete photo"
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            style={photoPreviewActionButton}
                            onClick={() => setPreviewPhoto(preview)}
                            aria-label={`Preview photo ${index + 1}`}
                            title="Preview photo"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                    {preview && (
                      <button
                        type="button"
                        style={profilePhotoIndex === index ? selectedProfilePhotoButton : profilePhotoButton}
                        onClick={() => setProfilePhotoIndex(index)}
                        disabled={uploading || saving}
                        aria-pressed={profilePhotoIndex === index}
                      >
                        {profilePhotoIndex === index ? 'Profile picture' : 'Set as profile'}
                      </button>
                    )}
                    <button
                      type="button"
                      style={replacePhotoButton}
                      onClick={() => {
                        replacePhotoIndexRef.current = index;
                        replacePhotoInputRef.current?.click();
                      }}
                      disabled={uploading || saving}
                    >
                      <ImagePlus size={14} aria-hidden="true" />
                      {preview ? 'Replace' : 'Add photo'}
                    </button>
                  </div>
                );
              })}
            </div>
            <input
              ref={replacePhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleReplacePhoto}
              style={{ display: 'none' }}
            />
            <p style={photoCount}>
              {photoItems.filter(Boolean).length
                ? `${photoItems.filter(Boolean).length} of 3 photos. Changes save when you continue.`
                : 'No photos selected yet.'}
            </p>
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
      {previewPhoto && (
        <div style={previewBackdrop} onClick={() => setPreviewPhoto(null)}>
          <div
            style={previewDialog}
            role="dialog"
            aria-modal="true"
            aria-label="Profile photo preview"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              style={closePreviewButton}
              onClick={() => setPreviewPhoto(null)}
              aria-label="Close photo preview"
            >
              <X size={20} aria-hidden="true" />
            </button>
            <img src={previewPhoto} alt="Full-size profile photo preview" style={expandedPhoto} />
          </div>
        </div>
      )}
    </div>
  );
}
