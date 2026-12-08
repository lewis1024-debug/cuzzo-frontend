import express from 'express';
import auth from '../middleware/auth.js';
import User from '../models/User.js';
import upload from '../middleware/upload.js';

const router = express.Router();

// @route   POST /api/upload/profile-pic
// @desc    Upload profile picture
router.post('/profile-pic', auth, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ msg: 'No file uploaded' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ msg: 'User not found' });

    const profilePic = req.file.path && /^https?:\/\//i.test(req.file.path)
      ? req.file.path
      : req.file.secure_url || req.file.url || `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    user.profilePic = profilePic;
    await user.save();

    res.json({ profilePic: user.profilePic, msg: 'Upload success' });
  } catch (err) {
    console.error("UPLOAD ERROR:", err.message);
    console.error(err);
    res.status(500).json({ msg: 'Server error', error: err.message });
  }
});

export default router;