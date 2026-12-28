import express from 'express';
import mongoose from 'mongoose';
import auth from '../middleware/auth.js';
import Notification from '../models/Notification.js';

const router = express.Router();
router.use(auth);
router.get('/', async (req, res) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId: req.user.id, isRead: false, seenAt: null })
    ]);
    res.json({ notifications, unreadCount });
  } catch (error) {
    console.error('Could not load notifications:', error);
    res.status(500).json({ message: 'Could not load notifications' });
  }
});
router.post('/seen', async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user.id, seenAt: null }, { $set: { seenAt: new Date() } });
    res.status(204).end();
  } catch (error) {
    console.error('Could not mark notifications seen:', error);
    res.status(500).json({ message: 'Could not update notifications' });
  }
});
router.put('/:id/read', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid notification' });
  try {
    const item = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id }, { $set: { isRead: true } }, { returnDocument: 'after' }
    );
    if (!item) return res.status(404).json({ message: 'Notification not found' });
    res.json({ message: 'Notification marked read' });
  } catch (error) {
    console.error('Could not update notification:', error);
    res.status(500).json({ message: 'Could not update notification' });
  }
});
export default router;
