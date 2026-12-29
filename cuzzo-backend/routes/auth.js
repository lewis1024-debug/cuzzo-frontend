import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import authMiddleware from '../middleware/auth.js';
import { verifyTurnstileWhenEnabled } from '../middleware/turnstile.js';
import { recordSessionActivity, refreshSession, SESSION_LIFETIME_MS } from '../utils/authSession.js';
import { rateLimit } from 'express-rate-limit';
import { ensureUsernameIndex, isValidUsername, normalizeUsername, USERNAME_MESSAGE } from '../usernames/username.js';
import { sendEmailViaResend } from '../utils/email.js';
import { emailHeader, emailSpamNote } from '../utils/emailBranding.js';
import EmailLog from '../models/EmailLog.js';
import LoginActivity from '../models/LoginActivity.js';
import checkSignupsEnabled from '../middleware/checkSignups.js';
import { getFrontendUrl } from '../config.js';
import { getClientIp, readLogoutAllToken, sendLoginAlert } from '../services/loginAlert.js';
import { markOffline, markOnline } from '../utils/presence.js';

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

const revokeAllSessions = async (req, userId) => {
  await AuthSession.deleteMany({ user: userId });
  req.app.get('io')?.in(`presence:${userId}`).disconnectSockets(true);
  await markOffline(userId).catch((error) => console.error('Failed to set offline:', error));
};

const logoutAllRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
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

// Keep same name so the rest of the file doesn't need to change
const getEmailTransporter = () => {
  return {
    sendMail: async ({ from, to, subject, text, html }) => {
      return sendEmailViaResend({ to, subject, text, html });
    },
  };
};

export const createVerificationToken = () => {
  const token = randomBytes(32).toString('hex');
  return {
    token,
    hashedToken: createHash('sha256').update(token).digest('hex')
  };
};

const spamGuidance = 'If you found this email in your spam folder, please mark it as "Not spam" and add the Cuzzo sender to your contacts for a better experience.';

export const sendVerificationEmail = async (user, token) => {
  const verificationUrl = `${getFrontendUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  const safeVerificationUrl = escapeHtml(verificationUrl);
  const safeName = escapeHtml(user.name || 'there');

  const subject = 'Verify your CUZZO email address';
  let result;
  try {
    result = await getEmailTransporter().sendMail({
    from: `"CUZZO'S" <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject,
    text: `Hi ${user.name || 'there'},\n\nWelcome to Cuzzo! We're excited to have you here and can't wait to help you find meaningful connections.\n\nPlease verify your email to finish creating your account: ${verificationUrl}\n\n${spamGuidance}\n\nThe Cuzzo team`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; color: #172033;">
        ${emailHeader}
        <h2 style="color: #c0266d;">Welcome to Cuzzo!</h2>
        <p>Hi ${safeName},</p>
        <p>We're excited to have you here and can't wait to help you find meaningful connections.</p>
        <p>Please verify your email address to finish creating your CUZZO account.</p>
        <a href="${safeVerificationUrl}" style="background:#c0266d;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;display:inline-block;">Verify email</a>
        <p style="margin-top:24px;">${escapeHtml(spamGuidance)}</p>
        <p>With care,<br>The Cuzzo team</p>
        ${emailSpamNote}
      </div>
    `
    });
  } catch (error) {
    await EmailLog.create({ userId: user._id, type: 'VERIFICATION', subject, status: 'failed' });
    throw error;
  }
  await EmailLog.create({ userId: user._id, type: 'VERIFICATION', subject, status: 'sent', resendId: result?.id || '' });
};

// @route   POST /api/auth/register
// @desc    Register user
router.post('/register', registerRateLimit, checkSignupsEnabled, verifyTurnstileWhenEnabled, validatePassword, async (req, res) => {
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

    const { token: verificationToken, hashedToken } = createVerificationToken();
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
      isVerified: false,
      verificationToken: hashedToken
    });

    await user.save();

    try {
      await sendVerificationEmail(user, verificationToken);
    } catch (emailError) {
      console.error('Registration verification email failed:', emailError);
      return res.status(503).json({
        message: 'Account created, but the verification email could not be sent. Please log in to request another verification email.'
      });
    }

    res.status(201).json({
      message: 'Account created. Check your email for a verification link before logging in.'
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.username) {
      return res.status(409).json({ message: 'That username is already taken.' });
    }
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/login', loginRateLimit, verifyTurnstileWhenEnabled, async (req, res) => {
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

    if (user.isBanned) return res.status(403).json({ message: 'Account suspended' });
    if (!user.isVerified) {
      return res.status(403).json({
        message: 'Please verify your email first',
        canResendVerification: true
      });
    }
    await markOnline(user._id);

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
    const now = Date.now();
    let payload = { user: { id: user.id } };
    try {
      const session = await AuthSession.create({
        user: user._id,
        lastActivity: new Date(now),
        expiresAt: new Date(now + SESSION_LIFETIME_MS)
      });
      payload = { user: { id: user.id }, sid: session.id };
    } catch (sessionError) {
      console.error('Could not persist login session:', sessionError.message);
    }
    // Without a session record a token cannot be revoked, so it stays short-lived.
    const token = jwt.sign({ ...payload, tv: user.tokenVersion || 0 }, process.env.JWT_SECRET, {
      expiresIn: payload.sid ? SESSION_LIFETIME_MS / 1000 : '1h'
    });
    try {
      const current = new Date();
      const day = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate()));
      await LoginActivity.updateOne({ userId: user._id, day }, { $setOnInsert: { userId: user._id, day } }, { upsert: true });
    } catch (error) {
      console.error('Could not record login analytics:', error);
    }

    // Not awaited: email delivery must never delay or fail the login.
    sendLoginAlert(user, { ip: getClientIp(req), userAgent: req.get('user-agent') })
      .catch((error) => console.error('Login alert email failed:', error));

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

router.post('/session/activity', authMiddleware, async (req, res) => {
  try {
    const session = await recordSessionActivity(req.sessionId, req.user.id);
    if (!session) return res.status(401).json({ message: 'Token is not valid' });
    await User.updateOne({ _id: req.user.id }, { $set: { lastSeenAt: new Date() } });
    res.status(204).end();
  } catch (error) {
    console.error('Failed to record session activity:', error);
    res.status(503).json({ message: 'Could not update session' });
  }
});

// The token may have expired, so this checks the session itself instead of using authMiddleware.
router.post('/session/refresh', async (req, res) => {
  const authorization = req.header('Authorization') || '';
  try {
    const refreshed = authorization.startsWith('Bearer ') && await refreshSession(authorization.slice(7));
    if (!refreshed || !await User.exists({ _id: refreshed.userId, isBanned: { $ne: true } })) {
      return res.status(401).json({ message: 'Token is not valid' });
    }
    res.json({ token: refreshed.token });
  } catch (error) {
    console.error('Failed to refresh session:', error);
    res.status(503).json({ message: 'Could not refresh session' });
  }
});

router.post('/session/logout', authMiddleware, async (req, res) => {
  try {
    await AuthSession.deleteOne({ _id: req.sessionId, user: req.user.id });
    req.app.get('io')?.in(`session:${req.sessionId}`).disconnectSockets(true);
    // Another signed-in device flips this back with its next heartbeat.
    await markOffline(req.user.id).catch((error) => console.error('Failed to set offline:', error));
    res.status(204).end();
  } catch (error) {
    console.error('Failed to revoke session:', error);
    res.status(503).json({ message: 'Could not sign out session' });
  }
});

// Authorised by the signed link in a login alert email, so no sign-in is needed.
router.post('/logout-all', logoutAllRateLimit, async (req, res) => {
  const userId = readLogoutAllToken(req.body?.token);
  if (!userId) return res.status(400).json({ message: 'This link is invalid or has expired.' });
  try {
    // Also invalidates tokens that have no session record.
    await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
    await revokeAllSessions(req, userId);
    res.json({ message: 'You have been logged out of all devices.' });
  } catch (error) {
    console.error('Failed to revoke all sessions:', error);
    res.status(503).json({ message: 'Could not log out your devices. Please try again.' });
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
router.post('/forgot-password', forgotPasswordRateLimit, verifyTurnstileWhenEnabled, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) return res.status(400).json({ message: 'Email is required' });
  try {
    const user = await User.findOne({ email });
    if (!user) {
      // Don't reveal if user exists for security
      return res.status(200).json({ message: 'If an account exists with that email, a reset link has been sent' });
    }

    const { token: resetToken, hashedToken } = createVerificationToken();
    user.passwordResetToken = hashedToken;
    user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const resetUrl = `${getFrontendUrl()}/reset-password?token=${encodeURIComponent(resetToken)}`;
    const safeName = escapeHtml(user.name || 'there');

    const mailOptions = {
      from: `"CUZZO'S" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'CUZZO Password Reset Request',
      text: `Hi ${user.name || 'there'},\n\nWe're here to help you get back to Cuzzo. Use this link to reset your password (valid for 15 minutes): ${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.\n\n${spamGuidance}\n\nThe Cuzzo team`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; color: #172033;">
          ${emailHeader}
          <h2 style="color: #c0266d;">We're here to help</h2>
          <p>Hi ${safeName},</p>
          <p>We're here to help you get back to Cuzzo. We received a request to reset your password; click below to choose a new one.</p>
          <p>This link will expire in 15 minutes.</p>
          <a href="${escapeHtml(resetUrl)}" style="background:#c0266d;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;display:inline-block;">Reset Password</a>
          <p style="margin-top:20px;">If you didn't request this, you can safely ignore this email.</p>
          <p>${escapeHtml(spamGuidance)}</p>
          <p>With care,<br>The Cuzzo team</p>
          ${emailSpamNote}
        </div>
      `
    };

    let delivery;
    try {
      delivery = await getEmailTransporter().sendMail(mailOptions);
    } catch (error) {
      await EmailLog.create({ userId: user._id, type: 'PASSWORD_RESET', subject: mailOptions.subject, status: 'failed' });
      throw error;
    }
    await EmailLog.create({ userId: user._id, type: 'PASSWORD_RESET', subject: mailOptions.subject, status: 'sent', resendId: delivery?.id || '' });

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
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return res.status(400).json({ message: 'Invalid or expired token' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.findOneAndUpdate(
      {
        passwordResetToken: createHash('sha256').update(token).digest('hex'),
        passwordResetExpiresAt: { $gt: new Date() }
      },
      {
        $set: { password: passwordHash },
        $unset: { passwordResetToken: 1, passwordResetExpiresAt: 1 },
        $inc: { tokenVersion: 1 }
      },
      { returnDocument: 'after' }
    );
    if (!user) return res.status(400).json({ message: 'Invalid or expired token' });

    // The version bump already rejects old tokens, so a cleanup failure must not fail the reset.
    try {
      await revokeAllSessions(req, String(user._id));
    } catch (error) {
      console.error('Could not clear sessions after password reset:', error);
    }

    res.status(200).json({ message: 'Password reset successful' });
  } catch (err) {
    console.error('Password reset failed:', err);
    res.status(500).json({ message: 'Could not reset password. Please try again.' });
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
