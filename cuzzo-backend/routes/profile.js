import path from 'path';
import express from 'express';
import authMiddleware from '../middleware/auth.js'; // add .js
import upload from '../middleware/upload.js'; 
import User from '../models/User.js'; // add .js

const router = express.Router();

// 1. GET current user data for profile page
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// 2. UPDATE profile details
router.put('/update', authMiddleware, async (req, res) => {
  try {
    const { name, bio, phone, email, country, state, aboutMe, lookingFor, gender, profilePic } = req.body;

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
      ...(country !== undefined ? { country, location: country } : {}),
      ...(state !== undefined ? { state } : {}),
      ...(aboutMe !== undefined ? { aboutMe } : {}),
      ...(lookingFor !== undefined ? { lookingFor } : {}),
      ...(gender !== undefined ? { gender } : {}),
      ...(profilePic !== undefined ? { profilePic } : {})
    };

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      updatePayload,
      { new: true, runValidators: true }
    ).select('-password');

    res.json(updatedUser);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// 3. UPLOAD profile pic
router.post('/upload', authMiddleware, upload.single('profilePic'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

    let profilePicUrl = '';

    if (req.file.path && req.file.path.startsWith('http')) {
      profilePicUrl = req.file.path;
    } else if (req.file.path) {
      const fileName = path.basename(req.file.path);
      const port = process.env.PORT || 5000;
      profilePicUrl = `http://localhost:${port}/uploads/${fileName}`;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      { profilePic: profilePicUrl || req.file.path },
      { new: true }
    ).select('-password');

    res.json({
      ...updatedUser.toObject(),
      profilePic: profilePicUrl || req.file.path
    });
  } catch (err) {
    console.error('UPLOAD ERROR:', err);
    res.status(500).json({ message: err.message });
  }
});

export default router;