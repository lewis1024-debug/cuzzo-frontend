import Swipe from '../models/Swipe.js';
import User from '../models/User.js';

export default async function resetPassedSwipes(req, res) {
  try {
    const userId = req.user.id;
    const result = await User.updateOne({ _id: userId }, { $set: { passes: [] } });
    if (!result.matchedCount) return res.status(404).json({ message: 'User not found' });
    await Swipe.deleteMany({ swiper: userId, type: 'pass' });
    return res.json({ message: 'Passed profiles reset' });
  } catch (error) {
    console.error('Failed to reset passed profiles:', error);
    return res.status(500).json({ message: 'Could not reset all passed profiles. Please try again.' });
  }
}
