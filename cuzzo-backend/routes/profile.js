import path from 'path';
import express from 'express';
import authMiddleware from '../middleware/auth.js'; // add .js
import upload from '../middleware/upload.js'; 
import User from '../models/User.js'; // add .js
import { DISCOVER_INTERESTS, DISCOVER_LOCATIONS } from '../constants/discoverOptions.js';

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

router.get('/settings', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('preferences');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user.preferences);
  } catch (error) {
    console.error('Failed to load account settings:', error);
    res.status(500).json({ message: 'Could not load account settings' });
  }
});

router.patch('/settings', authMiddleware, async (req, res) => {
  try {
    const { whoCanMessage, showOnlineStatus, readReceipts, messageNotifications, matchNotifications, sound } = req.body || {};
    if (whoCanMessage !== undefined && !['matches', 'nobody'].includes(whoCanMessage)) {
      return res.status(400).json({ message: 'Choose a valid messaging preference' });
    }

    const booleanPreferences = {
      showOnlineStatus,
      readReceipts,
      messageNotifications,
      matchNotifications,
      sound
    };
    if (Object.values(booleanPreferences).some((value) => value !== undefined && typeof value !== 'boolean')) {
      return res.status(400).json({ message: 'Settings must use true or false values' });
    }

    const updates = {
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
    ).select('preferences');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user.preferences);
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
    const { name, bio, phone, email, country, state, location, aboutMe, lookingFor, gender, profilePic, photos, interests } = req.body;

    if (
      interests !== undefined &&
      (!Array.isArray(interests) || interests.some((interest) => !DISCOVER_INTERESTS.includes(interest)))
    ) {
      return res.status(400).json({ message: 'Choose valid interests' });
    }
    if (location !== undefined && (!DISCOVER_LOCATIONS.includes(location) || location === 'All')) {
      return res.status(400).json({ message: 'Choose a valid location' });
    }

    if (email) {
      const existingUser = await User.findOne({ email });
      if (existingUser && existingUser._id.toString() !== req.user.id) {
        return res.status(400).json({ message: 'Email already in use' });
      }
    }

    const updatePayload = {
      ...(name !== undefined ? { name } : {}),
      ...(bio !== undefined ? { bio } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(country !== undefined ? { country } : {}),
      ...(location !== undefined ? { location } : country !== undefined ? { location: country } : {}),
      ...(state !== undefined ? { state } : {}),
      ...(aboutMe !== undefined ? { aboutMe } : {}),
      ...(lookingFor !== undefined ? { lookingFor } : {}),
      ...(gender !== undefined ? { gender } : {}),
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
    res.json(updatedUser);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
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