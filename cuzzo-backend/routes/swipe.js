import express from 'express';
import User from '../models/User.js';
import jwt from 'jsonwebtoken';

const router = express.Router();

const protect = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'No token' });
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    next();
  } catch (error) {
    res.status(401).json({ message: 'Not authorized' });
  }
};

router.get('/', protect, async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const currentUser = req.user;

    const usersToSwipe = await User.find({
      _id: { $ne: currentUserId, $nin: currentUser.swiped },
      gender: currentUser.lookingFor === 'both'? { $in: ['male', 'female'] } : currentUser.lookingFor
    }).limit(10).select('-password');

    res.json(usersToSwipe);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const { targetUserId, action } = req.body;
    const currentUserId = req.user._id;

    await User.findByIdAndUpdate(currentUserId, { $addToSet: { swiped: targetUserId } });

    if (action === 'like') {
      await User.findByIdAndUpdate(currentUserId, { $addToSet: { likes: targetUserId } });
      const targetUser = await User.findById(targetUserId);
      if (targetUser.likes.includes(currentUserId)) {
        await User.findByIdAndUpdate(currentUserId, { $addToSet: { matches: targetUserId } });
        await User.findByIdAndUpdate(targetUserId, { $addToSet: { matches: currentUserId } });
        return res.json({ message: 'MATCH!', matched: true });
      }
    }
    res.json({ message: action === 'like'? 'Liked' : 'Passed' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;