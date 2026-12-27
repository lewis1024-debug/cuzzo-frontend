import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import authMiddleware from '../middleware/auth.js';
import EmailPreference from '../models/EmailPreference.js';
import { getEmailPreference, PREFERENCE_KEYS } from '../services/emailPreferences.js';

const router = express.Router();
const unsubscribeLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

router.post('/unsubscribe', unsubscribeLimit, async (req, res) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (payload?.purpose !== 'email-unsubscribe' || !mongoose.isValidObjectId(payload.userId)) {
      return res.status(400).json({ message: 'Invalid unsubscribe link' });
    }
    const preference = await getEmailPreference(payload.userId);
    if (!preference) return res.status(404).json({ message: 'Account not found' });
    await EmailPreference.updateOne({ userId: payload.userId }, { $set: Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, false])) });
    return res.json({ message: 'You have been unsubscribed from notification emails.' });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(400).json({ message: 'Invalid or expired unsubscribe link' });
    }
    console.error('Failed to unsubscribe:', error);
    return res.status(503).json({ message: 'Could not unsubscribe. Please try again.' });
  }
});

router.get('/', authMiddleware, async (req, res) => {
  try {
    const preference = await getEmailPreference(req.user.id);
    if (!preference) return res.status(404).json({ message: 'Account not found' });
    return res.json(Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, preference[key]])));
  } catch (error) {
    console.error('Failed to load email preferences:', error);
    return res.status(503).json({ message: 'Could not load email preferences' });
  }
});

router.put('/', authMiddleware, async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !Object.keys(body).length || Object.keys(body).some((key) => !PREFERENCE_KEYS.includes(key) || typeof body[key] !== 'boolean')) {
    return res.status(400).json({ message: 'Choose valid email preferences' });
  }
  try {
    if (!await getEmailPreference(req.user.id)) return res.status(404).json({ message: 'Account not found' });
    const updated = await EmailPreference.findOneAndUpdate(
      { userId: req.user.id }, { $set: body }, { returnDocument: 'after', runValidators: true }
    );
    return res.json(Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, updated[key]])));
  } catch (error) {
    console.error('Failed to update email preferences:', error);
    return res.status(503).json({ message: 'Could not save email preferences' });
  }
});

export default router;
