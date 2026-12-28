import { randomUUID } from 'node:crypto';
import EmailQueue, { EMAIL_TYPES } from '../models/EmailQueue.js';
import EmailPreference from '../models/EmailPreference.js';
import EmailLog from '../models/EmailLog.js';
import EmailWorkerLease from '../models/EmailWorkerLease.js';
import User from '../models/User.js';
import Match from '../models/Match.js';
import { getEmailPreference, TYPE_PREFERENCE } from './emailPreferences.js';
import { sendNewMessageEmail, sendVibeMatchEmail, sendProfileViewEmail, sendNewJoinerDigestEmail } from './emailService.js';
import { distanceBetweenCoordinatesKm } from '../utils/discovery.js';
import { isProfileDiscoverable } from '../utils/profileVisibility.js';
import { getNotificationSettings } from './appSettings.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const SENDERS = {
  NEW_MESSAGE: sendNewMessageEmail,
  VIBE_MATCH: sendVibeMatchEmail,
  PROFILE_VIEW: sendProfileViewEmail,
  NEW_JOINER_DIGEST: sendNewJoinerDigestEmail
};

export function isRecentlyOnline(user, now = new Date()) {
  const lastSeen = user?.lastSeenAt ? new Date(user.lastSeenAt).getTime() : 0;
  return user?.isOnline === true || (lastSeen > 0 && lastSeen <= now.getTime() && now.getTime() - lastSeen < 5 * MINUTE);
}

function nextProfileBatch(now) {
  const hours = 6 * 60 * MINUTE;
  const lagosOffset = 60 * MINUTE;
  return new Date((Math.floor((now.getTime() + lagosOffset) / hours) + 1) * hours - lagosOffset);
}

async function recordSkipped(userId, type, reason, dedupKey, now) {
  try {
    const result = await EmailQueue.updateOne(
      { dedupKey },
      { $setOnInsert: { userId, type, status: 'skipped', error: reason, dedupKey, sendAt: now } },
      { upsert: true }
    );
    if (result?.upsertedCount) await EmailLog.create({ userId, type, status: 'skipped' });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}

export async function queueNotification(type, userId, data = {}, now = new Date()) {
  if (!EMAIL_TYPES.includes(type) || !userId) throw new Error('Invalid email notification');
  if (!(await getNotificationSettings()).notificationsEnabled) return { status: 'disabled' };
  const user = await User.findById(userId).select('email isVerified isBanned isDeactivated deletedAt isOnline lastSeenAt').lean();
  const eventKey = data.eventId ? String(data.eventId) : randomUUID();
  const dedupKey = `${type}:${userId}:${eventKey}`;
  if (!user || !user.email || !user.isVerified || user.isBanned || user.isDeactivated || user.deletedAt) {
    await recordSkipped(userId, type, 'Recipient unavailable or unverified', dedupKey, now);
    return { status: 'skipped' };
  }
  const preference = await getEmailPreference(userId);
  if (!preference || !preference[TYPE_PREFERENCE[type]]) {
    await recordSkipped(userId, type, 'Email preference disabled', dedupKey, now);
    return { status: 'skipped' };
  }
  if (['NEW_MESSAGE', 'VIBE_MATCH'].includes(type)) {
    if (isRecentlyOnline(user, now)) return { status: 'online' };
    if (await EmailQueue.exists({ dedupKey })) return { status: 'duplicate' };
    const field = type === 'NEW_MESSAGE' ? 'lastMessageQueuedAt' : 'lastVibeQueuedAt';
    const claimed = await EmailPreference.findOneAndUpdate({
      userId, [TYPE_PREFERENCE[type]]: true,
      $or: [{ [field]: null }, { [field]: { $lte: new Date(now.getTime() - 15 * MINUTE) } }]
    }, { $set: { [field]: now } }, { returnDocument: 'after' });
    if (!claimed) {
      await recordSkipped(userId, type, '15-minute limit', dedupKey, now);
      return { status: 'skipped' };
    }
  }

  const batchTime = type === 'PROFILE_VIEW' ? nextProfileBatch(now) : now;
  const key = type === 'PROFILE_VIEW' ? `${type}:${userId}:${batchTime.toISOString()}` : dedupKey;
  const safeData = type === 'NEW_MESSAGE'
    ? { senderId: data.senderId, previewText: String(data.previewText || '').slice(0, 60) }
    : type === 'VIBE_MATCH'
      ? { senderId: data.senderId, matchScore: data.matchScore }
      : type === 'NEW_JOINER_DIGEST' ? { newUserCount: data.newUserCount } : {};
  const update = {
    $setOnInsert: { userId, type, dedupKey: key, status: 'pending', sendAt: batchTime, ...(type !== 'PROFILE_VIEW' ? { data: safeData } : {}) },
    ...(type === 'PROFILE_VIEW' ? { $addToSet: { 'data.viewerIds': data.senderId } } : {})
  };
  try {
    await EmailQueue.updateOne({ dedupKey: key }, update, { upsert: true, setDefaultsOnInsert: type !== 'PROFILE_VIEW' });
  } catch (error) {
    if (error.code !== 11000) throw error;
    if (type === 'PROFILE_VIEW') await EmailQueue.updateOne({ dedupKey: key, status: 'pending' }, { $addToSet: { 'data.viewerIds': data.senderId } });
  }
  return { status: 'pending' };
}

const isBlocked = (first, second) =>
  (first.blockedUsers || []).some((id) => String(id) === String(second._id)) ||
  (second.blockedUsers || []).some((id) => String(id) === String(first._id));

export function areNearby(first, second) {
  const text = (value) => typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';
  const sameCity = text(first.country) && text(first.country) === text(second.country) &&
    text(first.location) && text(first.location) === text(second.location);
  const a = first.locationCoordinates;
  const b = second.locationCoordinates;
  const valid = [a?.latitude, a?.longitude, b?.latitude, b?.longitude].every(Number.isFinite);
  return Boolean(sameCity || (valid && distanceBetweenCoordinatesKm(a, b) <= 50));
}

export async function queueDailyJoinerDigests(now = new Date()) {
  if (!(await getNotificationSettings()).notificationsEnabled) return;
  const cutoff = new Date(now.getTime() - DAY);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const newcomers = await User.find({
    createdAt: { $gte: cutoff, $lte: now }, isVerified: true, isBanned: { $ne: true }, isDeactivated: { $ne: true }, deletedAt: null
  }).select('location country blockedUsers profilePrivacy isVerified phoneVerified isBanned isShadowBanned isDeactivated deletedAt +locationCoordinates').lean();
  const recipients = User.find({
    isVerified: true, isBanned: { $ne: true }, isDeactivated: { $ne: true }, deletedAt: null,
    lastSeenAt: { $ne: null, $lte: cutoff }
  }).select('location country blockedUsers profilePrivacy isVerified phoneVerified isBanned isShadowBanned isDeactivated deletedAt +locationCoordinates').lean().cursor();

  for await (const user of recipients) {
    const count = newcomers.filter((candidate) =>
      String(user._id) !== String(candidate._id) && !isBlocked(user, candidate) &&
      isProfileDiscoverable(candidate, user) && areNearby(user, candidate)
    ).length;
    if (count) await queueNotification('NEW_JOINER_DIGEST', user._id, { newUserCount: count, eventId: day }, now);
  }
}

async function notificationData(job, recipient) {
  if (job.type === 'NEW_JOINER_DIGEST') return job.data;
  if (job.type === 'PROFILE_VIEW') {
    const viewers = [];
    for (const id of [...(job.data?.viewerIds || [])].reverse()) {
      const viewer = await User.findById(id).select('name blockedUsers profilePrivacy isBanned isDeactivated deletedAt').lean();
      if (!viewer || viewer.isBanned || viewer.isDeactivated || viewer.deletedAt || viewer.profilePrivacy?.incognito || isBlocked(viewer, recipient)) continue;
      if (!await Match.exists({ users: { $all: [recipient._id, viewer._id] } })) continue;
      viewers.push({ id: String(viewer._id), name: viewer.name });
    }
    return viewers.length ? { viewerCount: viewers.length, viewers: viewers.slice(0, 3) } : null;
  }
  const sender = await User.findById(job.data?.senderId).select('name blockedUsers isBanned isDeactivated deletedAt').lean();
  if (!sender || sender.isBanned || sender.isDeactivated || sender.deletedAt || isBlocked(sender, recipient)) return null;
  if (!await Match.exists({ users: { $all: [recipient._id, sender._id] } })) return null;
  return { ...job.data, senderId: String(sender._id), senderName: sender.name };
}

async function processJobs(types, now, maxJobs, leaseOwner) {
  for (let i = 0; i < maxJobs; i += 1) {
    if (!(await getNotificationSettings()).notificationsEnabled) return;
    if (leaseOwner) {
      const renewed = await EmailWorkerLease.updateOne({ key: 'profile-view', owner: leaseOwner }, {
        $set: { expiresAt: new Date(Date.now() + 10 * MINUTE) }
      });
      if (!renewed.matchedCount) throw new Error('Profile email worker lease was lost');
    }
    const lockToken = randomUUID();
    const job = await EmailQueue.findOneAndUpdate({
      type: { $in: types }, status: 'pending', sendAt: { $lte: now },
      $or: [{ lockedAt: null }, { lockedAt: { $lte: new Date(now.getTime() - 10 * MINUTE) } }]
    }, { $set: { lockedAt: now, lockToken } }, { sort: { sendAt: 1, _id: 1 }, returnDocument: 'after' });
    if (!job) break;
    let filter = { _id: job._id, status: 'pending', lockToken };
    try {
      if (job.type === 'PROFILE_VIEW') {
        await EmailQueue.updateMany({
          userId: job.userId, type: 'PROFILE_VIEW', status: 'pending', sendAt: { $lte: now },
          $or: [{ lockedAt: null }, { lockedAt: { $lte: new Date(now.getTime() - 10 * MINUTE) } }]
        }, { $set: { lockedAt: now, lockToken } });
        const batch = await EmailQueue.find({ userId: job.userId, type: 'PROFILE_VIEW', status: 'pending', lockToken })
          .sort({ sendAt: 1, createdAt: 1, _id: 1 }).lean();
        job.data = { viewerIds: [...new Set(batch.flatMap((item) => (item.data?.viewerIds || []).map(String)))] };
        job.attempts = Math.max(...batch.map((item) => item.attempts || 0));
        filter = { userId: job.userId, type: 'PROFILE_VIEW', status: 'pending', lockToken };
      }
      const user = await User.findById(job.userId).select('email isVerified isBanned isDeactivated deletedAt isOnline lastSeenAt blockedUsers').lean();
      const preference = user && await getEmailPreference(job.userId);
      if (!user?.email || !user.isVerified || user.isBanned || user.isDeactivated || user.deletedAt || !preference?.[TYPE_PREFERENCE[job.type]] ||
          (['NEW_MESSAGE', 'VIBE_MATCH'].includes(job.type) && isRecentlyOnline(user, now)) ||
          (job.type === 'NEW_JOINER_DIGEST' && (!user.lastSeenAt || new Date(user.lastSeenAt).getTime() > now.getTime() - DAY))) {
        await EmailQueue.updateMany(filter, { $set: { status: 'skipped', error: 'Recipient unavailable, online, or opted out', lockedAt: null, lockToken: '' } });
        await EmailLog.create({ userId: job.userId, type: job.type, status: 'skipped' });
        continue;
      }
      const data = await notificationData(job, user);
      if (!data) {
        await EmailQueue.updateMany(filter, { $set: { status: 'skipped', error: 'Related profile is no longer available', lockedAt: null, lockToken: '' } });
        await EmailLog.create({ userId: job.userId, type: job.type, status: 'skipped' });
        continue;
      }
      if (['NEW_MESSAGE', 'VIBE_MATCH'].includes(job.type)) {
        const field = job.type === 'NEW_MESSAGE' ? 'lastMessageSentAt' : 'lastVibeSentAt';
        const reserved = await EmailPreference.findOneAndUpdate({
          userId: job.userId, [TYPE_PREFERENCE[job.type]]: true,
          $or: [{ [field]: null }, { [field]: { $lte: new Date(now.getTime() - 15 * MINUTE) } }]
        }, { $set: { [field]: now } }, { returnDocument: 'after' });
        if (!reserved) {
          await EmailQueue.updateMany(filter, { $set: { sendAt: new Date(now.getTime() + 15 * MINUTE), lockedAt: null, lockToken: '' } });
          continue;
        }
      }
      if (job.type === 'NEW_JOINER_DIGEST') {
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
        const reserved = await EmailPreference.findOneAndUpdate({
          userId: job.userId, newJoiner: true,
          $or: [{ lastJoinerSentDay: { $ne: day } }, { joinerDeliveryId: String(job._id) }]
        }, { $set: { lastJoinerSentDay: day, joinerDeliveryId: String(job._id) } }, { returnDocument: 'after' });
        if (!reserved) {
          await EmailQueue.updateMany(filter, { $set: { status: 'skipped', error: 'Daily digest already sent', lockedAt: null, lockToken: '' } });
          await EmailLog.create({ userId: job.userId, type: job.type, status: 'skipped' });
          continue;
        }
      }
      const result = await SENDERS[job.type]({ to: user.email, userId: user._id, data, idempotencyKey: `email/${job._id}` });
      await EmailLog.create({ userId: job.userId, type: job.type, status: 'sent', ...result });
      await EmailQueue.updateMany(filter, { $set: { status: 'sent', sentAt: new Date(), error: '', lockedAt: null, lockToken: '' } });
    } catch (error) {
      console.error('Email notification failed:', error);
      const attempts = (job.attempts || 0) + 1;
      await EmailQueue.updateMany(filter, {
        $set: { status: attempts >= 3 ? 'failed' : 'pending', error: String(error.message || 'Delivery failed').slice(0, 500), attempts, sendAt: new Date(Date.now() + 15 * MINUTE), lockedAt: null, lockToken: '' }
      });
      await EmailLog.create({ userId: job.userId, type: job.type, status: 'failed' });
    }
  }
}

export async function processPendingEmails(types, now = new Date(), maxJobs = 100) {
    if (!Array.isArray(types) || types.some((type) => !EMAIL_TYPES.includes(type))) throw new Error('Invalid queue types');
    if (!(await getNotificationSettings()).notificationsEnabled) return;
    const normalTypes = types.filter((type) => type !== 'PROFILE_VIEW');
    if (normalTypes.length) await processJobs(normalTypes, now, maxJobs);
    if (!types.includes('PROFILE_VIEW')) return;
    const owner = randomUUID();
    try {
      const lease = await EmailWorkerLease.findOneAndUpdate({
        key: 'profile-view', expiresAt: { $lte: now }
      }, { $set: { owner, expiresAt: new Date(now.getTime() + 10 * MINUTE) }, $setOnInsert: { key: 'profile-view' } }, {
        upsert: true, returnDocument: 'after'
      });
      if (!lease) return;
      try {
        await processJobs(['PROFILE_VIEW'], now, maxJobs, owner);
      } finally {
        await EmailWorkerLease.updateOne({ key: 'profile-view', owner }, { $set: { expiresAt: new Date(0) } });
      }
    } catch (error) {
      if (error.code !== 11000) throw error;
  }
}
