import express from 'express';
import { rateLimit } from 'express-rate-limit';
import SupportComplaint from '../models/SupportComplaint.js';
import { sendEmailViaResend } from '../utils/email.js';
import { authenticateSession } from '../utils/authSession.js';
import User from '../models/User.js';

const router = express.Router();
const categories = ['App issue', 'Challenge I’m facing', 'Suggestion', 'Other'];

const complaintRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many feedback submissions. Please try again later.' }
});

router.post('/complaints', complaintRateLimit, async (req, res) => {
  try {
    const { category, message, email = '', requestType = 'feedback' } = req.body || {};
    const trimmedMessage = typeof message === 'string' ? message.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : null;

    if (!['feedback', 'human_support'].includes(requestType)) {
      return res.status(400).json({ message: 'Choose a valid request type' });
    }
    if (!categories.includes(category)) {
      return res.status(400).json({ message: 'Choose a valid feedback category' });
    }
    if (trimmedMessage.length < 10 || trimmedMessage.length > 2000) {
      return res.status(400).json({ message: 'Your message must be between 10 and 2000 characters' });
    }
    if (
      normalizedEmail === null ||
      normalizedEmail.length > 254 ||
      (requestType === 'human_support' && !normalizedEmail) ||
      (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
    ) {
      return res.status(400).json({ message: 'Enter a valid email address or leave it blank' });
    }

    let userId = null;
    const authorization = req.header('Authorization');
    if (authorization) {
      const session = authorization.startsWith('Bearer ') && await authenticateSession(authorization.slice(7));
      if (!session || !await User.exists({ _id: session.user.id, isBanned: { $ne: true } })) {
        return res.status(401).json({ message: 'Invalid session' });
      }
      userId = session.user.id;
    }
    await SupportComplaint.create({
      category,
      requestType,
      message: trimmedMessage,
      email: normalizedEmail,
      userId
    });
    if (requestType === 'human_support') {
      try {
        await sendEmailViaResend({
          to: 'support@cuzzo.com.ng',
          replyTo: normalizedEmail,
          subject: `Cuzzo support request: ${category}`,
          text: `Category: ${category}\nReply to: ${normalizedEmail}\n\n${trimmedMessage}`
        });
      } catch (error) {
        console.error('Failed to email support request:', error);
        return res.status(502).json({ message: 'Your request was saved, but could not be emailed. Please try again or email support@cuzzo.com.ng directly.' });
      }
    }
    res.status(201).json({ message: 'Feedback sent to Cuzzo' });
  } catch (error) {
    console.error('Failed to save support complaint:', error);
    res.status(500).json({ message: 'Could not send your feedback' });
  }
});

export default router;
