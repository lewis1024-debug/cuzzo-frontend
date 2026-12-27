import express from 'express';
import { rateLimit } from 'express-rate-limit';
import authMiddleware from '../middleware/auth.js';
import User from '../models/User.js';
import { ensureUsernameIndex, isValidUsername, nextUsernameChangeAt, normalizeUsername, USERNAME_MESSAGE } from './username.js';

const router = express.Router();
const availabilityLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 150,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many username checks. Please try again later.' }
});

router.get('/availability', availabilityLimit, async (req, res) => {
  const username = normalizeUsername(req.query.username);
  if (!isValidUsername(username)) return res.status(400).json({ message: USERNAME_MESSAGE });
  try {
    await ensureUsernameIndex();
    const exists = await User.exists({ username });
    res.json({ username, available: !exists });
  } catch (error) {
    console.error('Username availability check failed:', error.message);
    res.status(503).json({ message: 'Could not check username availability.' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('username usernameChangedAt createdAt');
    if (!user) return res.status(404).json({ message: 'User not found.' });
    const nextChangeAt = user.username ? nextUsernameChangeAt(user.usernameChangedAt || user.createdAt) : null;
    res.json({ username: user.username || '', usernameChangedAt: user.usernameChangedAt, nextChangeAt });
  } catch (error) {
    console.error('Username details could not be loaded:', error.message);
    res.status(503).json({ message: 'Could not load username details.' });
  }
});

router.patch('/me', authMiddleware, async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  if (!isValidUsername(username)) return res.status(400).json({ message: USERNAME_MESSAGE });
  try {
    await ensureUsernameIndex();
    const user = await User.findById(req.user.id).select('username usernameChangedAt createdAt');
    if (!user) return res.status(404).json({ message: 'User not found.' });
    const now = new Date();
    const nextChangeAt = user.username ? nextUsernameChangeAt(user.usernameChangedAt || user.createdAt) : null;
    if (user.username === username) {
      return res.json({ username: user.username, usernameChangedAt: user.usernameChangedAt, nextChangeAt });
    }
    if (nextChangeAt && now < nextChangeAt) {
      return res.status(429).json({ message: 'You can change your username once every three months.', nextChangeAt });
    }
    const updated = await User.findOneAndUpdate(
      { _id: req.user.id, username: user.username || null, usernameChangedAt: user.usernameChangedAt || null },
      { $set: { username, usernameChangedAt: now } },
      { returnDocument: 'after', runValidators: true }
    ).select('username usernameChangedAt');
    if (!updated) return res.status(409).json({ message: 'Your username was changed elsewhere. Refresh and try again.' });
    res.json({ username: updated.username, usernameChangedAt: updated.usernameChangedAt, nextChangeAt: nextUsernameChangeAt(updated.usernameChangedAt) });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.username) {
      return res.status(409).json({ message: 'That username is already taken.' });
    }
    console.error('Username update failed:', error.message);
    res.status(503).json({ message: 'Could not update your username.' });
  }
});

export default router;
