import express from 'express';
import mongoose from 'mongoose';
import authMiddleware from '../middleware/auth.js';
import Match from '../models/Match.js';

const router = express.Router();

export const isNewMatchForUser = (match, userId) => (
  Array.isArray(match.seenBy) && !match.seenBy.some((id) => id.toString() === userId)
);

router.post('/seen', authMiddleware, async (req, res) => {
  const { matchIds } = req.body || {};
  if (!Array.isArray(matchIds) || matchIds.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    return res.status(400).json({ message: 'Provide valid match IDs.' });
  }

  try {
    await Match.updateMany(
      { _id: { $in: matchIds }, users: req.user.id },
      { $addToSet: { seenBy: req.user.id } }
    );
    res.json({ message: 'Matches marked as seen.' });
  } catch (error) {
    console.error('Failed to mark matches as seen:', error);
    res.status(500).json({ message: 'Could not mark matches as seen.' });
  }
});

export default router;
