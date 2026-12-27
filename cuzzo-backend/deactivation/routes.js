import express from 'express';
import authMiddleware from '../middleware/auth.js';
import User from '../models/User.js';
import { DEACTIVATION_REASONS } from './reasons.js';

const router = express.Router();

router.get('/me/deactivation-reasons', authMiddleware, (req, res) => {
  res.json(DEACTIVATION_REASONS);
});

router.post('/me/deactivate', authMiddleware, async (req, res) => {
  const { reason } = req.body || {};
  if (!DEACTIVATION_REASONS.some((option) => option.value === reason)) {
    return res.status(400).json({ message: 'Please select a valid reason for deactivating your account.' });
  }

  try {
    const now = new Date();
    const user = await User.findOneAndUpdate(
      { _id: req.user.id, isDeactivated: { $ne: true } },
      {
        $set: { isDeactivated: true, deactivatedAt: now, deactivationReason: reason, isOnline: false },
        $push: { deactivationAnswers: { reason, createdAt: now } }
      }
    );
    if (!user) {
      const exists = await User.exists({ _id: req.user.id });
      return exists
        ? res.status(409).json({ message: 'Account is already deactivated.' })
        : res.status(404).json({ message: 'User not found.' });
    }
    res.json({ message: 'Account deactivated.' });
  } catch (err) {
    console.error('Could not deactivate account:', err);
    res.status(500).json({ message: 'Could not deactivate account.' });
  }
});

export default router;
