import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import User from '../models/User.js';
import authMiddleware from '../middleware/auth.js';
import { rateLimit } from 'express-rate-limit';
import { ensureUsernameIndex, isValidUsername, normalizeUsername, USERNAME_MESSAGE } from '../usernames/username.js';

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

const resendVerificationRateLimit = rateLimit({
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

// Resend email sender - uses HTTPS so it works on Render
const sendEmailViaResend = async ({ to, subject, html, text }) => {
  if (!process.env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY must be configured to send emails');
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.FROM_EMAIL || 'onboarding@resend.dev',
      to: [to],
      subject,
      html,
      text,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Resend failed to send email');
  }
  return data;
};

// Keep same name so the rest of the file doesn't need to change
const getEmailTransporter = () => {
  return {
    sendMail: async ({ from, to, subject, text, html }) => {
      return sendEmailViaResend({ to, subject, text, html });
    },
  };
};

const createVerificationToken = () => {
  const token = randomBytes(32).toString('hex');
  return {
    token,
    hashedToken: createHash('sha256').update(token).digest('hex')
  };
};

const sendVerificationEmail = async (user, token) => {
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const verificationUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
  const safeVerificationUrl = escapeHtml(verificationUrl);
  const safeName = escapeHtml(user.name || 'there');

  await getEmailTransporter().sendMail({
    from: `"CUZZO'S" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: 'Verify your CUZZO email address',
    text: `Hi ${user.name || 'there'}, verify your email address: ${verificationUrl}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
        <h2 style="color: #ef4444;">CUZZO'S 🔥</h2>
        <p>Hi ${safeName},</p>
        <p>Please verify your email address to finish creating your CUZZO account.</p>
        <a href="${safeVerificationUrl}" style="background:#ef4444;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;display:inline-block;">Verify email</a>
      </div>
    `
  });
};

// @route   POST /api/auth/register
// @desc    Register user
router.post('/register', registerRateLimit, validatePassword, async (req, res) => {
  const { name, email, password, age, gender, lookingFor, country, state } = req.body;
  const username = normalizeUsername(req.body.username);
  if (!isValidUsername(username)) return res.status(400).json({ message: USERNAME_MESSAGE });

  try {
    await ensureUsernameIndex();
    // Age validation
    if (!age || age < 18) {
      return res.status(400).json({ message: 'You must be at least 18 years old to join CUZZO' });
    }

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail) {
      return res.status(400).json({ message: 'Email is required' });
    }

    // Check if user exists
    let user = await User.findOne({ email: normalizedEmail });
    if (user) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // const { token: verificationToken, hashedToken } = createVerificationToken();
    user = new User({
      name,
      username,
      usernameChangedAt: new Date(),
      email: normalizedEmail,
      password, // will be hashed in pre-save hook in User model
      age,
      gender,
      lookingFor,
      country,
      state,
      isVerified: true
      // isVerified: false,
      // verificationToken: hashedToken
    });

    await user.save();

    // Temporarily bypass verification emails for testing.
    // try {
    //   await sendVerificationEmail(user, verificationToken);
    // } catch (emailError) {
    //   console.error('Registration verification email failed:', emailError);
    //   return res.status(503).json({
    //     message: 'Account created, but the verification email could not be sent. Please request a resend from the login page.'
    //   });
    // }

    res.status(201).json({
      message: 'Account created. You can now log in.'
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.username) {
      return res.status(409).json({ message: 'That username is already taken.' });
    }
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

    // Temporarily bypass email verification for testing.
    // if (!user.isVerified) {
    //   return res.status(403).json({
    //     message: 'Please verify your email first',
    //     canResendVerification: true
    //   });
    // }

    // Auto-reactivate if user was deactivated (soft delete)
// Deleted = gone forever, do NOT let them back in
if (user.isDeleted) {
  return res.status(403).json({ message: 'This account has been deleted.' });
}

// Deactivated = let them back in, reactivate
if (user.isDeactivated) {
  user.isDeactivated = false;
  user.deactivatedAt = null;
  user.deactivationReason = '';
  await user.save();
}

    // 3. Create token
    const payload = { user: { id: user.id } };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        usernameChangedAt: user.usernameChangedAt,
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

router.get('/verify-email', async (req, res) => {
  const { token } = req.query;
  if (typeof token !== 'string' || !token) {
    return res.status(400).json({ message: 'Invalid verification link' });
  }

  try {
    const user = await User.findOneAndUpdate(
      {
        verificationToken: createHash('sha256').update(token).digest('hex'),
        isVerified: false
      },
      {
        $set: { isVerified: true },
        $unset: { verificationToken: 1 }
      },
      { returnDocument: 'after' }
    );

    if (!user) {
      return res.status(400).json({ message: 'Invalid verification link' });
    }

    res.status(200).json({ message: 'Email verified successfully' });
  } catch (err) {
    console.error('Email verification failed:', err);
    res.status(500).json({ message: 'Could not verify email' });
  }
});

router.post('/resend-verification', resendVerificationRateLimit, async (req, res) => {
  const email = typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : '';
  if (!email) {
    return res.status(400).json({ message: 'Email is required' });
  }

  try {
    const user = await User.findOne({ email, isVerified: false });
    if (user) {
      const { token, hashedToken } = createVerificationToken();
      user.verificationToken = hashedToken;
      await user.save();
      await sendVerificationEmail(user, token);
    }

    res.status(200).json({
      message: 'If an unverified account exists for this email, a verification link has been sent.'
    });
  } catch (err) {
    console.error('Verification email resend failed:', err);
    res.status(500).json({ message: 'Could not resend verification email' });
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
