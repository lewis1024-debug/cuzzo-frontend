import { randomUUID } from 'node:crypto';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import authMiddleware from '../middleware/auth.js';
import User from '../models/User.js';
import { startVerification, checkVerification } from './twilio.js';

const SEND_COOLDOWN_MS = 60 * 1000;
const VERIFICATION_LIFETIME_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export function createPhoneVerificationRouter(provider = { startVerification, checkVerification }) {
  const router = express.Router();
  const sendLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many verification requests. Please try again later.' }
  });
  const checkLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many verification attempts. Please try again later.' }
  });

  router.post('/send', authMiddleware, sendLimit, async (req, res) => {
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return res.status(400).json({ message: 'Enter a phone number with its country code, such as +2348012345678.' });
    }

    const now = new Date();
    const requestId = randomUUID();
    try {
      const user = await User.findOneAndUpdate(
        {
          _id: req.user.id,
          $or: [
            { phoneVerificationLastSentAt: null },
            { phoneVerificationLastSentAt: { $lte: new Date(now.getTime() - SEND_COOLDOWN_MS) } }
          ]
        },
        { $set: {
          phoneVerificationLastSentAt: now,
          phoneVerification: {
            phone, requestId, requestedAt: now,
            expiresAt: new Date(now.getTime() + VERIFICATION_LIFETIME_MS),
            attempts: 0
          }
        } },
        { returnDocument: 'before' }
      ).select('+phoneVerification');
      if (!user) {
        if (!(await User.exists({ _id: req.user.id }))) return res.status(404).json({ message: 'User not found.' });
        return res.status(429).json({ message: 'Please wait a minute before requesting another code.' });
      }

      const result = await provider.startVerification(phone);
      if (result.status !== 'pending' || !/^VE[0-9a-f]{32}$/i.test(result.sid || '') || result.to !== phone) {
        throw new Error('Unexpected verification response');
      }
      const saved = await User.updateOne(
        { _id: req.user.id, 'phoneVerification.requestId': requestId },
        { $set: {
          'phoneVerification.verificationSid': result.sid,
          'phoneVerification.attempts': user.phoneVerification?.verificationSid === result.sid
            ? (user.phoneVerification.attempts ?? 0)
            : 0
        } }
      );
      if (!saved.matchedCount) return res.status(409).json({ message: 'A newer verification request was started.' });
      res.json({ message: 'Verification code sent.' });
    } catch (error) {
      console.error('Phone verification send failed:', error.status || error.name);
      res.status(error.status === 429 ? 429 : 503).json({
        message: error.status === 429 ? 'Too many verification requests. Please try again later.' : 'Could not send a verification code. Please try again later.'
      });
    }
  });

  router.post('/check', authMiddleware, checkLimit, async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{4,10}$/.test(code)) {
      return res.status(400).json({ message: 'Enter the verification code sent to your phone.' });
    }

    try {
      const user = await User.findOneAndUpdate(
        {
          _id: req.user.id,
          'phoneVerification.expiresAt': { $gt: new Date() },
          'phoneVerification.verificationSid': { $exists: true },
          'phoneVerification.attempts': { $lt: MAX_ATTEMPTS }
        },
        { $inc: { 'phoneVerification.attempts': 1 } },
        { returnDocument: 'after' }
      ).select('+phoneVerification');
      if (!user) return res.status(400).json({ message: 'Code expired or too many attempts. Request a new code.' });

      const pending = user.phoneVerification;
      const result = await provider.checkVerification(pending.verificationSid, code);
      if (result.status !== 'approved' || result.sid !== pending.verificationSid || result.to !== pending.phone) {
        return res.status(400).json({ message: 'Incorrect or expired code. Please try again.' });
      }
      const updated = await User.findOneAndUpdate(
        {
          _id: req.user.id,
          'phoneVerification.requestId': pending.requestId,
          'phoneVerification.verificationSid': pending.verificationSid,
          'phoneVerification.expiresAt': { $gt: new Date() }
        },
        {
          $set: { phone: pending.phone, phoneVerified: true, phoneVerifiedAt: new Date() },
          $unset: { phoneVerification: 1 }
        },
        { returnDocument: 'after' }
      ).select('phone phoneVerified');
      if (!updated) return res.status(409).json({ message: 'This verification is no longer active. Request a new code.' });
      res.json({ phone: updated.phone, phoneVerified: updated.phoneVerified });
    } catch (error) {
      if (error.status === 404) {
        return res.status(400).json({ message: 'Code expired or too many attempts. Request a new code.' });
      }
      console.error('Phone verification check failed:', error.status || error.name);
      res.status(error.status === 429 ? 429 : 503).json({
        message: error.status === 429 ? 'Too many verification attempts. Please try again later.' : 'Could not verify the code. Please try again later.'
      });
    }
  });

  return router;
}

export default createPhoneVerificationRouter();
