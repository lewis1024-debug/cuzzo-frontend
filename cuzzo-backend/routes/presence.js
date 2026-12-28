import express from 'express';
import mongoose from 'mongoose';
import auth from '../middleware/auth.js';
import User from '../models/User.js';
import { markOnline, presenceOf } from '../utils/presence.js';

const router = express.Router();

const serializeMe = (user) => ({ ...user, showOnlineStatus: user.preferences?.showOnlineStatus !== false });

router.post('/heartbeat', auth, async (req, res) => {
  try {
    await markOnline(req.user.id);
    res.status(204).end();
  } catch (error) {
    console.error('Failed to record heartbeat:', error);
    res.status(503).json({ message: 'Could not update presence' });
  }
});

router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(serializeMe(user));
  } catch (error) {
    console.error('Failed to load current user:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.patch('/me', auth, async (req, res) => {
  const { showOnlineStatus } = req.body || {};
  if (typeof showOnlineStatus !== 'boolean') {
    return res.status(400).json({ message: 'showOnlineStatus must be true or false' });
  }
  try {
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { 'preferences.showOnlineStatus': showOnlineStatus } },
      { returnDocument: 'after', runValidators: true }
    ).select('-password').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(serializeMe(user));
  } catch (error) {
    console.error('Failed to save online status setting:', error);
    res.status(500).json({ message: 'Could not save this setting' });
  }
});

router.get('/:id/status', auth, async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid user' });
  try {
    const [user, blocked] = await Promise.all([
      User.findById(id).select('isOnline lastSeenAt preferences.showOnlineStatus isBanned isDeactivated').lean(),
      User.exists({
        $or: [
          { _id: req.user.id, blockedUsers: id },
          { _id: id, blockedUsers: req.user.id }
        ]
      })
    ]);
    if (!user || blocked || user.isBanned || user.isDeactivated) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.set('Cache-Control', 'no-store').json(presenceOf(user));
  } catch (error) {
    console.error('Failed to load online status:', error);
    res.status(500).json({ message: 'Could not load online status' });
  }
});

export default router;
