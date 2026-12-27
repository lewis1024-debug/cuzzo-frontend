import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Match from '../models/Match.js';
import Swipe from '../models/Swipe.js';
import Message from '../models/Message.js';

const router = express.Router();

// GET ALL USERS TO SWIPE
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token" });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded.user || decoded;
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};

// GET ALL USERS TO SWIPE
router.get('/', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id || req.user._id || req.user.userId || req.user.user?._id;
    const swiped = await Swipe.find({ swiper: myId }).select('swiped');
    const swipedIds = swiped.map(s => s.swiped);
    
    const users = await User.find({ 
      _id: { $ne: myId, $nin: swipedIds },
      isDeleted: { $ne: true } // Exclude deactivated users
    }).select('-password');
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET ALL MATCHES - THIS WAS LINE 107
router.get('/matches', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const matches = await Match.find({ users: myId }).populate('users', '-password');

    const matchedUsers = await Promise.all(matches.map(async (match) => {
      const otherUser = match.users.find(user => user._id.toString() !== myId);
      if (!otherUser) return null;

      const latestMessage = await Message.findOne({
        $or: [
          { sender: myId, receiver: otherUser._id },
          { sender: otherUser._id, receiver: myId }
        ]
      }).sort({ createdAt: -1 }).lean();

      return {
        ...otherUser.toObject(),
        preview: latestMessage
          ? latestMessage.text
          : 'You matched! Start the conversation.'
      };
    }));

    res.json(matchedUsers.filter(Boolean));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// RESET SWIPES
router.post('/reset-swipes', verifyToken, async (req, res) => {
  try {
    await Swipe.deleteMany({ swiper: req.user.id });
    res.json({ message: "Swipes reset" });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});
// DELETE /users/me - HARD DELETE ACCOUNT
router.delete('/me', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id || req.user._id || req.user.userId || req.user.user?._id;
console.log('DELETE HIT - trying to delete id:', myId, 'full user:', req.user);

    // 1. Delete all data linked to this user
    await Promise.all([
      Swipe.deleteMany({ $or: [{ swiper: myId }, { swiped: myId }] }),
      Match.deleteMany({ $or: [{ users: myId }, { user1: myId }, { user2: myId }] }),
      Message.deleteMany({ $or: [{ sender: myId }, { receiver: myId }] }),
    ]);

    // 2. Delete the user itself - HARD DELETE
    await User.findByIdAndDelete(myId);

    res.json({ message: 'Account deleted' });
  } catch (err) {
    console.error('Delete account error:', err);
    res.status(500).json({ message: 'Could not delete your account' });
  }
});
// POST /users/me/deactivate - SOFT DELETE
router.post('/me/deactivate', verifyToken, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id || req.user._id || req.user.userId || req.user.user?._id, {
  isDeactivated: true,
  deactivatedAt: new Date(),
  deactivationReason: req.body.reason || '',
});
    res.json({ message: 'Account deactivated' });
    } catch (err) {
    console.error('DEACTIVATE ERROR:', err);
    res.status(500).json({ message: 'Could not deactivate account' });
  }
});

// POST /users/me/reactivate - UNDO SOFT DELETE
router.post('/me/reactivate', verifyToken, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id || req.user._id || req.user.userId || req.user.user?._id, {
      isDeactivated: false,
      deactivatedAt: null,
      deactivationReason: '',
    });
    res.json({ message: 'Account reactivated' });
  } catch (err) {
    console.error('REACTIVATE ERROR:', err);
    res.status(500).json({ message: 'Could not reactivate account' });
  }
});
export default router;
