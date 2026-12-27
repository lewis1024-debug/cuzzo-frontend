import express from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import authMiddleware from '../middleware/auth.js';
import Match from '../models/Match.js';
import User from '../models/User.js';
import { queueNotification } from '../services/notificationQueue.js';

const router = express.Router();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });

router.post(['/:userId', '/:userId/view'], authMiddleware, limit, async (req, res) => {
  const viewerId = req.user.id;
  const targetId = req.params.userId;
  if (!mongoose.Types.ObjectId.isValid(targetId) || viewerId === targetId) {
    return res.status(400).json({ message: 'Invalid profile' });
  }
  try {
    const [match, users] = await Promise.all([
      Match.exists({ users: { $all: [viewerId, targetId] } }),
      User.find({ _id: { $in: [viewerId, targetId] } })
        .select('isVerified isBanned isDeactivated deletedAt blockedUsers profilePrivacy.incognito').lean()
    ]);
    const viewer = users.find((user) => String(user._id) === viewerId);
    const target = users.find((user) => String(user._id) === targetId);
    if (!match || !viewer || !target || viewer.isBanned || target.isBanned || viewer.isDeactivated || target.isDeactivated ||
        viewer.deletedAt || target.deletedAt ||
        (viewer.blockedUsers || []).some((id) => String(id) === targetId) ||
        (target.blockedUsers || []).some((id) => String(id) === viewerId)) {
      return res.status(404).json({ message: 'Profile not found' });
    }
    if (!viewer.profilePrivacy?.incognito) await queueNotification('PROFILE_VIEW', targetId, { senderId: viewerId });
    return res.sendStatus(204);
  } catch (error) {
    console.error('Failed to record profile view notification:', error);
    return res.status(503).json({ message: 'Could not record this profile view' });
  }
});

export default router;
