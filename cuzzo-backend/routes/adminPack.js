import express from 'express';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import User from '../models/User.js';
import Swipe from '../models/Swipe.js';
import Match from '../models/Match.js';
import Message from '../models/Message.js';
import Report from '../models/Report.js';
import AdminLog from '../models/AdminLog.js';
import SupportComplaint from '../models/SupportComplaint.js';
import BlockedWord from '../models/BlockedWord.js';
import Notification from '../models/Notification.js';
import Broadcast from '../models/Broadcast.js';
import LoginActivity from '../models/LoginActivity.js';
import { banUser } from '../services/adminUsers.js';
import { sendEmailViaResend } from '../utils/email.js';

const router = express.Router();
const validId = (id) => mongoose.isValidObjectId(id);
const text = (value, limit) => typeof value === 'string' && value.trim().length <= limit ? value.trim() : null;
const wrap = (handler) => async (req, res) => {
  try { await handler(req, res); }
  catch (error) {
    console.error('Admin pack request failed:', error);
    if (!res.headersSent) res.status(500).json({ message: 'Could not complete admin action' });
  }
};

router.post(['/users/:id/ban', '/users/:id/unban', '/users/:id/shadowban', '/users/:id/unshadowban', '/users/:id/verify', '/users/:id/unverify'], wrap(async (req, res) => {
  const { id } = req.params;
  const action = req.path.split('/').at(-1);
  const reason = text(req.body?.reason ?? '', 1000);
  if (!validId(id) || reason === null || (action === 'ban' && !reason)) return res.status(400).json({ message: 'A valid user and ban reason are required' });
  let user;
  if (action === 'ban') user = await banUser(id, req.app.get('io'), reason);
  else {
    const update = action === 'unban' ? { isBanned: false, banReason: '' }
      : action === 'shadowban' || action === 'unshadowban' ? { isShadowBanned: action === 'shadowban' }
        : { isVerified: action === 'verify' };
    user = await User.findByIdAndUpdate(id, { $set: update, ...(action === 'verify' ? { $unset: { verificationToken: 1 } } : {}) }, { returnDocument: 'after' });
  }
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json({ message: 'User updated' });
}));

async function removeProfileContent(id, contentType, photoUrl) {
  const user = await User.findById(id).select('bio aboutMe photos profilePic');
  if (!user) return 'User not found';
  if (contentType === 'photo') {
    if (typeof photoUrl !== 'string' || (user.profilePic !== photoUrl && !(user.photos || []).includes(photoUrl))) return 'Photo is not on this profile';
    user.photos = (user.photos || []).filter((url) => url !== photoUrl);
    if (user.profilePic === photoUrl) user.profilePic = '';
  } else if (['bio', 'aboutMe'].includes(contentType)) user[contentType] = '';
  else return 'Choose the exact profile content to remove';
  await user.save();
  return null;
}

router.post('/users/:id/content', wrap(async (req, res) => {
  if (!validId(req.params.id) || req.body?.confirm !== true) return res.status(400).json({ message: 'Confirmation is required' });
  const error = await removeProfileContent(req.params.id, req.body.contentType, req.body.photoUrl);
  if (error) return res.status(400).json({ message: error });
  res.json({ message: 'Profile content removed; uploaded files may require manual cleanup' });
}));

router.post('/reports/:id/review', wrap(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid report' });
  const report = await Report.findOneAndUpdate({ _id: req.params.id, $or: [{ status: { $in: ['pending', 'Pending'] } }, { status: { $exists: false } }] }, { $set: { status: 'Reviewed' } }, { returnDocument: 'after' });
  if (!report) return res.status(409).json({ message: 'Report is unavailable' });
  res.json({ message: 'Report reviewed' });
}));

router.post('/reports/:id/action', wrap(async (req, res) => {
  const { action, contentType, photoUrl } = req.body || {};
  const note = text(req.body?.note ?? '', 1000);
  if (!validId(req.params.id) || !['warn', 'delete_content', 'ban', 'dismiss'].includes(action) || note === null ||
      (action === 'ban' && !note)) return res.status(400).json({ message: 'Choose a valid action and note' });
  if (action === 'delete_content' && (!['bio', 'aboutMe', 'photo'].includes(contentType) || (contentType === 'photo' && !photoUrl))) {
    return res.status(400).json({ message: 'Choose the exact profile content to remove' });
  }
  const lock = randomUUID();
  const report = await Report.findOneAndUpdate({
    _id: req.params.id,
    $and: [
      { $or: [{ status: { $in: ['pending', 'reviewed', 'Pending', 'Reviewed'] } }, { status: { $exists: false } }] },
      { $or: [{ resolutionLock: '' }, { resolutionLock: { $exists: false } }, { resolutionLockAt: { $lte: new Date(Date.now() - 600000) } }] }
    ]
  }, { $set: { resolutionLock: lock, resolutionLockAt: new Date() } }, { returnDocument: 'after' });
  if (!report) return res.status(409).json({ message: 'Report is unavailable or already resolved' });
  try {
    await AdminLog.create({ adminId: req.admin._id, adminEmail: req.admin.email, action: `REPORT_${action.toUpperCase()}`, targetUserId: report.reportedUser, note, reason: note });
    if (action === 'warn') {
      if (!await User.exists({ _id: report.reportedUser })) throw new Error('Reported user no longer exists');
      await User.updateOne({ _id: report.reportedUser, warnedReports: { $ne: report._id } }, { $inc: { warningCount: 1 }, $addToSet: { warnedReports: report._id } });
      await Notification.updateOne({ eventKey: `report-warning:${report._id}` }, {
        $setOnInsert: { userId: report.reportedUser, title: 'Profile notice', message: 'Your profile was flagged', eventKey: `report-warning:${report._id}` }
      }, { upsert: true });
    } else if (action === 'ban') {
      if (!await banUser(report.reportedUser, req.app.get('io'), note)) throw new Error('Reported user no longer exists');
    } else if (action === 'delete_content') {
      const error = await removeProfileContent(report.reportedUser, contentType, photoUrl);
      if (error) return res.status(400).json({ message: error });
    }
    const result = await Report.updateOne({ _id: report._id, resolutionLock: lock }, {
      $set: { status: action === 'dismiss' ? 'Dismissed' : 'Actioned', resolution: action, adminNote: note, resolutionNote: note, resolvedAt: new Date(), resolutionLock: '', resolutionLockAt: null }
    });
    if (!result.matchedCount) throw new Error('Report resolution lock was lost');
    res.json({ message: 'Report action completed' });
  } catch (error) {
    console.error('Report action incomplete:', error);
    res.status(500).json({ message: 'Action was incomplete; review the report before retrying.' });
  } finally {
    await Report.updateOne({ _id: report._id, resolutionLock: lock }, { $set: { resolutionLock: '', resolutionLockAt: null } });
  }
}));

router.get('/support', wrap(async (req, res) => {
  const status = req.query.status || 'Open';
  if (!['Open', 'In Progress', 'Resolved', 'all'].includes(status)) return res.status(400).json({ message: 'Invalid ticket status' });
  const filter = status === 'Open' ? { $or: [{ status: 'Open' }, { status: { $exists: false } }] } : status === 'all' ? {} : { status };
  const tickets = await SupportComplaint.find(filter).populate('userId', 'name email').sort({ createdAt: -1 }).limit(200).lean();
  res.json({ tickets });
}));
router.post('/support/:id/reply', wrap(async (req, res) => {
  const reply = text(req.body?.reply, 2000);
  if (!validId(req.params.id) || !reply) return res.status(400).json({ message: 'A reply is required' });
  const ticket = await SupportComplaint.findById(req.params.id);
  if (!ticket) return res.status(404).json({ message: 'Ticket not found' });
  if (ticket.userId && await User.exists({ _id: ticket.userId })) {
    await Notification.create({ userId: ticket.userId, title: 'Cuzzo support replied', message: reply });
  } else if (ticket.email) {
    await sendEmailViaResend({ to: ticket.email, subject: 'Cuzzo support replied', text: reply });
  } else return res.status(400).json({ message: 'This ticket has no verified account or reply email' });
  ticket.adminReply = reply;
  ticket.repliedAt = new Date();
  ticket.status = 'In Progress';
  await ticket.save();
  res.json({ message: 'Reply sent', ticket });
}));
router.post('/support/:id/resolve', wrap(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid ticket' });
  const ticket = await SupportComplaint.findByIdAndUpdate(req.params.id, { $set: { status: 'Resolved' } }, { returnDocument: 'after' });
  if (!ticket) return res.status(404).json({ message: 'Ticket not found' });
  res.json({ message: 'Ticket resolved' });
}));

router.get('/blocked-words', wrap(async (_req, res) => res.json({ words: await BlockedWord.find().sort({ createdAt: -1 }).lean() })));
router.post('/blocked-words', wrap(async (req, res) => {
  const word = text(req.body?.word, 80)?.toLowerCase();
  if (!word) return res.status(400).json({ message: 'Enter a blocked word' });
  try { res.status(201).json({ word: await BlockedWord.create({ word }) }); }
  catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Word already exists' });
    throw error;
  }
}));
router.delete('/blocked-words/:id', wrap(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid word' });
  if (!await BlockedWord.findByIdAndDelete(req.params.id)) return res.status(404).json({ message: 'Word not found' });
  res.json({ message: 'Word removed' });
}));
router.get('/audit-logs', wrap(async (_req, res) => res.json({ logs: await AdminLog.find().populate('adminId', 'email').sort({ createdAt: -1 }).limit(100).lean() })));

const dailyCounts = (model, start, end) => model.aggregate([
  { $match: { createdAt: { $gte: start, $lt: end } } },
  { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } }
]);
router.get('/analytics', wrap(async (req, res) => {
  const range = req.query.range || '7d';
  if (!['7d', '30d'].includes(range)) return res.status(400).json({ message: 'Choose 7d or 30d' });
  const days = range === '7d' ? 7 : 30;
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(today.getTime() - (days - 1) * 86400000);
  const end = new Date(today.getTime() + 86400000);
  const [signupRows, matchRows, messageRows, swipeRows, activityRows, totalUsers] = await Promise.all([
    dailyCounts(User, start, end), dailyCounts(Match, start, end), dailyCounts(Message, start, end), dailyCounts(Swipe, start, end),
    LoginActivity.aggregate([
      { $match: { day: { $gte: start, $lt: end } } },
      { $lookup: { from: LoginActivity.collection.name, let: { user: '$userId', nextDay: { $add: ['$day', 86400000] } }, pipeline: [
        { $match: { $expr: { $and: [{ $eq: ['$userId', '$$user'] }, { $eq: ['$day', '$$nextDay'] }] } } }, { $limit: 1 }
      ], as: 'next' } },
      { $group: { _id: '$day', count: { $sum: 1 }, returned: { $sum: { $cond: [{ $gt: [{ $size: '$next' }, 0] }, 1, 0] } } } }
    ]),
    User.countDocuments()
  ]);
  const map = (rows) => new Map(rows.map((row) => [typeof row._id === 'string' ? row._id : row._id.toISOString().slice(0, 10), row]));
  const sets = [signupRows, matchRows, messageRows, swipeRows, activityRows].map(map);
  const daily = Array.from({ length: days }, (_, i) => {
    const date = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
    const activity = sets[4].get(date);
    return { date, signups: sets[0].get(date)?.count || 0, matches: sets[1].get(date)?.count || 0,
      messages: sets[2].get(date)?.count || 0, swipes: sets[3].get(date)?.count || 0,
      activeUsers: activity?.count || 0, retention: i === days - 1 || !activity?.count ? null : Math.round(100 * activity.returned / activity.count) };
  });
  const last = daily.at(-1);
  res.json({ range, timezone: 'UTC', daily, totalUsers, activeToday: last.activeUsers, matchesToday: last.matches, messagesToday: last.messages });
}));

router.get('/broadcast/audience', wrap(async (_req, res) => res.json({ count: await User.countDocuments({ isBanned: { $ne: true } }) })));
router.get('/broadcast', wrap(async (_req, res) => res.json({ broadcasts: await Broadcast.find().sort({ createdAt: -1 }).limit(10).lean() })));
router.post('/broadcast', wrap(async (req, res) => {
  const title = text(req.body?.title, 120);
  const message = text(req.body?.message, 2000);
  const target = req.body?.target;
  if (!title || !message || (target !== 'all' && !validId(target))) return res.status(400).json({ message: 'Provide a title, message and valid audience' });
  const filter = { isBanned: { $ne: true }, ...(target === 'all' ? {} : { _id: target }) };
  if (target !== 'all' && !await User.exists(filter)) return res.status(404).json({ message: 'Eligible user not found' });
  const broadcast = await Broadcast.create({ adminId: req.admin._id, title, message, target });
  let count = 0;
  try {
    let batch = [];
    for await (const user of User.find(filter).select('_id').lean().cursor()) {
      batch.push({ userId: user._id, title, message });
      if (batch.length === 500) { await Notification.insertMany(batch); count += batch.length; batch = []; }
    }
    if (batch.length) { await Notification.insertMany(batch); count += batch.length; }
    broadcast.status = 'sent'; broadcast.recipients = count; await broadcast.save();
  } catch (error) {
    console.error('Broadcast incomplete:', error);
    broadcast.status = 'failed'; broadcast.recipients = count; await broadcast.save();
    return res.status(500).json({ message: 'Broadcast was incomplete; check history before retrying.' });
  }
  res.json({ message: 'Broadcast sent', recipients: count });
}));
router.post('/broadcast/warn', wrap(async (req, res) => {
  const message = text(req.body?.message, 2000);
  if (!validId(req.body?.userId) || !message) return res.status(400).json({ message: 'Provide a user and message' });
  if (!await User.exists({ _id: req.body.userId })) return res.status(404).json({ message: 'User not found' });
  await Notification.create({ userId: req.body.userId, title: 'Cuzzo notice', message });
  await AdminLog.create({ adminId: req.admin._id, adminEmail: req.admin.email, action: 'SEND_WARNING', targetUserId: req.body.userId });
  res.json({ message: 'Warning sent' });
}));

export default router;
