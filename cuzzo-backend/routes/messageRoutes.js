import express from 'express';
import auth from '../middleware/auth.js'; // add .js
import Message from '../models/Message.js';
import User from '../models/User.js';

const router = express.Router();

// @route   GET /api/messages/chats
// @desc    Get all active chats with last message
// @access  Private
router.get('/chats', auth, async (req, res) => {
  try {
    const myId = req.user.id; // from auth middleware

    // 1. Find all messages where I am sender OR receiver
    const messages = await Message.find({
      $or: [{ sender: myId }, { receiver: myId }]
    })
    .sort({ createdAt: -1 }) // newest first
    .populate('sender', 'name profilePic')
    .populate('receiver', 'name profilePic');

    // 2. Group by the "other user" and keep only the latest message
    const chatMap = new Map();

    messages.forEach(msg => {
      const otherUser = msg.sender._id.toString() === myId 
        ? msg.receiver 
        : msg.sender;
      
      const otherUserId = otherUser._id.toString();

      // If we haven't seen this user yet, this is their latest message
      if (!chatMap.has(otherUserId)) {
        chatMap.set(otherUserId, {
          user: {
            _id: otherUser._id,
            name: otherUser.name,
            profilePic: otherUser.profilePic
          },
          lastMessage: {
            text: msg.text,
            sender: msg.sender._id
          },
          time: new Date(msg.createdAt).toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
          }),
          createdAt: msg.createdAt // for sorting
        });
      }
    });

    // 3. Convert map to array and sort by latest message
    const chats = Array.from(chatMap.values())
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(chats);

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;