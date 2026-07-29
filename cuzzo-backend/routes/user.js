import express from 'express';
import authMiddleware from '../middleware/auth.js';
import User from '../models/User.js';

const router = express.Router();

// GET /api/users - GET PROFILES TO SWIPE
router.get('/', authMiddleware, async (req, res) => {
  try {
    const me = await User.findById(req.user.id);
    if (!me) {
      return res.status(404).json({ error: 'User not found' });
    }

    const excludedIds = [me._id, ...me.likes, ...me.passes, ...me.matches];
    const users = await User.find({ _id: { $nin: excludedIds } }).select('-password');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// RESET SWIPES - FOR TESTING
router.post('/reset-swipes', authMiddleware, async (req, res) => {
  try {
    const myId = req.user.id;

    await User.updateMany(
      {},
      { $pull: { likes: myId, passes: myId } }
    );

    await User.findByIdAndUpdate(myId, {
      likes: [],
      passes: [],
      matches: []
    });

    res.json({ message: 'Swipes reset successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET MATCHES - people we both liked each other
router.get('/matches', authMiddleware, async (req, res) => {
  try {
    const myId = req.user.id;
    const me = await User.findById(myId);

    // Find people who I liked AND they liked me back
    const matches = await User.find({
      _id: { $in: me.likes },
      likes: myId
    }).select('-password -email');

    res.json(matches);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users/:targetId - LIKE OR PASS
router.post('/:targetId', authMiddleware, async (req, res) => {
  try {
    const myId = req.user.id;
    const { action } = req.body;
    const targetId = req.params.targetId;

    const me = await User.findById(myId);
    const target = await User.findById(targetId);

    if (!me || !target) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (action === 'like') {
      // Add to my likes if not already there
      if (!me.likes.includes(targetId)) me.likes.push(targetId);

      // CHECK IF IT'S A MATCH
      if (target.likes.includes(myId)) {
        // Add to matches for both people
        if (!me.matches.includes(targetId)) me.matches.push(targetId);
        if (!target.matches.includes(myId)) target.matches.push(myId);
        
        await target.save();
        await me.save();
        
        // NOTE: We send the whole target object, not just name
        return res.json({ match: true, with: target });
      }
    }

    if (action === 'pass') {
      if (!me.passes.includes(targetId)) me.passes.push(targetId);
    }

    await me.save();
    res.json({ match: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;