import express from 'express';
import Swipe from '../models/Swipe.js';
import Match from '../models/Match.js';
import User from '../models/User.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

// POST /api/swipe
router.post('/', verifyToken, async (req, res) => {
  try {
    const { likedUserId, type } = req.body; // type: 'like' or 'pass'
    const myId = req.user.id;

    if (myId === likedUserId) return res.status(400).json({ message: "Can't swipe yourself" });

    // 1. Save my swipe
    await Swipe.findOneAndUpdate(
      { swiper: myId, swiped: likedUserId },
      { type },
      { upsert: true, returnDocument: 'after' }
    );

    // 2. CHECK FOR MATCH - did they already like me?
    if (type === 'like') {
      const mutualSwipe = await Swipe.findOne({
        swiper: likedUserId,
        swiped: myId,
        type: 'like'
      });

      if (mutualSwipe) {
        // IT'S A MATCH!
        // 1. Create Match doc if doesn't exist
        let match = await Match.findOne({
          users: { $all: [myId, likedUserId] }
        });

        if (!match) {
          match = await Match.create({ users: [myId, likedUserId] });
        }

        // 2. Get the other user's info to send back
        const matchedUser = await User.findById(likedUserId).select('-password');

        return res.status(200).json({ 
          match: true, 
          message: "It's a Match!", 
          matchedUser 
        });
      }
    }

    res.status(200).json({ match: false, message: "Swipe saved" });

  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;