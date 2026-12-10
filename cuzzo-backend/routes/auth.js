import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import authMiddleware from '../middleware/auth.js';
import nodemailer from 'nodemailer';
import { rateLimit } from 'express-rate-limit';

const router = express.Router();

const registerRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts , Try again in 15 minutes ' }
});

const forgotPasswordRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false
});

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

// Password validation middleware - MUST MATCH FRONTEND
const validatePassword = (req, res, next) => {
  const { password } = req.body;
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
  
  if (!passwordRegex.test(password)) {
    return res.status(400).json({ 
      message: 'Password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character @$!%*?&' 
    });
  }
  next();
};

let transporter;

const getEmailTransporter = () => {
  if (transporter) return transporter;

  const { EMAIL_USER, EMAIL_PASS } = process.env;
  if (!EMAIL_USER || !EMAIL_PASS) {
    throw new Error('EMAIL_USER and EMAIL_PASS must be configured to send password reset emails');
  }

  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: EMAIL_USER, pass: EMAIL_PASS }
  });
  return transporter;
};

// @route   POST /api/auth/register
// @desc    Register user
router.post('/register', registerRateLimit, validatePassword, async (req, res) => {
  const { name, email, password, age, gender, lookingFor, country, state } = req.body;

  try {
    // Age validation
    if (!age || age < 18) {
      return res.status(400).json({ message: 'You must be at least 18 years old to join CUZZO' });
    }

    // Check if user exists
    let user = await User.findOne({ email });
    if (user) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Create user
    user = new User({
      name,
      email,
      password, // will be hashed in pre-save hook in User model
      age,
      gender,
      lookingFor,
      country,
      state
    });

    await user.save();

    // Create JWT
    const payload = { user: { id: user.id } };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        age: user.age,
        gender: user.gender,
        lookingFor: user.lookingFor,
        country: user.country,
        state: user.state,
        photos: user.photos,
        bio: user.bio
      }
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/login', loginRateLimit, async (req, res) => {
  const { email, password } = req.body;

  try {
    // 1. Find user and force lowercase
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // 2. Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // 3. Create token
    const payload = { user: { id: user.id } };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        age: user.age,
        gender: user.gender,
        lookingFor: user.lookingFor,
        country: user.country,
        state: user.state,
        photos: user.photos,
        bio: user.bio
      }
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/forgot-password
// @desc    Send password reset email
router.post('/forgot-password', forgotPasswordRateLimit, async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user) {
      // Don't reveal if user exists for security
      return res.status(200).json({ message: 'If an account exists with that email, a reset link has been sent' });
    }

    // Create reset token valid for 15 minutes
    const resetToken = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '15m' });
    
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password/${resetToken}`;
    const safeName = escapeHtml(user.name || 'there');

    const mailOptions = {
      from: `"CUZZO'S" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'CUZZO Password Reset Request',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
          <h2 style="color: #ef4444;">CUZZO'S 🔥</h2>
          <p>Hi ${safeName},</p>
          <p>We received a request to reset your password. Click the button below to set a new password.</p>
          <p>This link will expire in 15 minutes.</p>
          <a href="${resetUrl}" style="background:#ef4444;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;display:inline-block;">Reset Password</a>
          <p style="margin-top:20px;">If you didn't request this, you can safely ignore this email.</p>
        </div>
      `
    };

    await getEmailTransporter().sendMail(mailOptions);

    res.status(200).json({ message: 'If an account exists with that email, a reset link has been sent' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error. Could not send email.' });
  }
});

// @route   POST /api/auth/reset-password/:token
// @desc    Reset password with token
router.post('/reset-password/:token', validatePassword, async (req, res) => {
  const { password } = req.body;
  const { token } = req.params;

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(400).json({ message: 'Invalid or expired token' });

    // Update password - pre-save hook will hash it
    user.password = password;
    await user.save();

    res.status(200).json({ message: 'Password reset successful' });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(400).json({ message: 'Token has expired' });
    }
    res.status(400).json({ message: 'Invalid or expired token' });
  }
});


// GET CURRENT USER - for profile page
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
