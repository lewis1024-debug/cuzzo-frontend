import path from 'path';
import express from 'express';
import authMiddleware from '../middleware/auth.js'; // add .js
import upload from '../middleware/upload.js'; 
import User from '../models/User.js'; // add .js
import { DISCOVER_INTERESTS } from '../constants/discoverOptions.js';
import { flagBlockedContent } from '../services/contentSafety.js';

const router = express.Router();

router.get('/location', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+locationCoordinates').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    const { latitude, longitude } = user.locationCoordinates || {};
    res.json({
      enabled: Number.isFinite(latitude) && Number.isFinite(longitude)
    });
  } catch (error) {
    console.error('Failed to check distance-filter location:', error);
    res.status(500).json({ message: 'Could not check location settings' });
  }
});

router.patch('/location', authMiddleware, async (req, res) => {
  const { latitude, longitude, clear } = req.body || {};
  const hasValidCoordinates = Number.isFinite(latitude)
    && latitude >= -90
    && latitude <= 90
    && Number.isFinite(longitude)
    && longitude >= -180
    && longitude <= 180;
  if (clear !== true && (clear !== undefined || !hasValidCoordinates)) {
    return res.status(400).json({ message: 'Provide valid coordinates or clear the saved location' });
  }

  try {
    const update = clear
      ? { $unset: { locationCoordinates: 1 } }
      : {
        $set: {
          locationCoordinates: {
            latitude,
            longitude,
            updatedAt: new Date()
          }
        }
      };
    const user = await User.findByIdAndUpdate(req.user.id, update, { returnDocument: 'after' });
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ enabled: !clear });
  } catch (error) {
    console.error('Failed to update distance-filter location:', error);
    res.status(500).json({ message: 'Could not update location settings' });
  }
});

const CHAT_CHOICES = {
  chatWallpaper: ['Midnight', 'Ocean', 'Forest', 'Sunset', 'Lavender', 'Peach', 'Galaxy', 'Mono'],
  chatBubbleColor: ['Coral', 'Blue', 'Violet', 'Green', 'Pink', 'Gold'],
  chatFontSize: ['Small', 'Medium', 'Large']
};
const SETTINGS_FIELDS = `preferences ${Object.keys(CHAT_CHOICES).join(' ')}`;

// Schema defaults are left out, so a device keeps its own look until the user saves one.
const settingsResponse = (user) => ({
  ...(user.preferences?.toObject?.() ?? user.preferences),
  ...Object.fromEntries(Object.keys(CHAT_CHOICES)
    .filter((field) => user[field] && !user.$isDefault?.(field))
    .map((field) => [field, user[field]]))
});

router.get('/settings', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select(SETTINGS_FIELDS);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(settingsResponse(user));
  } catch (error) {
    console.error('Failed to load account settings:', error);
    res.status(500).json({ message: 'Could not load account settings' });
  }
});

router.patch('/settings', authMiddleware, async (req, res) => {
  try {
    const { whoCanMessage, showOnlineStatus, readReceipts, messageNotifications, matchNotifications, emailNotifications, sound } = req.body || {};
    if (whoCanMessage !== undefined && !['matches', 'nobody'].includes(whoCanMessage)) {
      return res.status(400).json({ message: 'Choose a valid messaging preference' });
    }

    const booleanPreferences = {
      showOnlineStatus,
      readReceipts,
      messageNotifications,
      matchNotifications,
      emailNotifications,
      sound
    };
    if (Object.values(booleanPreferences).some((value) => value !== undefined && typeof value !== 'boolean')) {
      return res.status(400).json({ message: 'Settings must use true or false values' });
    }

    const chatSettings = Object.fromEntries(Object.keys(CHAT_CHOICES)
      .filter((field) => req.body?.[field] !== undefined)
      .map((field) => [field, req.body[field]]));
    if (Object.entries(chatSettings).some(([field, value]) => !CHAT_CHOICES[field].includes(value))) {
      return res.status(400).json({ message: 'Choose a valid chat style' });
    }

    const updates = {
      ...chatSettings,
      ...(whoCanMessage !== undefined ? { 'preferences.whoCanMessage': whoCanMessage } : {}),
      ...Object.fromEntries(
        Object.entries(booleanPreferences)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => [`preferences.${key}`, value])
      )
    };
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Choose at least one setting to update' });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    ).select(SETTINGS_FIELDS);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(settingsResponse(user));
  } catch (error) {
    console.error('Failed to save account settings:', error);
    res.status(500).json({ message: 'Could not save account settings' });
  }
});

// 1. GET current user data for profile page
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// 2. UPDATE profile details
router.put('/update', authMiddleware, async (req, res) => {
  try {
    const {
      name, bio, phone, email, country, state, location, aboutMe, lookingFor, gender,
      profilePic, photos, interests, age, height, relationshipStatus, job, education,
      religion, languages, smoking, drinking, seekingIntent, promptAnswers, profilePrivacy,
      preferences
    } = req.body;

    if (
      interests !== undefined &&
      (!Array.isArray(interests) || interests.some((interest) => !DISCOVER_INTERESTS.includes(interest)))
    ) {
      return res.status(400).json({ message: 'Choose valid interests' });
    }
    if (age !== undefined && (!Number.isInteger(age) || age < 18 || age > 60)) {
      return res.status(400).json({ message: 'Age must be between 18 and 60' });
    }
    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 80)) {
      return res.status(400).json({ message: 'Name must be between 1 and 80 characters' });
    }
    if (bio !== undefined && (typeof bio !== 'string' || bio.length > 500)) {
      return res.status(400).json({ message: 'Bio must be 500 characters or fewer' });
    }
    if (location !== undefined && (typeof location !== 'string' || location.length > 100)) {
      return res.status(400).json({ message: 'City must be 100 characters or fewer' });
    }
    if (country !== undefined && (typeof country !== 'string' || country.length > 80)) {
      return res.status(400).json({ message: 'Choose a valid country' });
    }
    if (photos !== undefined && (!Array.isArray(photos) || photos.some((photo) => typeof photo !== 'string'))) {
      return res.status(400).json({ message: 'Photos must be a list of image URLs' });
    }
    if (languages !== undefined && (!Array.isArray(languages) || languages.length > 20 || languages.some((language) => typeof language !== 'string' || language.length > 50))) {
      return res.status(400).json({ message: 'Choose up to 20 valid languages' });
    }
    if (promptAnswers !== undefined && (
      !Array.isArray(promptAnswers) ||
      promptAnswers.length > 3 ||
      promptAnswers.some((item) => !item || typeof item.prompt !== 'string' || typeof item.answer !== 'string' || item.prompt.length > 120 || item.answer.length > 300)
    )) {
      return res.status(400).json({ message: 'Add up to three valid prompt answers' });
    }
    if (profilePrivacy !== undefined) {
      const validVisibility = ['everyone', 'verified'];
      const validBooleans = ['showInSwipe', 'showAge', 'showDistance', 'showCity', 'incognito'];
      if (
        !profilePrivacy ||
        typeof profilePrivacy !== 'object' ||
        Array.isArray(profilePrivacy) ||
        (profilePrivacy.whoCanSeeMe !== undefined && !validVisibility.includes(profilePrivacy.whoCanSeeMe)) ||
        validBooleans.some((key) => profilePrivacy[key] !== undefined && typeof profilePrivacy[key] !== 'boolean')
      ) {
        return res.status(400).json({ message: 'Choose valid profile privacy settings' });
      }
    }
    if (preferences?.showOnlineStatus !== undefined && typeof preferences.showOnlineStatus !== 'boolean') {
      return res.status(400).json({ message: 'Online status must use a true or false value' });
    }

    const validSelects = {
      smoking: ['', 'Prefer not to say', 'Never', 'Socially', 'Often'],
      drinking: ['', 'Prefer not to say', 'Never', 'Socially', 'Often'],
      seekingIntent: ['', 'Friendship', 'Dating', 'Serious', 'Just vibing']
    };
    for (const [field, values] of Object.entries(validSelects)) {
      if (req.body[field] !== undefined && !values.includes(req.body[field])) {
        return res.status(400).json({ message: `Choose a valid ${field} option` });
      }
    }

    if (email) {
      const existingUser = await User.findOne({ email });
      if (existingUser && existingUser._id.toString() !== req.user.id) {
        return res.status(400).json({ message: 'Email already in use' });
      }
    }

    const currentUser = await User.findById(req.user.id).select('profilePic photos phone bio');
    if (!currentUser) return res.status(404).json({ message: 'User not found' });
    if (phone !== undefined && (typeof phone !== 'string' || phone !== (currentUser.phone || ''))) {
      return res.status(403).json({ message: 'Verify your phone number before updating it.' });
    }
    const nextProfilePic = profilePic !== undefined ? profilePic : currentUser.profilePic;
    const nextPhotos = photos !== undefined ? photos : (Array.isArray(currentUser.photos) ? currentUser.photos : []);
    if ((nextProfilePic ? 1 : 0) + nextPhotos.length > 6) {
      return res.status(400).json({ message: 'You can have up to 6 profile photos' });
    }

    const updatePayload = {
      ...(name !== undefined ? { name } : {}),
      ...(bio !== undefined ? { bio } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(country !== undefined ? { country } : {}),
      ...(location !== undefined ? { location } : {}),
      ...(state !== undefined ? { state } : {}),
      ...(aboutMe !== undefined ? { aboutMe } : {}),
      ...(lookingFor !== undefined ? { lookingFor } : {}),
      ...(gender !== undefined ? { gender } : {}),
      ...(age !== undefined ? { age } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(relationshipStatus !== undefined ? { relationshipStatus } : {}),
      ...(job !== undefined ? { job } : {}),
      ...(education !== undefined ? { education } : {}),
      ...(religion !== undefined ? { religion } : {}),
      ...(languages !== undefined ? { languages } : {}),
      ...(smoking !== undefined ? { smoking } : {}),
      ...(drinking !== undefined ? { drinking } : {}),
      ...(seekingIntent !== undefined ? { seekingIntent } : {}),
      ...(promptAnswers !== undefined ? { promptAnswers } : {}),
      ...(profilePrivacy !== undefined ? { profilePrivacy } : {}),
      ...(preferences?.showOnlineStatus !== undefined ? { 'preferences.showOnlineStatus': preferences.showOnlineStatus } : {}),
      ...(profilePic !== undefined ? { profilePic } : {}),
      ...(photos !== undefined ? { photos } : {}),
      ...(interests !== undefined ? { interests } : {})
    };

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      updatePayload,
      { returnDocument: 'after', runValidators: true }
    ).select('-password');

    if (!updatedUser) return res.status(404).json({ message: 'User not found' });
    if (bio !== undefined && bio !== currentUser.bio) {
      try { await flagBlockedContent(req.user.id, bio, 'bio'); }
      catch (error) { console.error('Could not flag profile content:', error); }
    }
    res.json(updatedUser);
  } catch (err) {
    console.error('Failed to update profile:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/photo', authMiddleware, upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose a photo to upload' });

    const buildUrl = (file) => {
      if (file.path && /^https?:\/\//i.test(file.path)) return file.path;
      if (file.secure_url) return file.secure_url;
      if (file.url) return file.url;
      const filename = file.filename || (file.path ? path.basename(file.path) : '');
      if (!filename) return '';
      const publicBase = process.env.PUBLIC_API_URL?.replace(/\/$/, '');
      return publicBase
        ? `${publicBase}/uploads/${encodeURIComponent(filename)}`
        : `${req.protocol}://${req.get('host')}/uploads/${encodeURIComponent(filename)}`;
    };

    const photoUrl = buildUrl(req.file);
    if (!photoUrl) return res.status(500).json({ message: 'Could not create a URL for this photo' });

    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    const placeholderPhoto = user.profilePic?.includes('via.placeholder.com');
    const gallery = [...(placeholderPhoto ? [] : [user.profilePic]), ...user.photos].filter(Boolean);
    if (gallery.length >= 6) return res.status(400).json({ message: 'You can have up to 6 profile photos' });

    const nextGallery = [...new Set([...gallery, photoUrl])];
    user.profilePic = nextGallery[0];
    user.photos = nextGallery.slice(1);
    await user.save();
    res.json(user);
  } catch (error) {
    console.error('Failed to add profile photo:', error);
    res.status(500).json({ message: 'Could not add this profile photo' });
  }
});

// 3. UPLOAD profile pics
router.post('/upload', authMiddleware, upload.fields([
  { name: 'profilePic', maxCount: 1 },
  { name: 'photos', maxCount: 3 }
]), async (req, res) => {
  try {
    const profilePicFiles = req.files?.profilePic || [];
    const photoFiles = req.files?.photos || [];
    const uploadedFiles = [...profilePicFiles, ...photoFiles];

    if (uploadedFiles.length === 0) return res.status(400).json({ message: 'No files uploaded' });
    if (uploadedFiles.length > 3) {
      return res.status(400).json({ message: 'You can upload up to 3 photos' });
    }

    const buildUrl = (file) => {
      if (file.path && /^https?:\/\//i.test(file.path)) return file.path;
      if (file.secure_url) return file.secure_url;
      if (file.url) return file.url;
      if (file.filename) {
        const publicBase = process.env.PUBLIC_API_URL?.replace(/\/$/, '');
        if (publicBase) return `${publicBase}/uploads/${encodeURIComponent(file.filename)}`;
        return `${req.protocol}://${req.get('host')}/uploads/${encodeURIComponent(file.filename)}`;
      }
      if (file.path) {
        const fileName = path.basename(file.path);
        const publicBase = process.env.PUBLIC_API_URL?.replace(/\/$/, '');
        if (publicBase) return `${publicBase}/uploads/${encodeURIComponent(fileName)}`;
        return `${req.protocol}://${req.get('host')}/uploads/${encodeURIComponent(fileName)}`;
      }
      return '';
    };

    const primaryProfilePic = profilePicFiles[0] ? buildUrl(profilePicFiles[0]) : '';
    const galleryPhotos = photoFiles.map(buildUrl).filter(Boolean);

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        ...(primaryProfilePic ? { profilePic: primaryProfilePic } : {}),
        ...(galleryPhotos.length ? { photos: galleryPhotos } : {})
      },
      { returnDocument: 'after' }
    ).select('-password');

    if (!updatedUser) return res.status(404).json({ message: 'User not found' });

    res.json({
      ...updatedUser.toObject(),
      profilePic: updatedUser.profilePic || primaryProfilePic,
      photos: updatedUser.photos || galleryPhotos
    });
  } catch (err) {
    console.error('UPLOAD ERROR:', err);
    res.status(500).json({ message: err.message });
  }
});

export default router;