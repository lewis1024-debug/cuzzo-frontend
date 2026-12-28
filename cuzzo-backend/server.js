import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import { open, rename, unlink } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';

import User from './models/User.js';
import Swipe from './models/Swipe.js';
import Match from './models/Match.js';
import Chat from './models/Chat.js';
import Message from './models/Message.js';
import Report from './models/Report.js';
import EmailNotification from './models/EmailNotification.js';
import EmailPreference from './models/EmailPreference.js';
import EmailQueue from './models/EmailQueue.js';
import EmailLog from './models/EmailLog.js';
import EmailWorkerLease from './models/EmailWorkerLease.js';
import Notification from './models/Notification.js';
import LoginActivity from './models/LoginActivity.js';
import SupportComplaint from './models/SupportComplaint.js';
import { DISCOVER_INTERESTS } from './constants/discoverOptions.js';
import { countSharedInterests, distanceBetweenCoordinatesKm, hasProfilePhoto } from './utils/discovery.js';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import uploadRoutes from './routes/upload.js';
import moderationRoutes from './routes/moderation.js';
import supportRoutes from './routes/support.js';
import deactivationRoutes from './deactivation/routes.js';
import matchNotificationRoutes, { isNewMatchForUser } from './routes/matchNotifications.js';
import phoneVerificationRoutes from './phoneVerification/routes.js';
import usernameRoutes from './usernames/routes.js';
import profileViewRoutes from './routes/profileViews.js';
import emailPreferencesRoutes from './routes/emailPreferences.js';
import adminRoutes from './routes/admin.js';
import resetPassedSwipes from './routes/resetSwipes.js';
import notificationRoutes from './routes/notifications.js';
import presenceRoutes from './routes/presence.js';
import { expireStalePresence, markOffline, markOnline, presenceOf } from './utils/presence.js';
import { createMatchAlerts, createMessageAlert, readMessageAlert } from './services/alerts.js';
import authMiddleware from './middleware/auth.js';
import { authenticateSession } from './utils/authSession.js';
import { seedAdmin } from './scripts/seedAdmin.js';
import { seedSignupSetting } from './services/appSettings.js';
import { processPendingEmails, queueNotification } from './services/notificationQueue.js';
import { startEmailWorker } from './jobs/emailWorker.js';
import { calculateVibeScore } from './utils/vibeScore.js';
import { flagBlockedContent } from './services/contentSafety.js';
import upload from './middleware/upload.js';
import chatDocumentRoutes from './routes/chatDocuments.js';
import ChatDocument from './models/ChatDocument.js';
import viewOnceUpload from './middleware/viewOnceUpload.js';
import {
  cleanupOldViewOnceUploads,
  deleteViewOnceAsset,
  ensureViewOnceDirectory,
  getViewOnceAssetPath,
  isValidViewOnceAssetId,
  VIEW_ONCE_MAX_AGE_MS
} from './utils/viewOnceMedia.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsPath = path.join(__dirname, 'uploads');

dotenv.config({ path: path.join(__dirname, '.env') });
const app = express();
const healthHeaders = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' };
const health = (req, res) => {
  res.set(healthHeaders).json({ ok: true, status: 'awake', time: new Date().toISOString() });
};
const healthHead = (req, res) => res.set({
  ...healthHeaders,
  'Content-Type': 'application/json; charset=utf-8'
}).status(200).end();
app.head('/api/health', healthHead);
app.head('/health', healthHead);
app.get('/api/health', health);
app.get('/health', health);
app.set('trust proxy', 1);
app.use(cors());
const PUBLIC_PROFILE_FIELDS = 'name username age location country state bio aboutMe gender lookingFor profilePic photos interests isVerified phoneVerified isOnline lastSeenAt preferences.showOnlineStatus height relationshipStatus job education religion languages smoking drinking seekingIntent promptAnswers';
const PUBLIC_PROFILE_FIELDS_WITH_PRIVACY = `${PUBLIC_PROFILE_FIELDS} profilePrivacy`;
const DISCOVER_PROFILE_FIELDS = `${PUBLIC_PROFILE_FIELDS} createdAt profilePrivacy`;
const PORT = Number(process.env.PORT) || 5000;

const serializePublicProfile = (user) => {
  const { profilePrivacy, ...profile } = user.toObject();
  if (profilePrivacy?.showCity === false) {
    delete profile.location;
    delete profile.state;
  }
  return { ...profile, ...presenceOf(profile) };
};

const markConversationMessagesRead = (myId, otherId, roomId) => Message.updateMany(
  { room: roomId, sender: otherId, receiver: myId, isRead: false },
  { $set: { isRead: true, isDelivered: true } }
);

const hasConversationAccess = async (userId, otherUserId) => {
  if (
    typeof userId !== 'string' ||
    typeof otherUserId !== 'string' ||
    !mongoose.Types.ObjectId.isValid(userId) ||
    !mongoose.Types.ObjectId.isValid(otherUserId) ||
    userId === otherUserId
  ) {
    return false;
  }

  const [match, block, activeUsers] = await Promise.all([
    Match.exists({ users: { $all: [userId, otherUserId] } }),
    User.exists({
      $or: [
        { _id: userId, blockedUsers: otherUserId },
        { _id: otherUserId, blockedUsers: userId }
      ]
    }),
    User.countDocuments({ _id: { $in: [userId, otherUserId] }, isBanned: { $ne: true } })
  ]);
  return Boolean(match) && !block && activeUsers === 2;
};

const isChatDeletedForUser = async (userId, otherUserId) => Boolean(await Chat.exists({
  participants: { $all: [userId, otherUserId] },
  deletedFor: userId
}));

const getConversationRoomId = (userId, otherUserId) => [userId, otherUserId].sort().join('_');
const ALLOWED_MESSAGE_REACTIONS = new Set(['❤️', '😂', '😮', '😢', '😡', '👍', '🔥']);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const countryAliases = {
  'United States': ['United States of America', 'USA', 'US'],
  'United Kingdom': ['UK', 'Britain', 'Great Britain'],
  'United Arab Emirates': ['UAE'],
  'Côte d’Ivoire': ["Cote d'Ivoire", 'Ivory Coast'],
  Czechia: ['Czech Republic']
};

const ensureConversation = async (userId, otherUserId) => {
  const participants = [userId, otherUserId];
  const roomId = getConversationRoomId(userId, otherUserId);
  const keyedChat = await Chat.findOne({ participantKey: roomId });
  if (keyedChat) {
    await Chat.updateOne(
      { _id: keyedChat._id },
      { $addToSet: { participants: { $each: participants } } }
    );
    return Chat.findById(keyedChat._id);
  }

  const existingChat = await Chat.findOne({ participants: { $all: participants } });
  if (existingChat) {
    try {
      await Chat.updateOne({ _id: existingChat._id }, { $set: { participantKey: roomId } });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const concurrentChat = await Chat.findOne({ participantKey: roomId });
      if (concurrentChat) return concurrentChat;
      throw error;
    }
    return Chat.findById(existingChat._id);
  }

  if (await Message.exists({ room: roomId })) {
    const partialChat = await Chat.findOne({
      participants: { $in: participants, $size: 1 }
    });
    if (partialChat) {
      try {
        await Chat.updateOne(
          { _id: partialChat._id },
          {
            $addToSet: { participants: { $each: participants } },
            $set: { participantKey: roomId }
          }
        );
      } catch (error) {
        if (error?.code !== 11000) throw error;
        const concurrentChat = await Chat.findOne({ participantKey: roomId });
        if (concurrentChat) return concurrentChat;
        throw error;
      }
      return Chat.findById(partialChat._id);
    }
  }

  try {
    return await Chat.findOneAndUpdate(
      { participantKey: roomId },
      { $setOnInsert: { participants, participantKey: roomId } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const concurrentChat = await Chat.findOne({ participantKey: roomId });
    if (concurrentChat) return concurrentChat;
    throw error;
  }
};

const getBlockedUserIds = async (userId) => {
  const [user, blockers] = await Promise.all([
    User.findById(userId).select('blockedUsers').lean(),
    User.find({ blockedUsers: userId }).select('_id').lean()
  ]);
  return new Set([
    ...(user?.blockedUsers || []).map((id) => id.toString()),
    ...blockers.map((blocker) => blocker._id.toString())
  ]);
};

// 1. MIDDLEWARE
app.use(express.json());
// Documents uploaded before they became private must not be served statically.
app.use('/uploads', (req, res, next) => {
  try {
    const segments = decodeURIComponent(req.path).split(/[\\/]+/);
    if (segments.some((segment) => segment.toLowerCase() === 'chat-documents')) return res.sendStatus(404);
    next();
  } catch {
    res.sendStatus(400);
  }
}, express.static(uploadsPath));

// 2. AUTH MIDDLEWARE
const verifyToken = authMiddleware;

// 3. ROUTES

// AUTH
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api', moderationRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/users', deactivationRoutes);
app.use('/api/users', presenceRoutes);
app.use('/api/matches', matchNotificationRoutes);
app.use('/api/phone-verification', phoneVerificationRoutes);
app.use('/api/usernames', usernameRoutes);
app.use('/api/chats', chatDocumentRoutes({ hasConversationAccess, isChatDeletedForUser }));
app.use('/api/profile-views', profileViewRoutes);
app.use('/api/profile', profileViewRoutes);
app.use('/api/email-preferences', emailPreferencesRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);

app.delete('/api/users/me', verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId).select('profilePic photos');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const localPhotoPaths = new Set();
    for (const photoUrl of [user.profilePic, ...user.photos]) {
      if (typeof photoUrl !== 'string') continue;

      let photoPath;
      try {
        photoPath = new URL(photoUrl, 'http://localhost').pathname;
      } catch {
        continue;
      }
      if (!photoPath.startsWith('/uploads/')) continue;

      let filename;
      try {
        filename = decodeURIComponent(photoPath.slice('/uploads/'.length));
      } catch {
        continue;
      }
      if (!filename || path.basename(filename) !== filename) continue;

      const filePath = path.resolve(uploadsPath, filename);
      if (filePath.startsWith(`${uploadsPath}${path.sep}`)) {
        localPhotoPaths.add(filePath);
      }
    }

    for (const filePath of localPhotoPaths) {
      try {
        await unlink(filePath);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }

    await Promise.all([
      Match.deleteMany({ users: userId }),
      Chat.deleteMany({ participants: userId }),
      Message.deleteMany({ $or: [{ sender: userId }, { receiver: userId }] }),
      Swipe.deleteMany({ $or: [{ swiper: userId }, { swiped: userId }] }),
      Report.deleteMany({ $or: [{ reporter: userId }, { reportedUser: userId }] }),
      EmailNotification.deleteMany({ $or: [{ recipient: userId }, { subjectUser: userId }] }),
      EmailPreference.deleteMany({ userId }),
      EmailQueue.deleteMany({ userId }),
      EmailLog.deleteMany({ userId }),
      Notification.deleteMany({ $or: [{ userId }, { relatedUserId: userId }] }),
      LoginActivity.deleteMany({ userId }),
      SupportComplaint.deleteMany({ userId }),
      User.updateMany(
        { _id: { $ne: userId } },
        { $pull: { likes: userId, passes: userId, matches: userId, blockedUsers: userId } }
      )
    ]);

    await User.deleteOne({ _id: userId });
    res.status(200).json({ message: 'Account deleted' });
  } catch (err) {
    console.error('Failed to delete account:', err);
    res.status(500).json({ message: 'Could not delete account' });
  }
});

// GET ALL USERS TO SWIPE
app.get('/api/users', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id || req.user._id || req.user.userId || req.user.user?._id;
    const swiped = await Swipe.find({ swiper: myId }).select('swiped');
    const swipedIds = swiped.map(s => s.swiped);
    const blockedIds = await getBlockedUserIds(myId);

    const users = await User.find({
      _id: { $ne: myId, $nin: [...swipedIds, ...blockedIds] },
      isDeactivated: { $ne: true },
      isBanned: { $ne: true },
      isShadowBanned: { $ne: true }
    }).select(PUBLIC_PROFILE_FIELDS_WITH_PRIVACY);
    res.json(users.map(serializePublicProfile));
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

app.get('/api/users/discover', verifyToken, async (req, res) => {
  try {
    const minAgeParam = req.query.minAge;
    const maxAgeParam = req.query.maxAge;
    const minAge = req.query.minAge === undefined ? 18 : Number(req.query.minAge);
    const maxAge = req.query.maxAge === undefined ? 60 : Number(req.query.maxAge);
    const country = req.query.country === undefined ? 'All Countries' : req.query.country;
    const city = req.query.city === undefined ? '' : req.query.city;
    const rawDistanceKm = req.query.distanceKm;
    const distanceKm = rawDistanceKm === undefined || rawDistanceKm === '' || rawDistanceKm === 'null'
      ? null
      : Number(rawDistanceKm);
    const gender = req.query.gender === undefined ? 'all' : req.query.gender;
    const sortBy = req.query.sortBy === undefined ? 'compatible' : req.query.sortBy;
    const rawInterests = req.query.interests;
    const invalidInterestTypes = rawInterests !== undefined && (
      (Array.isArray(rawInterests) && rawInterests.some((value) => typeof value !== 'string')) ||
      (!Array.isArray(rawInterests) && typeof rawInterests !== 'string')
    );
    const selectedInterests = rawInterests === undefined
      ? []
      : (Array.isArray(rawInterests) ? rawInterests : [rawInterests])
        .flatMap((value) => typeof value === 'string' ? value.split(',') : [])
        .map((interest) => interest.trim())
        .filter(Boolean);
    const parseBooleanQuery = (value) => value === undefined || value === 'false'
      ? false
      : value === 'true' ? true : null;
    const verifiedOnly = parseBooleanQuery(req.query.verifiedOnly);
    const onlineOnly = parseBooleanQuery(req.query.onlineOnly);
    const hasPhoto = parseBooleanQuery(req.query.hasPhoto);

    if (
      (minAgeParam !== undefined && typeof minAgeParam !== 'string') ||
      (maxAgeParam !== undefined && typeof maxAgeParam !== 'string') ||
      !Number.isInteger(minAge) ||
      !Number.isInteger(maxAge) ||
      minAge < 18 ||
      maxAge > 60 ||
      minAge > maxAge
    ) {
      return res.status(400).json({ message: 'Choose an age range between 18 and 60' });
    }
    if (
      typeof country !== 'string' ||
      country.length > 80 ||
      typeof city !== 'string' ||
      city.length > 100
    ) {
      return res.status(400).json({ message: 'Choose a valid country and city' });
    }
    if (distanceKm !== null && ![5, 10, 25, 50, 100].includes(distanceKm)) {
      return res.status(400).json({ message: 'Choose a valid distance' });
    }
    if (!['all', 'women', 'men', 'non-binary'].includes(gender)) {
      return res.status(400).json({ message: 'Choose a valid gender filter' });
    }
    if (!['compatible', 'newest', 'closest'].includes(sortBy)) {
      return res.status(400).json({ message: 'Choose a valid sort order' });
    }
    if (verifiedOnly === null || onlineOnly === null || hasPhoto === null) {
      return res.status(400).json({ message: 'Boolean filters must be true or false' });
    }
    if (
      invalidInterestTypes ||
      selectedInterests.some((interest) => !DISCOVER_INTERESTS.includes(interest))
    ) {
      return res.status(400).json({ message: 'Choose valid interests' });
    }

    const myId = req.user.id;
    const [currentUser, swipes, blockedIds] = await Promise.all([
      User.findById(myId).select('likes passes interests isVerified phoneVerified +locationCoordinates').lean(),
      Swipe.find({ swiper: myId }).select('swiped').lean(),
      getBlockedUserIds(myId)
    ]);
    if (!currentUser) return res.status(404).json({ message: 'User not found' });
    const currentCoordinates = currentUser.locationCoordinates;
    if (
      (distanceKm !== null || sortBy === 'closest') &&
      (!Number.isFinite(currentCoordinates?.latitude) || !Number.isFinite(currentCoordinates?.longitude))
    ) {
      return res.status(400).json({ message: 'Enable location by applying a distance or Closest sort filter.' });
    }

    const excludedIds = new Set([
      myId,
      ...swipes.map((swipe) => swipe.swiped.toString()),
      ...(currentUser.likes || []).map((userId) => userId.toString()),
      ...(currentUser.passes || []).map((userId) => userId.toString()),
      ...blockedIds
    ]);
    const genderPatterns = {
      women: /^(female|woman|women)$/i,
      men: /^(male|man|men)$/i,
      'non-binary': /^non[\s-]?binary$/i
    };
    const countryNames = Object.hasOwn(countryAliases, country)
      ? [country, ...countryAliases[country]]
      : [country];
    const query = {
      _id: { $nin: [...excludedIds] },
      isDeactivated: { $ne: true },
      isBanned: { $ne: true },
      isShadowBanned: { $ne: true },
      age: { $gte: minAge, $lte: maxAge },
      'profilePrivacy.showInSwipe': { $ne: false },
      'profilePrivacy.incognito': { $ne: true },
      ...(!(currentUser.isVerified && currentUser.phoneVerified) ? { 'profilePrivacy.whoCanSeeMe': { $ne: 'verified' } } : {}),
      ...(country && country !== 'All Countries'
        ? {
          country: countryNames.length > 1
            ? { $in: countryNames.map((name) => new RegExp(`^${escapeRegex(name)}$`, 'i')) }
            : { $regex: `^${escapeRegex(country)}$`, $options: 'i' }
        }
        : {}),
      ...(city ? {
        $or: [
          { state: { $regex: escapeRegex(city), $options: 'i' } },
          { location: { $regex: escapeRegex(city), $options: 'i' } }
        ]
      } : {}),
      ...(selectedInterests.length ? { interests: { $in: selectedInterests } } : {}),
      ...(gender !== 'all' ? { gender: genderPatterns[gender] } : {}),
      ...(verifiedOnly ? { isVerified: true, phoneVerified: true } : {})
    };

    let users = await User.find(query).select(`${DISCOVER_PROFILE_FIELDS} +locationCoordinates`).lean();
    if (onlineOnly) {
      users = users.filter((user) => presenceOf(user).isOnline);
    }
    if (hasPhoto) {
      users = users.filter(hasProfilePhoto);
    }

    if (distanceKm !== null || sortBy === 'closest') {
      const usersWithDistance = users
        .map((user) => ({
          user,
          distance: Number.isFinite(user.locationCoordinates?.latitude)
            && Number.isFinite(user.locationCoordinates?.longitude)
            ? distanceBetweenCoordinatesKm(currentCoordinates, user.locationCoordinates)
            : null
        }))
        .filter(({ distance }) => distance !== null && (distanceKm === null || distance <= distanceKm));

      if (sortBy === 'closest') {
        usersWithDistance.sort((first, second) => first.distance - second.distance);
      }
      users = usersWithDistance.map(({ user }) => user);
    }

    if (sortBy === 'newest') {
      users.sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
    } else if (sortBy === 'compatible') {
      const currentInterests = [...new Set([...(currentUser.interests || []), ...selectedInterests])];
      users.sort((first, second) => {
        const firstShared = countSharedInterests(currentInterests, first.interests);
        const secondShared = countSharedInterests(currentInterests, second.interests);
        return secondShared - firstShared;
      });
    }

    res.json(users.map(({ locationCoordinates, profilePrivacy, ...user }) => ({
      ...user,
      ...(profilePrivacy?.showAge === false ? { age: undefined } : {}),
      ...(profilePrivacy?.showCity === false ? { location: undefined, state: undefined } : {}),
      ...(profilePrivacy?.showDistance !== false &&
        Number.isFinite(currentCoordinates?.latitude) &&
        Number.isFinite(currentCoordinates?.longitude) &&
        Number.isFinite(locationCoordinates?.latitude) &&
        Number.isFinite(locationCoordinates?.longitude)
        ? { distanceKm: Math.round(distanceBetweenCoordinatesKm(currentCoordinates, locationCoordinates)) }
        : {}),
      ...presenceOf(user)
    })));
  } catch (err) {
    console.error('Failed to discover users:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET SINGLE USER FOR CHAT HEADER
app.get('/api/users/all/:id', verifyToken, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid user' });
    }
    if (!(await hasConversationAccess(req.user.id, req.params.id))) {
      return res.status(404).json({ message: 'User not found' });
    }
    const user = await User.findById(req.params.id).select(PUBLIC_PROFILE_FIELDS_WITH_PRIVACY);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(serializePublicProfile(user));
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST SWIPE + CHECK FOR MATCH
app.post('/api/swipe', 
  verifyToken, async (req, res) => {
  try {
    const { likedUserId, type } = req.body;
    const myId = req.user.id || req.user._id || req.user.userId || req.user.user?.id;

    if (!mongoose.Types.ObjectId.isValid(likedUserId) || myId === likedUserId) {
      return res.status(400).json({ message: "Can't swipe this user" });
    }
    if ((await getBlockedUserIds(myId)).has(likedUserId)) {
      return res.status(403).json({ message: 'This user is blocked' });
    }
    if (!await User.exists({ _id: likedUserId, isBanned: { $ne: true }, isDeactivated: { $ne: true } })) {
      return res.status(404).json({ message: 'User not found' });
    }

    await Swipe.findOneAndUpdate(
      { swiper: myId, swiped: likedUserId },
      { type },
      { upsert: true, returnDocument: 'after' }
    );

    if (type === 'like') {
      const mutualSwipe = await Swipe.findOne({
        swiper: likedUserId,
        swiped: myId,
        type: 'like'
      });

      if (mutualSwipe) {
        let match = await Match.findOne({ users: { $all: [myId, likedUserId] } });
        let isNewMatch = false;
        if (!match) {
          match = await Match.create({ users: [myId, likedUserId] });
          isNewMatch = true;
        }
        await ensureConversation(myId, likedUserId);
        if (isNewMatch) {
          try {
            await createMatchAlerts(myId, likedUserId);
          } catch (error) {
            console.error('Failed to create match alerts:', error);
          }
          try {
            const users = await User.find({ _id: { $in: [myId, likedUserId] } })
              .select('interests age location country state lastSeenAt +locationCoordinates').lean();
            if (users.length === 2) {
              const score = calculateVibeScore(users[0], users[1]);
              const results = await Promise.allSettled([
                queueNotification('VIBE_MATCH', myId, { senderId: likedUserId, matchScore: score, eventId: match._id }),
                queueNotification('VIBE_MATCH', likedUserId, { senderId: myId, matchScore: score, eventId: match._id })
              ]);
              results.forEach((result) => {
                if (result.status === 'rejected') console.error('Failed to queue match notification:', result.reason);
              });
              void processPendingEmails(['VIBE_MATCH']).catch((error) => console.error('Failed to send match notification:', error));
            } else {
              console.error('Could not load users for match notification');
            }
          } catch (error) {
            console.error('Failed to queue match notification:', error);
          }
        }
        const matchedUser = await User.findById(likedUserId).select(PUBLIC_PROFILE_FIELDS_WITH_PRIVACY);
        return res.status(200).json({
          match: true,
          message: "It's a Match!",
          matchedUser: matchedUser ? serializePublicProfile(matchedUser) : null
        });
      }
    }
    res.status(200).json({ match: false, message: "Swipe saved" });

  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET ALL MATCHES
app.get('/api/matches', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const blockedIds = await getBlockedUserIds(myId);
    const matches = await Match.find({ users: myId }).populate({ path: 'users', select: PUBLIC_PROFILE_FIELDS, match: { isBanned: { $ne: true } } }).lean();
    const matchedUsers = matches.flatMap((match) => {
      const user = match.users.find((item) => item && item._id.toString() !== myId);
      if (!user || blockedIds.has(user._id.toString())) return [];
      return [{
        ...user,
        ...presenceOf(user),
        matchId: match._id.toString(),
        isNew: isNewMatchForUser(match, myId)
      }];
    });
    res.json(matchedUsers);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// START CHAT / CREATE CHAT HISTORY
app.post('/api/chats/start', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const otherUserId = req.body?.otherUserId;

    if (typeof otherUserId !== 'string' || !mongoose.Types.ObjectId.isValid(otherUserId)) {
      return res.status(400).json({ message: 'Invalid conversation user' });
    }
    if (!(await hasConversationAccess(myId, otherUserId))) {
      return res.status(403).json({ message: 'You can only chat with a match.' });
    }

    const chat = await ensureConversation(myId, otherUserId);
    if (chat.deletedFor.some((userId) => userId.toString() === myId)) {
      await Chat.updateOne({ _id: chat._id }, { $pull: { deletedFor: myId } });
    }
    res.json(chat);
  } catch (err) {
    console.error('Failed to start chat:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.delete('/api/chats/:chatId', verifyToken, async (req, res) => {
  try {
    const { chatId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(chatId)) {
      return res.status(400).json({ message: 'Invalid chat' });
    }

    const chat = await Chat.findOneAndUpdate(
      { _id: chatId, participants: req.user.id },
      { $addToSet: { deletedFor: req.user.id } },
      { returnDocument: 'after' }
    );
    if (!chat) return res.status(404).json({ message: 'Chat not found' });

    res.status(200).json({ message: 'Chat deleted' });
  } catch (err) {
    console.error('Failed to delete chat:', err);
    res.status(500).json({ message: 'Could not delete chat' });
  }
});

app.post('/api/chats/upload-image', verifyToken, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No image uploaded' });

  const imageUrl = req.file.path && /^https?:\/\//i.test(req.file.path)
    ? req.file.path
    : req.file.secure_url || req.file.url || (
      req.file.filename
        ? `${process.env.PUBLIC_API_URL?.replace(/\/$/, '') || `${req.protocol}://${req.get('host')}`}/uploads/${encodeURIComponent(req.file.filename)}`
        : ''
    );

  if (!imageUrl) return res.status(500).json({ message: 'Could not create an image URL' });
  res.json({ imageUrl, imageSize: req.file.size });
});

app.post('/api/chats/upload-view-once', verifyToken, viewOnceUpload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No image uploaded' });
  const ownerPrefix = `${req.user.id}-`;
  if (!req.file.filename.startsWith(ownerPrefix)) {
    return res.status(500).json({ message: 'Could not prepare the private image' });
  }
  res.json({
    assetId: req.file.filename.slice(ownerPrefix.length),
    imageSize: req.file.size,
    mimeType: req.file.mimetype
  });
});

// GET ALL CHATS FOR NAVBAR
app.get('/api/chats', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const blockedIds = await getBlockedUserIds(myId);
    const matches = await Match.find({ users: myId }).select('users').lean();
    const candidateIds = matches
      .map((match) => match.users.find((userId) => userId.toString() !== myId)?.toString())
      .filter((userId) => userId && !blockedIds.has(userId));
    const activeUsers = await User.find({ _id: { $in: candidateIds }, isBanned: { $ne: true } }).select('_id').lean();
    const matchedUserIds = activeUsers.map((user) => String(user._id));
    await Promise.all(matchedUserIds.map((userId) => ensureConversation(myId, userId)));
    const chats = await Chat.find({
      participants: myId,
      deletedFor: { $ne: myId }
    })
      .populate('participants', 'name profilePic')
      .sort({ lastMessageTime: -1 });

    const unreadBySender = matchedUserIds.length ? await Message.aggregate([
      {
        $match: {
          receiver: new mongoose.Types.ObjectId(myId),
          sender: { $in: matchedUserIds.map((id) => new mongoose.Types.ObjectId(id)) },
          isRead: false
        }
      },
      { $group: { _id: '$sender', unreadCount: { $sum: 1 } } }
    ]) : [];
    const unreadCounts = new Map(
      unreadBySender.map(({ _id, unreadCount }) => [_id?.toString(), unreadCount])
    );

    const formattedChats = chats.map((chat) => {
      const otherUser = chat.participants.find((participant) => participant && participant._id.toString() !== myId);
      const otherUserId = otherUser?._id.toString();
      return {
        _id: otherUser?._id,
        chatId: chat._id.toString(),
        name: otherUser?.name || 'Match',
        profilePic: otherUser?.profilePic,
        lastMessage: {
          text: chat.lastMessage || "It's a Match! Say hi 👋",
          sender: chat.lastMessageSender?.toString() || ''
        },
        lastMessageTime: chat.lastMessageTime,
        unreadCount: unreadCounts.get(otherUserId) || 0
      };
    }).filter((chat) => chat._id && matchedUserIds.includes(chat._id.toString()));
    res.json(formattedChats);
  } catch (err) {
    console.error('Failed to load chats:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET MESSAGES FOR A CHAT
app.get('/api/messages/:userId', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const otherId = req.params.userId;
    if (!mongoose.Types.ObjectId.isValid(otherId)) {
      return res.status(400).json({ message: 'Invalid conversation user' });
    }
    if (!(await hasConversationAccess(myId, otherId))) {
      return res.status(403).json({ message: 'You do not have access to this conversation.' });
    }
    if (await isChatDeletedForUser(myId, otherId)) {
      return res.status(403).json({ message: 'You do not have access to this conversation.' });
    }
    const roomId = getConversationRoomId(myId, otherId);
    const expiredMessages = await Message.find({
      room: roomId,
      viewOnce: true,
      viewOnceStatus: 'available',
      viewOnceExpiresAt: { $lte: new Date() }
    }).select('sender +viewOnceAssetId').lean();
    for (const message of expiredMessages) {
      await expireViewOnceMessage(message);
    }
    await markConversationMessagesRead(myId, otherId, roomId);
    readMessageAlert(myId, otherId).catch((error) => console.error('Failed to read message alert:', error));
    const reader = await User.findById(myId).select('preferences.readReceipts').lean();
    if (reader?.preferences?.readReceipts !== false) {
      io.to(roomId).emit('message-read', { readerId: myId });
    }
    const messages = await Message.find({ room: roomId }).select('-document.url').sort({ createdAt: 1 });
    const otherUser = await User.findById(otherId).select('preferences.readReceipts').lean();
    if (otherUser?.preferences?.readReceipts === false) {
      messages.forEach((message) => {
        if (message.sender.toString() === myId) message.isRead = false;
      });
    }
    res.json(messages);
  } catch (err) {
    console.error('Failed to load messages:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.get('/api/messages/:messageId/view-once/image', verifyToken, async (req, res) => {
  const { messageId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    return res.status(400).json({ message: 'Invalid message' });
  }

  let message;
  let fileHandle;
  let streamStarted = false;
  try {
    message = await Message.findById(messageId)
      .select('+viewOnceAssetId +viewOnceMimeType')
      .lean();
    if (!message?.viewOnce) {
      return res.status(404).json({ message: 'View Once photo not found' });
    }
    if (message.receiver?.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Only the recipient can open this photo.' });
    }
    const senderId = message.sender?.toString();
    if (
      !senderId ||
      !(await hasConversationAccess(senderId, req.user.id)) ||
      await isChatDeletedForUser(req.user.id, senderId)
    ) {
      return res.status(403).json({ message: 'You do not have access to this conversation.' });
    }

    const now = new Date();
    if (
      message.viewOnceStatus !== 'available' ||
      !message.viewOnceExpiresAt ||
      message.viewOnceExpiresAt <= now
    ) {
      if (message.viewOnceStatus === 'available') {
        await expireViewOnceMessage(message);
      }
      const currentMessage = await Message.findById(messageId).select('viewOnceStatus').lean();
      const viewOnceStatus = currentMessage?.viewOnceStatus || 'expired';
      return res.status(410).json({
        message: viewOnceStatus === 'viewed'
          ? 'This photo has already been viewed.'
          : 'This photo has expired.',
        viewOnceStatus
      });
    }

    const filePath = getViewOnceAssetPath(senderId, message.viewOnceAssetId);
    if (!filePath) {
      await expireViewOnceMessage(message);
      return res.status(410).json({
        message: 'This photo has expired.',
        viewOnceStatus: 'expired'
      });
    }

    try {
      fileHandle = await open(filePath, 'r');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await expireViewOnceMessage(message);
      return res.status(410).json({
        message: 'This photo has expired.',
        viewOnceStatus: 'expired'
      });
    }

    const viewedAt = new Date();
    const claimedMessage = await Message.findOneAndUpdate(
      {
        _id: messageId,
        receiver: req.user.id,
        viewOnce: true,
        viewOnceStatus: 'available',
        viewOnceExpiresAt: { $gt: viewedAt }
      },
      {
        $set: {
          viewOnceStatus: 'viewed',
          viewOnceViewedAt: viewedAt,
          viewOnceAssetId: '',
          viewOncePreview: ''
        }
      },
      { returnDocument: 'after' }
    ).select('room viewOnceMimeType').lean();

    if (!claimedMessage) {
      await fileHandle.close();
      fileHandle = null;
      const currentMessage = await Message.findById(messageId).select('viewOnceStatus').lean();
      if (currentMessage?.viewOnceStatus === 'available') {
        await expireViewOnceMessage(message);
      }
      const latestStatus = (await Message.findById(messageId).select('viewOnceStatus').lean())
        ?.viewOnceStatus || 'expired';
      return res.status(410).json({
        message: latestStatus === 'viewed'
          ? 'This photo has already been viewed.'
          : 'This photo has expired.',
        viewOnceStatus: latestStatus
      });
    }

    try {
      emitViewOnceUpdate(claimedMessage._id, claimedMessage.room, 'viewed', viewedAt);
      res.set({
        'Cache-Control': 'private, no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
        'X-Content-Type-Options': 'nosniff',
        'Content-Type': claimedMessage.viewOnceMimeType || 'application/octet-stream'
      });
      const imageStream = fileHandle.createReadStream({ autoClose: true });
      streamStarted = true;
      await pipeline(imageStream, res);
    } catch (error) {
      console.error('Failed to stream view-once image:', error);
      if (!res.headersSent) res.status(500).json({ message: 'Could not open this photo.' });
    } finally {
      if (!streamStarted && fileHandle) {
        try {
          await fileHandle.close();
        } catch (error) {
          if (error.code !== 'EBADF') {
            console.error('Failed to close view-once image:', error);
          }
        }
        fileHandle = null;
      }
      try {
        await deleteViewOnceAsset(senderId, message.viewOnceAssetId);
      } catch (error) {
        console.error('Failed to delete viewed view-once image:', error);
      }
    }
  } catch (error) {
    if (fileHandle && !streamStarted) {
      try {
        await fileHandle.close();
      } catch (closeError) {
        if (closeError.code !== 'EBADF') {
          console.error('Failed to close view-once image:', closeError);
        }
      }
    }
    console.error('Failed to open view-once image:', error);
    res.status(500).json({ message: 'Could not open this photo.' });
  }
});

app.post('/api/messages/:userId/read', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const otherId = req.params.userId;
    if (!mongoose.Types.ObjectId.isValid(otherId)) {
      return res.status(400).json({ message: 'Invalid conversation user' });
    }
    if (!(await hasConversationAccess(myId, otherId))) {
      return res.status(403).json({ message: 'You do not have access to this conversation.' });
    }
    const roomId = getConversationRoomId(myId, otherId);
    const result = await markConversationMessagesRead(myId, otherId, roomId);
    readMessageAlert(myId, otherId).catch((error) => console.error('Failed to read message alert:', error));
    const reader = await User.findById(myId).select('preferences.readReceipts').lean();
    if (reader?.preferences?.readReceipts !== false) {
      io.to(roomId).emit('message-read', { readerId: myId });
    }
    res.json({ markedRead: result.modifiedCount });
  } catch (err) {
    console.error('Failed to mark conversation as read:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/users/reset-swipes', verifyToken, resetPassedSwipes);

app.get('/', (req, res) => {
  res.send('Cuzzo API is running 🔥');
});

app.use((err, req, res, next) => {
  if (err?.name === 'MulterError') {
    const isDocumentUpload = req.path.includes('upload-document');
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? isDocumentUpload ? 'Documents must be 15 MB or smaller' : 'Each image must be 5 MB or smaller'
      : err.code === 'LIMIT_UNEXPECTED_FILE'
        ? isDocumentUpload ? 'Unsupported document format' : 'Only image files are accepted'
        : 'Invalid upload';
    return res.status(400).json({ message });
  }

  console.error('Unhandled express error:', err);
  res.status(500).json({ message: err.message || 'Server error' });
});

// 4. SOCKET.IO SETUP
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }
});
app.set('io', io);

const connectedUsers = new Map();
const VIEW_ONCE_MIME_TYPES = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

const emitViewOnceUpdate = (messageId, room, status, viewedAt = null) => {
  io.to(room).emit('view-once-updated', {
    messageId: messageId.toString(),
    viewOnceStatus: status,
    ...(viewedAt ? { viewOnceViewedAt: viewedAt } : {})
  });
};

const expireViewOnceMessage = async (message) => {
  const updatedMessage = await Message.findOneAndUpdate(
    { _id: message._id, viewOnce: true, viewOnceStatus: 'available' },
    { $set: { viewOnceStatus: 'expired', viewOnceAssetId: '', viewOncePreview: '' } },
    { returnDocument: 'after' }
  ).select('room viewOnceStatus').lean();
  if (!updatedMessage) return false;

  emitViewOnceUpdate(updatedMessage._id, updatedMessage.room, 'expired');
  try {
    await deleteViewOnceAsset(message.sender?.toString(), message.viewOnceAssetId);
  } catch (error) {
    console.error('Failed to delete expired view-once image:', error);
  }
  return true;
};

const expireAvailableViewOnceMessages = async () => {
  const expiredMessages = await Message.find({
    viewOnce: true,
    viewOnceStatus: 'available',
    viewOnceExpiresAt: { $lte: new Date() }
  }).select('room sender +viewOnceAssetId').lean();

  for (const message of expiredMessages) {
    await expireViewOnceMessage(message);
  }
};

let viewOnceCleanupRunning = false;
const startViewOnceCleanup = () => {
  const cleanExpiredImages = async () => {
    if (viewOnceCleanupRunning) return;
    viewOnceCleanupRunning = true;
    try {
      await ensureViewOnceDirectory();
      await expireAvailableViewOnceMessages();
      await cleanupOldViewOnceUploads();
    } catch (error) {
      console.error('Failed to clean up expired view-once images:', error);
    } finally {
      viewOnceCleanupRunning = false;
    }
  };
  void cleanExpiredImages();
  const cleanupInterval = setInterval(cleanExpiredImages, 60 * 1000);
  cleanupInterval.unref();
};

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || !token) {
    return next(new Error('Authentication required'));
  }

  try {
    const auth = await authenticateSession(token);
    const userId = auth?.user?.id;
    if (typeof userId !== 'string' || !mongoose.Types.ObjectId.isValid(userId)) {
      return next(new Error('Invalid authentication'));
    }
    if (!await User.exists({ _id: userId, isBanned: { $ne: true } })) return next(new Error('Account unavailable'));

    socket.data.userId = userId;
    socket.data.sessionId = auth.session._id;
    next();
  } catch (error) {
    console.error('Socket authentication failed:', error);
    next(new Error('Invalid authentication'));
  }
});

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  connectedUsers.set(socket.data.userId, socket.id);
  socket.join(`presence:${socket.data.userId}`);
  if (socket.data.sessionId) socket.join(`session:${socket.data.sessionId}`);
  socket.use(async (_packet, next) => {
    try {
      if (!await User.exists({ _id: socket.data.userId, isBanned: { $ne: true } })) {
        socket.disconnect(true);
        return next(new Error('Account unavailable'));
      }
      return next();
    } catch (error) {
      console.error('Could not validate socket account:', error);
      return next(new Error('Could not validate account'));
    }
  });
  markOnline(socket.data.userId)
    .catch((error) => console.error('Failed to update online status:', error));
  socket.data.joinedRooms = new Set();

  socket.on('join-room', async (payload = {}) => {
    try {
      const otherUserId = payload?.otherUserId;
      const userId = socket.data.userId;
      if (
        !(await hasConversationAccess(userId, otherUserId)) ||
        await isChatDeletedForUser(userId, otherUserId)
      ) {
        socket.emit('chat-error', { message: 'You do not have access to this conversation.' });
        return;
      }

      const roomId = getConversationRoomId(userId, otherUserId);
      socket.join(roomId);
      socket.data.joinedRooms.add(roomId);
    } catch (error) {
      console.error('Failed to authorize socket room:', error);
      socket.emit('chat-error', { message: 'Could not open this conversation.' });
    }
  });

  socket.on('leave-room', (payload = {}) => {
    const otherUserId = payload?.otherUserId;
    if (typeof otherUserId !== 'string' || !mongoose.Types.ObjectId.isValid(otherUserId)) return;
    const roomId = getConversationRoomId(socket.data.userId, otherUserId);
    if (!socket.data.joinedRooms.has(roomId)) return;
    socket.leave(roomId);
    socket.data.joinedRooms.delete(roomId);
  });

  socket.on('send-message', async (data, acknowledge) => {
    const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
    const rejectMessage = (message) => {
      socket.emit('message-error', { message });
      respond({ error: message });
    };
    try {
      if (!data || typeof data !== 'object') {
        rejectMessage('Missing message details');
        return;
      }

      const senderId = socket.data.userId;
      const receiverId = typeof data.receiver === 'string'
        ? data.receiver
        : typeof data.receiverId === 'string' ? data.receiverId : '';
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      const imageUrl = typeof data.imageUrl === 'string' && /^https?:\/\//i.test(data.imageUrl)
        ? data.imageUrl.slice(0, 2048)
        : '';
      const imageSize = Number.isFinite(data.imageSize) && data.imageSize > 0 ? data.imageSize : 0;
      const viewOnce = data.viewOnce === true;
      const viewOnceAssetId = typeof data.viewOnceAssetId === 'string' ? data.viewOnceAssetId : '';
      const viewOnceMimeType = typeof data.viewOnceMimeType === 'string' ? data.viewOnceMimeType : '';
      const viewOncePreview = typeof data.viewOncePreview === 'string' ? data.viewOncePreview : '';
      if (data.viewOnce !== undefined && typeof data.viewOnce !== 'boolean') {
        rejectMessage('Invalid View Once settings.');
        return;
      }
      if (
        (viewOnce && (
          !isValidViewOnceAssetId(viewOnceAssetId) ||
          !VIEW_ONCE_MIME_TYPES[path.extname(viewOnceAssetId)] ||
          VIEW_ONCE_MIME_TYPES[path.extname(viewOnceAssetId)] !== viewOnceMimeType ||
          viewOncePreview.length > 6000 ||
          !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(viewOncePreview) ||
          (typeof data.imageUrl === 'string' && data.imageUrl.length > 0)
        )) ||
        (!viewOnce && (
          data.viewOnceAssetId !== undefined ||
          data.viewOnceMimeType !== undefined ||
          data.viewOncePreview !== undefined
        ))
      ) {
        rejectMessage('Invalid View Once image.');
        return;
      }
      const locationData = data.location;
      const location = locationData &&
        Number.isFinite(locationData.latitude) &&
        locationData.latitude >= -90 && locationData.latitude <= 90 &&
        Number.isFinite(locationData.longitude) &&
        locationData.longitude >= -180 && locationData.longitude <= 180
        ? {
            latitude: locationData.latitude,
            longitude: locationData.longitude,
            ...(Number.isFinite(locationData.accuracy) && locationData.accuracy >= 0
              ? { accuracy: locationData.accuracy }
              : {})
          }
        : null;
      const documentData = data.document;
      let document = null;
      if (documentData !== undefined && documentData !== null) {
        if (typeof documentData.assetId !== 'string' || !mongoose.isValidObjectId(documentData.assetId)) {
          rejectMessage('Invalid document upload.');
          return;
        }
        const uploaded = await ChatDocument.findOne({ _id: documentData.assetId, owner: senderId }).lean();
        if (!uploaded) {
          rejectMessage('This document upload is unavailable.');
          return;
        }
        document = { assetId: uploaded._id, name: uploaded.name, size: uploaded.size, mimeType: uploaded.mimeType };
      }
      const replyData = data.replyTo;
      const replyTo = replyData && typeof replyData === 'object'
        ? {
            messageId: typeof replyData.messageId === 'string' ? replyData.messageId.slice(0, 100) : '',
            senderId: typeof replyData.senderId === 'string' ? replyData.senderId.slice(0, 100) : '',
            senderName: typeof replyData.senderName === 'string' ? replyData.senderName.slice(0, 100) : '',
            text: typeof replyData.text === 'string' ? replyData.text.slice(0, 500) : ''
          }
        : null;
      const room = getConversationRoomId(senderId, receiverId);

      if (!(await hasConversationAccess(senderId, receiverId))) {
        rejectMessage('You can only message a match.');
        return;
      }
      const receiver = await User.findById(receiverId).select('preferences.whoCanMessage').lean();
      if (receiver?.preferences?.whoCanMessage === 'nobody') {
        rejectMessage('This person is not accepting messages right now.');
        return;
      }
      if (await isChatDeletedForUser(senderId, receiverId)) {
        rejectMessage('You do not have access to this conversation.');
        return;
      }

      if (!text && !imageUrl && !viewOnceAssetId && !location && !document) {
        rejectMessage('Missing message details');
        return;
      }

      const messageId = new mongoose.Types.ObjectId();
      let storedViewOnceAssetId = '';
      if (viewOnce) {
        const sourcePath = getViewOnceAssetPath(senderId, viewOnceAssetId);
        const extension = path.extname(viewOnceAssetId);
        storedViewOnceAssetId = `${messageId.toString()}${extension}`;
        const targetPath = getViewOnceAssetPath(senderId, storedViewOnceAssetId);
        if (!sourcePath || !targetPath) {
          rejectMessage('Invalid View Once image.');
          return;
        }
        try {
          await rename(sourcePath, targetPath);
        } catch (error) {
          if (error.code === 'ENOENT') {
            rejectMessage('This image upload has expired. Select it again.');
            return;
          }
          throw error;
        }
      }

      const payload = {
        _id: messageId,
        room,
        sender: senderId,
        receiver: receiverId,
        isDelivered: false,
        isRead: false,
        text: text || '',
        imageUrl,
        imageSize,
        ...(viewOnce ? {
          viewOnce: true,
          viewOnceStatus: 'available',
          viewOnceAssetId: storedViewOnceAssetId,
          viewOnceMimeType,
          viewOncePreview,
          viewOnceExpiresAt: new Date(Date.now() + VIEW_ONCE_MAX_AGE_MS)
        } : {}),
        ...(location ? { location } : {}),
        ...(document ? { document } : {}),
        ...(replyTo ? { replyTo } : {})
      };

      let message;
      try {
        message = await Message.create(payload);
      } catch (error) {
        if (storedViewOnceAssetId) {
          try {
            await deleteViewOnceAsset(senderId, storedViewOnceAssetId);
          } catch (cleanupError) {
            console.error('Failed to clean up unsaved view-once image:', cleanupError);
          }
        }
        throw error;
      }
      if (text) {
        try { await flagBlockedContent(senderId, text, 'message', message._id); }
        catch (error) { console.error('Could not flag chat content:', error); }
      }
      const normalizedMessage = message.toObject();
      delete normalizedMessage.viewOnceAssetId;
      delete normalizedMessage.viewOnceMimeType;
      Object.assign(normalizedMessage, {
        senderId,
        receiverId,
        text: text || '',
        imageUrl,
        imageSize,
        ...(location ? { location } : {}),
        ...(document ? { document } : {}),
        ...(replyTo ? { replyTo } : {})
      });

      const chat = await ensureConversation(senderId, receiverId);
      await Chat.updateOne(
        { _id: chat._id },
        { $set: {
          lastMessage: text || (viewOnce ? '📷 View once photo' : imageUrl ? '📷 Photo' : document ? `📄 ${document.name}` : '📍 Location shared'),
          lastMessageSender: senderId,
          lastMessageTime: new Date()
        } }
      );

      io.to(room).emit('receive-message', normalizedMessage);

      if (receiverId && connectedUsers.has(receiverId)) {
        io.to(connectedUsers.get(receiverId)).emit('receive-message', normalizedMessage);
        io.to(connectedUsers.get(receiverId)).emit('new-message-notification', {
          conversationId: senderId,
          senderId,
          messageId: message._id.toString(),
          createdAt: message.createdAt,
          text: text || (viewOnce ? '📷 View once photo' : imageUrl ? '📷 Photo' : document ? `📄 ${document.name}` : '📍 Location shared')
        });
      }
      try {
        const viewingChat = (await io.in(room).fetchSockets()).some((item) => item.data.userId === receiverId);
        if (!viewingChat) await createMessageAlert(senderId, receiverId);
      } catch (error) {
        console.error('Failed to create message alert:', error);
      }
      try {
        const queued = await queueNotification('NEW_MESSAGE', receiverId, {
          senderId, previewText: viewOnce ? '' : text.slice(0, 60), eventId: message._id
        });
        if (queued.status === 'pending') {
          void processPendingEmails(['NEW_MESSAGE']).catch((error) => console.error('Failed to send message notification:', error));
        }
      } catch (error) {
        console.error('Failed to queue message notification:', error);
      }
      respond({ messageId: message._id.toString() });
    } catch (error) {
      console.error('Socket message error:', error);
      rejectMessage('Failed to send message');
    }
  });

  socket.on('typing', async (payload = {}) => {
    try {
      const userId = socket.data.userId;
      const otherUserId = payload?.otherUserId;
      if (!(await hasConversationAccess(userId, otherUserId))) return;
      const roomId = getConversationRoomId(userId, otherUserId);
      if (!socket.data.joinedRooms.has(roomId)) return;
      socket.to(roomId).emit('typing', { userId });
    } catch (error) {
      console.error('Failed to authorize typing event:', error);
    }
  });

  socket.on('message-delivered', async (payload = {}) => {
    try {
      const receiverId = socket.data.userId;
      const messageId = payload?.messageId;
      if (!receiverId || !mongoose.Types.ObjectId.isValid(messageId)) return;

      const message = await Message.findOneAndUpdate(
        { _id: messageId, receiver: receiverId, isDelivered: false },
        { $set: { isDelivered: true } },
        { returnDocument: 'after' }
      ).select('sender');

      if (!message) return;
      const senderSocketId = connectedUsers.get(message.sender.toString());
      if (senderSocketId) {
        io.to(senderSocketId).emit('message-status', {
          messageId: message._id.toString(),
          isDelivered: true
        });
      }
    } catch (error) {
      console.error('Failed to update message delivery status:', error);
    }
  });

  socket.on('react-to-message', async (payload = {}) => {
    try {
      const currentUserId = socket.data.userId;
      const { messageId, emoji } = payload;
      if (!mongoose.Types.ObjectId.isValid(messageId) || !ALLOWED_MESSAGE_REACTIONS.has(emoji)) {
        socket.emit('reaction-error', { message: 'Invalid reaction.' });
        return;
      }

      const message = await Message.findById(messageId).select('room sender receiver reactions');
      if (!message) {
        socket.emit('reaction-error', { message: 'Message not found.' });
        return;
      }
      if (!message.sender || !message.receiver) {
        socket.emit('reaction-error', { message: 'This message cannot be reacted to.' });
        return;
      }

      const senderId = message.sender.toString();
      const receiverId = message.receiver.toString();
      const roomId = getConversationRoomId(senderId, receiverId);
      if (
        message.room !== roomId ||
        ![senderId, receiverId].includes(currentUserId) ||
        !(await hasConversationAccess(senderId, receiverId)) ||
        await isChatDeletedForUser(currentUserId, currentUserId === senderId ? receiverId : senderId)
      ) {
        socket.emit('reaction-error', { message: 'You cannot react to this message.' });
        return;
      }

      const existingReaction = message.reactions.find(
        (reaction) => reaction.user.toString() === currentUserId
      );
      if (existingReaction?.emoji === emoji) {
        await Message.updateOne(
          { _id: messageId },
          { $pull: { reactions: { user: currentUserId } } }
        );
      } else if (existingReaction) {
        await Message.updateOne(
          { _id: messageId, 'reactions.user': currentUserId },
          { $set: { 'reactions.$.emoji': emoji } }
        );
      } else {
        await Message.updateOne(
          { _id: messageId },
          { $push: { reactions: { user: currentUserId, emoji } } }
        );
      }

      const updatedMessage = await Message.findById(messageId).select('reactions').lean();
      io.to(roomId).emit('message-reactions-updated', {
        messageId: messageId.toString(),
        reactions: updatedMessage.reactions.map((reaction) => ({
          userId: reaction.user.toString(),
          emoji: reaction.emoji
        }))
      });
    } catch (error) {
      console.error('Failed to update message reaction:', error);
      socket.emit('reaction-error', { message: 'Could not update this reaction.' });
    }
  });

  socket.on('stop-typing', async (payload = {}) => {
    try {
      const userId = socket.data.userId;
      const otherUserId = payload?.otherUserId;
      if (!(await hasConversationAccess(userId, otherUserId))) return;
      const roomId = getConversationRoomId(userId, otherUserId);
      if (!socket.data.joinedRooms.has(roomId)) return;
      socket.to(roomId).emit('stop-typing', { userId });
    } catch (error) {
      console.error('Failed to authorize stop-typing event:', error);
    }
  });

  socket.on('disconnect', async () => {
    if (connectedUsers.get(socket.data.userId) === socket.id) {
      connectedUsers.delete(socket.data.userId);
    }
    try {
      const remaining = await io.in(`presence:${socket.data.userId}`).allSockets();
      await User.updateOne({ _id: socket.data.userId }, { $set: { isOnline: remaining.size > 0, lastSeenAt: new Date() } });
    } catch (error) {
      console.error('Failed to update offline status:', error);
    }
    console.log('User disconnected:', socket.id);
  });
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

// 5. CONNECT TO MONGODB
const connectToMongo = async () => {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    console.warn('MongoDB URI missing; continuing without database connection.');
    return;
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('MongoDB Connected');
    await seedSignupSetting();
    try {
      await seedAdmin();
    } catch (error) {
      console.error('Admin initialization failed:', error.message);
    }
    startViewOnceCleanup();
    await Promise.all([EmailPreference.init(), EmailQueue.init(), EmailWorkerLease.init()]);
    startEmailWorker();
  } catch (err) {
    console.error('MongoDB Error:', err.message);
  }
};

connectToMongo();

// 6. START SERVER
const startServer = () => {
  const requestedPort = Number(process.env.PORT) || PORT;
  const preferredPorts = [requestedPort, requestedPort + 1, requestedPort + 2, requestedPort + 3, requestedPort + 4, requestedPort + 5, requestedPort + 6, requestedPort + 7, requestedPort + 8, requestedPort + 9];
  let attempt = 0;

  const tryListen = () => {
    const port = preferredPorts[attempt];
    if (!port) {
      console.warn('No available ports left. Falling back to an ephemeral port.');
      httpServer.listen(0, '0.0.0.0', () => {
        const address = httpServer.address();
        console.log(`Server with Socket running on http://localhost:${address.port}`);
      });
      return;
    }

    const onError = (error) => {
      httpServer.removeListener('error', onError);
      if (error.code === 'EADDRINUSE') {
        attempt += 1;
        console.warn(`Port ${port} is already in use. Trying ${preferredPorts[attempt]}...`);
        tryListen();
        return;
      }

      console.error(error);
    };

    httpServer.once('error', onError);
    httpServer.listen(port, '0.0.0.0', () => {
      httpServer.removeListener('error', onError);
      const address = httpServer.address();
      console.log(`Server with Socket running on http://localhost:${address.port}`);
    });
  };

  tryListen();
};

startServer();
