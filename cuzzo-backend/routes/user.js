import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Match from '../models/Match.js';
import Swipe from '../models/Swipe.js';
import Message from '../models/Message.js';

const router = express.Router();

// AUTH MIDDLEWARE - ADD THIS HERE
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token" });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};

// GET ALL USERS TO SWIPE
router.get('/', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const swiped = await Swipe.find({ swiper: myId }).select('swiped');
    const swipedIds = swiped.map(s => s.swiped);
    
    const users = await User.find({ 
      _id: { $ne: myId, $nin: swipedIds } 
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

export default router;