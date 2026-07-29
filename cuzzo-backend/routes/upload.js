import 'dotenv/config'
import express from 'express';
import multer from 'multer';
import cloudinary from 'cloudinary';
import auth from '../middleware/auth.js';
import User from '../models/User.js';
import dotenv from 'dotenv';
import { CloudinaryStorage } from 'multer-storage-cloudinary';

dotenv.config();



const router = express.Router();


// Cloudinary Config
cloudinary
.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

console.log("CLOUD NAME:", process.env.CLOUDINARY_CLOUD_NAME);


// Multer Storage
const storage = new CloudinaryStorage({
  cloudinary: cloudinary.v2,
  params: {
    folder: 'cuzzo_profiles',
    allowed_formats: ['jpg', 'png', 'jpeg'],
  },
});

const upload = multer({ storage });

// @route   POST /api/upload/profile-pic
// @desc    Upload profile picture
router.post('/profile-pic', auth, upload.single('image'), async (req, res) => {
  try {
    console.log("FILE RECEIVED:", req.file?.path);
    console.log("USER ID:", req.user.id);

    if (!req.file) {
      return res.status(400).json({ msg: 'No file uploaded' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ msg: 'User not found' });

    user.profilePic = req.file.path; 
    await user.save();

    res.json({ profilePic: user.profilePic, msg: 'Upload success' });
  } catch (err) {
    console.error("UPLOAD ERROR:", err.message);
    console.error(err);
    res.status(500).json({ msg: 'Server error', error: err.message });
  }
});

export default router;