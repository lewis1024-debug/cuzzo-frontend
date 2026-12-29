import express from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import Admin from '../models/Admin.js';
import AdminLog from '../models/AdminLog.js';
import AdminSession from '../models/AdminSession.js';
import AppSettings from '../models/AppSettings.js';
import Setting from '../models/Setting.js';
import adminPackRoutes from './adminPack.js';
import User from '../models/User.js';
import Message from '../models/Message.js';
import Chat from '../models/Chat.js';
import Match from '../models/Match.js';
import Report from '../models/Report.js';
import SupportComplaint from '../models/SupportComplaint.js';
import EmailLog from '../models/EmailLog.js';
import requireAdmin from '../middleware/requireAdmin.js';
import { getAppSettings } from '../services/appSettings.js';
import { banUser, deleteUserData } from '../services/adminUsers.js';
import { createVerificationToken, sendVerificationEmail } from './auth.js';

const router = express.Router();
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const userFields = 'name email profilePic photos location country state isVerified isBanned isShadowBanned createdAt lastSeenAt';
const listUser = (user) => ({
  id: String(user._id),
  name: user.name || '',
  email: user.email || '',
  photo: user.profilePic || '',
  city: user.location || '',
  verified: user.isVerified === true,
  isBanned: user.isBanned === true,
  isShadowBanned: user.isShadowBanned === true,
  createdAt: user.createdAt || null,
  lastSeenAt: user.lastSeenAt || null
});
const pendingFilter = { $or: [{ status: { $in: ['pending', 'Pending'] } }, { status: { $exists: false } }] };
const openSupportFilter = { $or: [{ status: { $in: ['Open', 'In Progress'] } }, { status: { $exists: false } }] };
const unseenFilter = { adminSeen: { $ne: true } };
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const validId = (id) => mongoose.isValidObjectId(id);
const pageNumber = (value) => {
  const parsed = Number(value ?? 1);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100000 ? parsed : null;
};
const noteValue = (value) => typeof value === 'string' && value.trim().length <= 1000 ? value.trim() : null;
const wrap = (handler) => async (req, res) => {
  try { await handler(req, res); }
  catch (error) {
    console.error('Admin request failed:', error);
    if (!res.headersSent) res.status(500).json({ message: 'Admin request failed' });
  }
};

router.post('/login', loginLimit, wrap(async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || email.length > 254 || !password || Buffer.byteLength(password, 'utf8') > 72) return res.status(400).json({ message: 'Invalid credentials' });
  const admin = await Admin.findOne({ email }).select('+password');
  if (!admin || !await bcrypt.compare(password, admin.password)) return res.status(401).json({ message: 'Invalid credentials' });
  await AdminLog.create({ adminId: admin._id, adminEmail: admin.email, action: 'LOGIN' });
  const session = await AdminSession.create({ adminId: admin._id, expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000) });
  const token = jwt.sign({ role: 'admin', purpose: 'admin', sid: String(session._id) }, process.env.JWT_SECRET, { subject: String(admin._id), expiresIn: '12h', algorithm: 'HS256' });
  return res.json({ token, admin: { id: admin._id, name: admin.name, email: admin.email } });
}));

router.use(requireAdmin);
router.get('/notifications/counts', wrap(async (_req, res) => {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayFilter = { createdAt: { $gte: today } };
  const [pendingReports, openSupport, newUsersToday, newUsersUnread, autoFlagged, unreadReports, unreadSupport, unreadUsersToday] = await Promise.all([
    Report.countDocuments(pendingFilter),
    SupportComplaint.countDocuments(openSupportFilter),
    User.countDocuments(todayFilter),
    User.countDocuments(unseenFilter),
    Report.countDocuments({ ...pendingFilter, reason: /Auto-flagged/i }),
    Report.countDocuments({ ...pendingFilter, ...unseenFilter }),
    SupportComplaint.countDocuments({ ...openSupportFilter, ...unseenFilter }),
    User.countDocuments({ ...todayFilter, ...unseenFilter })
  ]);
  res.json({ pendingReports, openSupport, newUsersToday, newUsersUnread, autoFlagged, unreadReports, unreadSupport, unreadUsersToday });
}));

router.use(async (req, res, next) => {
  try {
    const userMatch = req.path.match(/^\/users\/([a-f\d]{24})(?:\/|$)/i);
    const turnstileEnabled = req.method === 'PUT' && req.path === '/settings/turnstile' &&
      typeof req.body?.enabled === 'boolean' ? req.body.enabled
      : req.method === 'PUT' && req.path === '/settings' && typeof req.body?.turnstileEnabled === 'boolean'
        ? req.body.turnstileEnabled
        : null;
    const turnstileNote = turnstileEnabled === null ? '' : `Cloudflare Turnstile ${turnstileEnabled ? 'ON' : 'OFF'}`;
    const note = noteValue(req.body?.note ?? req.body?.reason ?? turnstileNote) ?? '';
    await AdminLog.create({ adminId: req.admin._id, adminEmail: req.admin.email, action: `${req.method} ${req.path}`, targetUserId: userMatch?.[1] || null, note, reason: note });
    next();
  } catch (error) {
    console.error('Could not write admin audit log:', error);
    res.status(503).json({ message: 'Could not record admin action' });
  }
});

router.use(adminPackRoutes);

router.post('/notifications/mark-seen', wrap(async (req, res) => {
  const targets = {
    users: [User, {}],
    reports: [Report, pendingFilter],
    support: [SupportComplaint, openSupportFilter]
  };
  const target = Object.hasOwn(targets, req.body?.type) ? targets[req.body.type] : null;
  if (!target) return res.status(400).json({ message: 'Choose users, reports, or support' });
  const [model, filter] = target;
  const result = await model.updateMany(
    { $and: [filter, unseenFilter, { $or: [{ createdAt: { $lte: new Date() } }, { createdAt: { $exists: false } }] }] },
    { $set: { adminSeen: true } },
    { timestamps: false }
  );
  res.json({ marked: result.modifiedCount });
}));

router.get('/me', wrap(async (req, res) => res.json({ admin: req.admin })));
router.post('/logout', wrap(async (req, res) => {
  await AdminSession.deleteOne({ _id: req.adminSessionId, adminId: req.admin._id });
  res.status(204).end();
}));

router.get('/overview', wrap(async (_req, res) => {
  const now = new Date();
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const week = new Date(day.getTime() - 7 * 86400000);
  const [totalUsers, newUsersToday, newUsersThisWeek, totalMessages, totalMatches, totalReportsPending,
    usersOnlineNow, emailsSentToday, latestSignups, latestReports] = await Promise.all([
    User.countDocuments(), User.countDocuments({ createdAt: { $gte: day } }), User.countDocuments({ createdAt: { $gte: week } }),
    Message.countDocuments(), Match.countDocuments(), Report.countDocuments(pendingFilter),
    User.countDocuments({ isOnline: true, isBanned: { $ne: true }, lastSeenAt: { $gte: new Date(now.getTime() - 300000) } }),
    EmailLog.countDocuments({ status: 'sent', createdAt: { $gte: day } }),
    User.find().select(userFields).sort({ createdAt: -1 }).limit(10).lean(),
    Report.find().populate('reporter', 'name email').populate('reportedUser', 'name email').sort({ createdAt: -1 }).limit(5).lean()
  ]);
  res.json({ totalUsers, newUsersToday, newUsersThisWeek, totalMessages, totalMatches, totalReportsPending, usersOnlineNow, emailsSentToday, latestSignups: latestSignups.map(listUser), latestReports });
}));

router.get('/users', wrap(async (req, res) => {
  const page = pageNumber(req.query.page);
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = req.query.status || 'all';
  if (!page || search.length > 100 || !['all', 'verified', 'banned'].includes(status)) return res.status(400).json({ message: 'Invalid user filters' });
  const filter = {
    ...(search ? { $or: [{ name: { $regex: escapeRegex(search), $options: 'i' } }, { email: { $regex: escapeRegex(search), $options: 'i' } }] } : {}),
    ...(status === 'verified' ? { isVerified: true } : status === 'banned' ? { isBanned: true } : {})
  };
  const [users, total] = await Promise.all([
    User.find(filter).select(userFields).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).lean(),
    User.countDocuments(filter)
  ]);
  res.json({ users: users.map(listUser), total, page, pages: Math.ceil(total / 20) });
}));

router.get('/users/:id', wrap(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid user' });
  const user = await User.findById(req.params.id).select('-password -verificationToken -passwordResetToken -passwordResetExpiresAt -phoneVerification').lean();
  if (!user) return res.status(404).json({ message: 'User not found' });
  const [messagesCount, matchesCount, reports] = await Promise.all([
    Message.countDocuments({ $or: [{ sender: user._id }, { receiver: user._id }] }),
    Match.countDocuments({ users: user._id }),
    Report.find({ reportedUser: user._id }).populate('reporter', 'name email').sort({ createdAt: -1 }).lean()
  ]);
  res.json({ user, messagesCount, matchesCount, reports });
}));

router.put('/users/:id/ban', wrap(async (req, res) => {
  const reason = noteValue(req.body?.reason);
  if (!validId(req.params.id) || !reason || req.body?.confirm !== true) return res.status(400).json({ message: 'A reason and confirmation are required' });
  const user = await banUser(req.params.id, req.app.get('io'), reason);
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json({ message: 'User banned' });
}));

router.put('/users/:id/unban', wrap(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid user' });
  const user = await User.findByIdAndUpdate(req.params.id, { $set: { isBanned: false } }, { returnDocument: 'after' });
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json({ message: 'User unbanned' });
}));

router.put('/users/:id/verify', wrap(async (req, res) => {
  if (!validId(req.params.id) || typeof req.body?.verified !== 'boolean') return res.status(400).json({ message: 'A verification status is required' });
  const update = { $set: { isVerified: req.body.verified }, ...(req.body.verified ? { $unset: { verificationToken: 1 } } : {}) };
  const user = await User.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after' });
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json({ message: 'Verification updated' });
}));

router.delete('/users/:id', wrap(async (req, res) => {
  if (!validId(req.params.id) || req.body?.confirm !== true) return res.status(400).json({ message: 'Confirmation is required' });
  try {
    if (!await deleteUserData(req.params.id, req.app.get('io'))) return res.status(404).json({ message: 'User not found' });
  } catch (error) {
    console.error('Admin user deletion incomplete:', error);
    return res.status(500).json({ message: 'Deletion was incomplete; the user may remain banned. Review the account before retrying.' });
  }
  res.json({ message: 'User and associated database records deleted. Unverified uploaded files require manual cleanup.' });
}));

router.get('/reports', wrap(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status.toLowerCase() : 'all';
  if (!['all', 'pending', 'resolved', 'reviewed', 'actioned', 'dismissed'].includes(status)) return res.status(400).json({ message: 'Invalid report status' });
  const filter = status === 'pending' ? pendingFilter : status === 'actioned'
    ? { $or: [{ status: { $in: ['actioned', 'Actioned'] } }, { status: 'resolved', resolution: { $ne: 'dismiss' } }] }
    : status === 'dismissed' ? { $or: [{ status: { $in: ['dismissed', 'Dismissed'] } }, { status: 'resolved', resolution: 'dismiss' }] }
    : status === 'reviewed' ? { status: { $in: ['reviewed', 'Reviewed'] } } : status === 'all' ? {} : { status };
  const reports = await Report.find(filter).populate('reporter', 'name email profilePic').populate('reportedUser', 'name email profilePic photos bio aboutMe').sort({ createdAt: -1 }).lean();
  res.json({ reports });
}));

router.put('/reports/:id/resolve', wrap(async (req, res) => {
  const { action, contentType, photoUrl } = req.body || {};
  const note = noteValue(req.body?.note ?? '');
  if (!validId(req.params.id) || !['ban_user', 'delete_content', 'dismiss'].includes(action) || note === null ||
      (action !== 'dismiss' && req.body?.confirm !== true) || (action === 'ban_user' && !note)) {
    return res.status(400).json({ message: 'Choose a valid action and provide required confirmation and note' });
  }
  if (action === 'delete_content' && (!['bio', 'aboutMe', 'photo'].includes(contentType) ||
      (contentType === 'photo' && (typeof photoUrl !== 'string' || !photoUrl || photoUrl.length > 2048)))) {
    return res.status(400).json({ message: 'Choose the exact profile content to remove' });
  }
  const lock = randomUUID();
  const report = await Report.findOneAndUpdate({
    _id: req.params.id, ...pendingFilter,
    $and: [{ $or: [{ resolutionLock: '' }, { resolutionLock: { $exists: false } }, { resolutionLockAt: { $lte: new Date(Date.now() - 600000) } }] }]
  }, { $set: { resolutionLock: lock, resolutionLockAt: new Date() } }, { returnDocument: 'after' });
  if (!report) return res.status(409).json({ message: 'Report is unavailable or already resolved' });
  try {
    await AdminLog.create({ adminId: req.admin._id, adminEmail: req.admin.email, action: `RESOLVE_${action.toUpperCase()}`, targetUserId: report.reportedUser, note, reason: note });
    if (action === 'ban_user') {
      if (!await banUser(report.reportedUser, req.app.get('io'), note)) throw new Error('Reported user no longer exists');
      await Promise.all([
        Message.deleteMany({ sender: report.reportedUser }),
        Message.updateMany({ 'replyTo.senderId': String(report.reportedUser) }, { $unset: { replyTo: 1 } }),
        Chat.updateMany({ lastMessageSender: report.reportedUser }, { $set: { lastMessage: '', lastMessageSender: null } })
      ]);
    } else if (action === 'delete_content') {
      const user = await User.findById(report.reportedUser).select('bio aboutMe photos profilePic');
      if (!user) throw new Error('Reported user no longer exists');
      if (contentType === 'photo') {
        if (user.profilePic !== photoUrl && !(user.photos || []).includes(photoUrl)) return res.status(400).json({ message: 'Photo is not on this profile' });
        user.photos = (user.photos || []).filter((url) => url !== photoUrl);
        if (user.profilePic === photoUrl) user.profilePic = '';
      } else {
        user[contentType] = '';
      }
      await user.save();
    }
    const result = await Report.updateOne({ _id: report._id, resolutionLock: lock }, {
      $set: { status: 'resolved', resolution: action, resolutionNote: note, resolvedAt: new Date(), resolutionLock: '', resolutionLockAt: null }
    });
    if (!result.matchedCount) throw new Error('Report resolution lock was lost');
    res.json({ message: 'Report resolved' });
  } catch (error) {
    console.error('Admin report resolution incomplete:', error);
    return res.status(500).json({ message: 'Resolution was incomplete; review the reported account before retrying.' });
  } finally {
    await Report.updateOne({ _id: report._id, resolutionLock: lock }, { $set: { resolutionLock: '', resolutionLockAt: null } });
  }
}));

router.get('/email-logs', wrap(async (req, res) => {
  const page = pageNumber(req.query.page);
  if (!page) return res.status(400).json({ message: 'Invalid page' });
  const [logs, total] = await Promise.all([
    EmailLog.find().populate('userId', 'email').sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20).lean(),
    EmailLog.countDocuments()
  ]);
  res.json({ logs: logs.map((log) => ({ ...log, to: log.userId?.email || '' })), total, page, pages: Math.ceil(total / 20) });
}));

router.post('/email-logs/:id/resend', wrap(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid email log' });
  const log = await EmailLog.findById(req.params.id).lean();
  if (!log || log.type !== 'VERIFICATION' || log.status !== 'failed') return res.status(400).json({ message: 'Only failed verification emails can be resent' });
  const user = await User.findById(log.userId);
  if (!user || user.isVerified || user.isBanned) return res.status(400).json({ message: 'This account cannot receive a verification email' });
  const { token, hashedToken } = createVerificationToken();
  user.verificationToken = hashedToken;
  await user.save();
  await sendVerificationEmail(user, token);
  res.json({ message: 'Verification email sent' });
}));

router.get('/settings', wrap(async (_req, res) => res.json(await getAppSettings())));
router.put('/settings/turnstile', wrap(async (req, res) => {
  if (typeof req.body?.enabled !== 'boolean' ||
      Object.keys(req.body || {}).some((key) => key !== 'enabled')) {
    return res.status(400).json({ message: 'Invalid Turnstile setting' });
  }
  await AppSettings.findByIdAndUpdate('global', {
    $set: { turnstileEnabled: req.body.enabled }
  }, { upsert: true, runValidators: true });
  res.json({ turnstileEnabled: req.body.enabled });
}));
router.put('/settings', wrap(async (req, res) => {
  const { signupsEnabled, turnstileEnabled, notificationsEnabled, allowLoginAlerts, maintenanceMode, maintenanceMessage, announcementText, announcementEnabled, announcementType } = req.body || {};
  const allowedKeys = ['signupsEnabled', 'turnstileEnabled', 'notificationsEnabled', 'allowLoginAlerts', 'maintenanceMode', 'maintenanceMessage', 'announcementText', 'announcementEnabled', 'announcementType'];
  if (typeof signupsEnabled !== 'boolean' || typeof notificationsEnabled !== 'boolean' ||
      (turnstileEnabled !== undefined && typeof turnstileEnabled !== 'boolean') ||
      (allowLoginAlerts !== undefined && typeof allowLoginAlerts !== 'boolean') ||
      (maintenanceMode !== undefined && typeof maintenanceMode !== 'boolean') ||
      (maintenanceMessage !== undefined && (typeof maintenanceMessage !== 'string' || maintenanceMessage.length > 500)) ||
      (announcementText !== undefined && (typeof announcementText !== 'string' || announcementText.length > 500)) ||
      (announcementEnabled !== undefined && typeof announcementEnabled !== 'boolean') ||
      (announcementType !== undefined && !['info', 'warning', 'success'].includes(announcementType)) ||
      Object.keys(req.body || {}).some((key) => !allowedKeys.includes(key))) {
    return res.status(400).json({ message: 'Invalid settings' });
  }
  await AppSettings.findByIdAndUpdate('global', {
    $set: {
      notificationsEnabled,
      ...(turnstileEnabled !== undefined ? { turnstileEnabled } : {}),
      ...(allowLoginAlerts !== undefined ? { allowLoginAlerts } : {}),
      ...(maintenanceMode !== undefined ? { maintenanceMode } : {}),
      ...(maintenanceMessage !== undefined ? { maintenanceMessage } : {}),
      ...(announcementText !== undefined ? { announcementText } : {}),
      ...(announcementEnabled !== undefined ? { announcementEnabled } : {}),
      ...(announcementType !== undefined ? { announcementType } : {})
    }
  }, { upsert: true, runValidators: true });
  if (maintenanceMode === true) req.app.get('io')?.disconnectSockets?.(true);
  try {
    await Setting.findOneAndUpdate({ key: 'signupsEnabled' }, { $set: { value: signupsEnabled } }, { upsert: true, runValidators: true });
  } catch (error) {
    console.error('Could not update signup setting:', error);
    return res.status(500).json({ message: 'Signup setting could not be saved; other settings may have changed. Reload settings before retrying.' });
  }
  res.json(await getAppSettings());
}));

export default router;
