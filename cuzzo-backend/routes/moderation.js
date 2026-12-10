import express from 'express';
import mongoose from 'mongoose';
import auth from '../middleware/auth.js';
import User from '../models/User.js';
import Report from '../models/Report.js';

const router = express.Router();
const reportReasons = ['Fake', 'Harassment', 'Inappropriate', 'Spam'];

router.post('/block/:userId', auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId) || userId === req.user.id) {
      return res.status(400).json({ message: 'Invalid user to block' });
    }

    const blockedUser = await User.exists({ _id: userId });
    if (!blockedUser) return res.status(404).json({ message: 'User not found' });

    await User.updateOne(
      { _id: req.user.id },
      { $addToSet: { blockedUsers: userId } }
    );
    res.json({ message: 'User blocked' });
  } catch (err) {
    console.error('Failed to block user:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/unblock/:userId', auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Invalid user to unblock' });
    }

    await User.updateOne(
      { _id: req.user.id },
      { $pull: { blockedUsers: userId } }
    );
    res.json({ message: 'User unblocked' });
  } catch (err) {
    console.error('Failed to unblock user:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/blocked', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('blockedUsers')
      .populate('blockedUsers', 'name profilePic');
    res.json(user?.blockedUsers || []);
  } catch (err) {
    console.error('Failed to load blocked users:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/report/:userId', auth, async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason, details = '' } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(userId) || userId === req.user.id) {
      return res.status(400).json({ message: 'Invalid user to report' });
    }
    if (!reportReasons.includes(reason)) {
      return res.status(400).json({ message: 'Choose a valid report reason' });
    }
    if (typeof details !== 'string' || details.length > 1000) {
      return res.status(400).json({ message: 'Report details must be 1000 characters or fewer' });
    }

    const reportedUserExists = await User.exists({ _id: userId });
    if (!reportedUserExists) return res.status(404).json({ message: 'User not found' });

    await Report.create({
      reporter: req.user.id,
      reportedUser: userId,
      reason,
      details: details.trim()
    });
    res.status(201).json({ message: 'Report submitted' });
  } catch (err) {
    console.error('Failed to submit report:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
