import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { apiOrigin as API_URL } from '../apiConfig';
import { ArrowRight, Eye, Heart, ImagePlus, Moon, Sparkles, Sun, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './CompleteProfile.css';
import InterestPicker from '../components/InterestPicker';
import { countryOptions, getStateOptions, updateLocationFields } from '../utils/locationData';
import { loadAppSettings, saveAppSettings } from '../utils/appSettings';
import ImageCropper from '../components/ImageCropper';
import PhoneVerification from '../components/PhoneVerification';
import { useAuth } from '../context/AuthContext';
import FunLoading from '../components/FunLoading';
import { funCopy } from '../utils/funMessages';

const emptyForm = {
  name: '',
  bio: '',
  country: '',
  state: '',
  location: '',
  aboutMe: '',
  lookingFor: '',
  gender: '',
  interests: []
};

export default function CompleteProfile() {
  const [formData, setFormData] = useState(emptyForm);
  const [phone, setPhone] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [theme, setTheme] = useState(() => loadAppSettings().theme);
  const [photoItems, setPhotoItems] = useState([]);
  const [cropImageSrc, setCropImageSrc] = useState(null);
  const [cropTargetIndex, setCropTargetIndex] = useState(null);
  const [profilePhotoIndex, setProfilePhotoIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [error, setError] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const replacePhotoInputRef = useRef(null);
  const formRef = useRef(null);
  const replacePhotoIndexRef = useRef(null);
  const photoObjectUrls = useRef(new Set());
  const navigate = useNavigate();
  const { updateUser } = useAuth();

  useEffect(() => {
    saveAppSettings({ ...loadAppSettings(), theme });
  }, [theme]);

  useEffect(() => {
    if (!previewPhoto) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setPreviewPhoto(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [previewPhoto]);

  useEffect(() => {
    const objectUrls = photoObjectUrls.current;
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    if (!cropImageSrc) return undefined;
    return () => URL.revokeObjectURL(cropImageSrc);
  }, [cropImageSrc]);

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
          country: user.country || '',
          state: user.state || '',
          location: user.location && user.location !== user.country ? user.location : '',
          aboutMe: user.aboutMe || '',
          lookingFor: user.lookingFor || '',
          gender: user.gender || '',
          interests: Array.isArray(user.interests) ? user.interests : []
        });
        setPhone(user.phone || '');
        setPhoneVerified(user.phoneVerified === true);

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
    const { name, value } = e.target;
    setFormData((current) => updateLocationFields(current, name, value));
  };

  const handleReplacePhoto = (e) => {
    const file = e.target.files[0];
    const index = replacePhotoIndexRef.current;
    e.target.value = '';
    replacePhotoIndexRef.current = null;
    if (!file || index == null) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setError('Choose an image no larger than 5 MB.');
      return;
    }
    setError('');
    setCropTargetIndex(index);
    setCropImageSrc(URL.createObjectURL(file));
  };

  const revokePhotoPreview = (preview) => {
    if (photoObjectUrls.current.delete(preview)) URL.revokeObjectURL(preview);
  };

  const handleCropComplete = (croppedBlob) => {
    const index = cropTargetIndex;
    if (index == null) return;
    if (!croppedBlob) {
      setError('Could not crop this photo. Please try again.');
      setCropImageSrc(null);
      setCropTargetIndex(null);
      return;
    }
    const croppedFile = new File([croppedBlob], 'photo.jpg', { type: 'image/jpeg' });
    const preview = URL.createObjectURL(croppedFile);
    photoObjectUrls.current.add(preview);
    revokePhotoPreview(photoItems[index]?.preview);
    setPhotoItems((current) => {
      const next = [...current];
      next[index] = { preview, file: croppedFile };
      return next;
    });
    if (!photoItems.some(Boolean)) setProfilePhotoIndex(index);
    setCropImageSrc(null);
    setCropTargetIndex(null);
  };

  const handleCropCancel = () => {
    setCropImageSrc(null);
    setCropTargetIndex(null);
  };

  const handleDeletePhoto = (index) => {
    const nextPrimaryIndex = photoItems.findIndex((photo, itemIndex) => itemIndex !== index && photo);
    revokePhotoPreview(photoItems[index]?.preview);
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
    setUploadProgress(null);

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
        onUploadProgress: (event) => {
          if (event.total) setUploadProgress(Math.round(event.loaded * 100 / event.total));
        },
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
      });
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
    setSaveFailed(false);
    setUploadFailed(false);

    if (!photoItems.some(Boolean)) {
      setError('Please upload at least one profile picture before continuing.');
      return;
    }

    const requiredFields = ['bio', 'country', 'state', 'aboutMe', 'lookingFor'];
    const missing = requiredFields.find((field) => !String(formData[field]).trim());

    if (missing) {
      setError('Please complete your bio, country, state or region, about me, and looking for.');
      return;
    }

    const token = localStorage.getItem('token');
    setSaving(true);

    let uploadingPhotos = true;
    try {
      const uploadedPhotos = await uploadPhotos();
      uploadingPhotos = false;
      const payload = {
        ...formData,
        name: formData.name.trim(),
        bio: formData.bio.trim(),
        country: formData.country.trim(),
        state: formData.state.trim(),
        location: formData.location.trim(),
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
      updateUser(res.data);
      navigate('/swipe');
    } catch (err) {
      setError(err.message || 'We could not save your profile. Please try again.');
      setSaveFailed(true);
      setUploadFailed(uploadingPhotos);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="profile-setup-page" data-theme={theme}>
        <div className="profile-setup-loading">
          <span className="profile-setup-loading-icon"><Heart size={22} fill="currentColor" /></span>
          <h1>Getting things ready</h1>
          <p>Loading your profile details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-setup-page" data-theme={theme}>
      <main className="profile-setup-shell">
        <header className="profile-setup-topbar">
          <a className="profile-setup-brand" href="/" aria-label="Cuzzo home">cuzzo<span>♥</span></a>
          <button
            type="button"
            className="profile-theme-toggle"
            onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            aria-pressed={theme === 'dark'}
          >
            {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
          </button>
        </header>

        <section className="profile-setup-card" aria-labelledby="profile-setup-title">
          <div className="profile-setup-heading">
            <span className="profile-setup-eyebrow"><Sparkles size={14} /> YOUR STORY STARTS HERE</span>
            <h1 id="profile-setup-title">Let’s make your profile <span>feel like you.</span></h1>
            <p>Add a few details to help people get to know you. You can update your profile anytime.</p>
          </div>

          {error && <p className={`profile-setup-error ${saveFailed ? 'fun-error' : ''}`} role="alert">{uploadFailed && <>{funCopy.uploadError} </>}{error} {saveFailed && <button type="button" onClick={() => formRef.current?.requestSubmit()}>{funCopy.retry}</button>}</p>}

          <form ref={formRef} className="profile-setup-form" onSubmit={handleSubmit}>
            <section className="profile-photo-section" aria-labelledby="profile-photo-heading">
              <div className="profile-section-heading">
                <div>
                  <h2 id="profile-photo-heading">Your photos</h2>
                  <p>Choose up to 3 photos. Pick the one you want people to see first.</p>
                </div>
                <span className="profile-photo-count-badge">{photoItems.filter(Boolean).length}/3</span>
              </div>
              <div className="profile-photo-slots">
                {Array.from({ length: 3 }, (_, index) => {
                  const photo = photoItems[index] || null;
                  const preview = photo?.preview;
                  return (
                    <div className={`profile-photo-slot ${preview ? 'has-photo' : ''}`} key={index}>
                      <div className="profile-photo-image">
                        {preview ? (
                          <img className={uploading || saving ? 'fun-busy-image' : undefined} src={preview} alt={`Profile photo ${index + 1} preview`} />
                        ) : (
                          <span><ImagePlus size={21} /> Photo {index + 1}</span>
                        )}
                        {preview && (
                          <>
                            <button
                              type="button"
                              className="profile-photo-action delete"
                              onClick={() => handleDeletePhoto(index)}
                              disabled={uploading || saving}
                              aria-label={`Delete photo ${index + 1}`}
                              title="Delete photo"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="profile-photo-action preview"
                              onClick={() => setPreviewPhoto(preview)}
                              aria-label={`Preview photo ${index + 1}`}
                              title="Preview photo"
                            >
                              <Eye size={15} aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                      {preview && (
                        <button
                          type="button"
                          className={`profile-select-photo ${profilePhotoIndex === index ? 'selected' : ''}`}
                          onClick={() => setProfilePhotoIndex(index)}
                          disabled={uploading || saving}
                          aria-pressed={profilePhotoIndex === index}
                        >
                          {profilePhotoIndex === index ? 'Main photo' : 'Set as main'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="profile-replace-photo"
                        onClick={() => {
                          replacePhotoIndexRef.current = index;
                          replacePhotoInputRef.current?.click();
                        }}
                        disabled={uploading || saving}
                      >
                        <ImagePlus size={14} aria-hidden="true" />
                        {preview ? 'Replace photo' : 'Add a photo'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <FunLoading active={uploading || saving} kind="upload" progress={uploading ? uploadProgress : null} />
              <input
                ref={replacePhotoInputRef}
                type="file"
                accept="image/*"
                onChange={handleReplacePhoto}
                className="profile-photo-file-input"
                tabIndex={-1}
                aria-hidden="true"
              />
              <p className="profile-photo-hint">Use a clear photo of yourself. Images must be 5 MB or smaller.</p>
            </section>

            <div className="profile-fields-heading">
              <h2>Your details</h2>
              <p>A little context makes it easier to find your kind of connection.</p>
            </div>

            <label className="profile-field">
              <span>Name</span>
              <input name="name" value={formData.name} onChange={handleChange} placeholder="What should people call you?" />
            </label>

            <PhoneVerification
              phone={phone}
              phoneVerified={phoneVerified}
              disabled={uploading || saving}
              onVerified={(result) => {
                setPhone(result.phone);
                setPhoneVerified(result.phoneVerified);
              }}
            />

            <label className="profile-field">
              <span>Country</span>
              <select name="country" value={formData.country} onChange={handleChange} required>
                <option value="">Select country</option>
                {countryOptions.map((country) => <option key={country} value={country}>{country}</option>)}
                {!countryOptions.includes(formData.country) && formData.country && <option value={formData.country}>{formData.country}</option>}
              </select>
            </label>

            <label className="profile-field">
              <span>State or region</span>
              <select name="state" value={formData.state} onChange={handleChange} required disabled={!formData.country}>
                <option value="">Select state or region</option>
                {getStateOptions(formData.country).map((state) => <option key={state} value={state}>{state}</option>)}
                {formData.state && !getStateOptions(formData.country).includes(formData.state) && <option value={formData.state}>{formData.state}</option>}
              </select>
            </label>

            <label className="profile-field">
              <span>City (optional)</span>
              <input name="location" value={formData.location} onChange={handleChange} maxLength={100} placeholder="Your city" />
            </label>

            <label className="profile-field">
              <span>I am</span>
              <select name="gender" value={formData.gender} onChange={handleChange}>
                <option value="">Choose an option</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="both">Other</option>
              </select>
            </label>

            <label className="profile-field profile-field-full">
              <span>Short bio</span>
              <small>A quick introduction people will see on your profile. Keep it light and in your own words.</small>
              <textarea name="bio" value={formData.bio} onChange={handleChange} placeholder="A few words that capture your vibe..." maxLength="140" required />
              <em>{formData.bio.length}/140</em>
            </label>

            <label className="profile-field profile-field-full">
              <span>About me</span>
              <small>Share your interests, what you enjoy doing, or something you’d love a new match to know.</small>
              <textarea name="aboutMe" value={formData.aboutMe} onChange={handleChange} placeholder="I’m happiest when..., I’m really into..." maxLength="260" required />
              <em>{formData.aboutMe.length}/260</em>
            </label>

            <div className="profile-field profile-field-full">
              <span>Interests</span>
              <small>Select a few interests to help people find common ground with you.</small>
              <InterestPicker
                value={formData.interests}
                onChange={(interests) => setFormData((current) => ({ ...current, interests }))}
              />
            </div>

            <label className="profile-field profile-field-full">
              <span>Who are you looking for?</span>
              <small>Choose who you’d like to meet. This helps us show you more relevant profiles.</small>
              <select name="lookingFor" value={formData.lookingFor} onChange={handleChange} required>
                <option value="">Choose who you’d like to meet</option>
                <option value="male">Men</option>
                <option value="female">Women</option>
                <option value="both">Everyone</option>
              </select>
            </label>

            <button type="submit" className="profile-continue-button" disabled={saving || uploading}>
              {saving ? 'Saving your profile...' : uploading ? 'Uploading photos...' : 'Continue to discover'}
              {!saving && !uploading && <ArrowRight size={17} />}
            </button>
          </form>
          <p className="profile-setup-footnote"><Heart size={13} fill="currentColor" /> Your profile helps make meaningful connections.</p>
        </section>
      </main>

      {previewPhoto && (
        <div className="profile-preview-backdrop" onClick={() => setPreviewPhoto(null)}>
          <div
            className="profile-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Profile photo preview"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="profile-preview-close"
              onClick={() => setPreviewPhoto(null)}
              aria-label="Close photo preview"
            >
              <X size={20} aria-hidden="true" />
            </button>
            <img src={previewPhoto} alt="Full-size profile photo preview" />
          </div>
        </div>
      )}
      {cropImageSrc && (
        <ImageCropper
          imageSrc={cropImageSrc}
          onCancel={handleCropCancel}
          onCropDone={handleCropComplete}
        />
      )}
    </div>
  );
}
