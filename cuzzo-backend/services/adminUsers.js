import mongoose from 'mongoose';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cloudinary from 'cloudinary';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import Chat from '../models/Chat.js';
import ChatDocument from '../models/ChatDocument.js';
import Message from '../models/Message.js';
import Match from '../models/Match.js';
import Swipe from '../models/Swipe.js';
import Report from '../models/Report.js';
import EmailPreference from '../models/EmailPreference.js';
import EmailQueue from '../models/EmailQueue.js';
import EmailLog from '../models/EmailLog.js';
import EmailNotification from '../models/EmailNotification.js';
import SupportComplaint from '../models/SupportComplaint.js';
import Notification from '../models/Notification.js';
import LoginActivity from '../models/LoginActivity.js';
import { deleteViewOnceAsset, isValidViewOnceAssetId } from '../utils/viewOnceMedia.js';

const documentsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads', 'chat-documents');

async function removeOwnedDocument(document) {
  if (document.storage === 'local') {
    if (typeof document.storageKey !== 'string' || path.basename(document.storageKey) !== document.storageKey) {
      throw new Error('Invalid owned document storage key');
    }
    try {
      await unlink(path.join(documentsDir, document.storageKey));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    return;
  }
  if (document.storage === 'cloudinary') {
    if (typeof document.storageKey !== 'string' || !/^cuzzo_chat_documents\/[a-zA-Z0-9_./-]+$/.test(document.storageKey) ||
        document.storageKey.includes('..')) throw new Error('Invalid Cloudinary document storage key');
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      throw new Error('Cloudinary credentials are required to delete owned documents');
    }
    cloudinary.v2.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET
    });
    const result = await cloudinary.v2.uploader.destroy(document.storageKey, { resource_type: 'raw', invalidate: true });
    if (!['ok', 'not found'].includes(result.result)) throw new Error('Could not delete owned Cloudinary document');
    return;
  }
  throw new Error('Unknown document storage type');
}

export async function banUser(userId, io, reason) {
  const user = await User.findByIdAndUpdate(userId, { $set: { isBanned: true, isOnline: false, ...(reason !== undefined ? { banReason: reason } : {}) } }, { returnDocument: 'after' });
  if (!user) return null;
  await AuthSession.deleteMany({ user: userId });
  io?.in(`presence:${userId}`).disconnectSockets(true);
  return user;
}

export async function deleteUserData(userId, io) {
  const user = await User.findById(userId).select('email').lean();
  if (!user) return false;
  await banUser(userId, io);
  const [documents, viewOnceMessages] = await Promise.all([
    ChatDocument.find({ owner: userId }).select('+storageKey').lean(),
    Message.find({ sender: userId, viewOnceAssetId: { $exists: true, $ne: '' } }).select('+viewOnceAssetId').lean()
  ]);
  for (const document of documents) await removeOwnedDocument(document);
  for (const message of viewOnceMessages) {
    if (!isValidViewOnceAssetId(message.viewOnceAssetId)) throw new Error('Invalid owned view-once asset ID');
    await deleteViewOnceAsset(String(userId), message.viewOnceAssetId);
  }
  const objectId = new mongoose.Types.ObjectId(userId);
  const ids = [objectId, String(userId)];
  await Promise.all([
    AuthSession.deleteMany({ user: userId }),
    ChatDocument.deleteMany({ owner: userId }),
    Chat.deleteMany({ $or: [{ participants: userId }, { deletedFor: userId }, { lastMessageSender: userId }] }),
    Message.deleteMany({ $or: [{ sender: userId }, { receiver: userId }] }),
    Match.deleteMany({ $or: [{ users: userId }, { seenBy: userId }] }),
    Swipe.deleteMany({ $or: [{ swiper: userId }, { swiped: userId }] }),
    Report.deleteMany({ $or: [{ reporter: userId }, { reportedUser: userId }] }),
    EmailPreference.deleteMany({ userId }),
    EmailQueue.deleteMany({ $or: [{ userId }, { 'data.senderId': { $in: ids } }, { 'data.viewerIds': { $in: ids } }] }),
    EmailLog.deleteMany({ userId }),
    EmailNotification.deleteMany({ $or: [{ recipient: userId }, { subjectUser: userId }, { cursor: userId }] }),
    Notification.deleteMany({ userId }),
    LoginActivity.deleteMany({ userId }),
    SupportComplaint.deleteMany({ $or: [{ userId }, ...(user.email ? [{ email: user.email }] : [])] }),
    User.updateMany({ _id: { $ne: userId } }, { $pull: { likes: userId, passes: userId, matches: userId, blockedUsers: userId } }),
    Message.updateMany({ 'reactions.user': userId }, { $pull: { reactions: { user: objectId } } }),
    Message.updateMany({ 'reactions.userId': userId }, { $pull: { reactions: { userId: objectId } } }),
    Message.updateMany({ 'replyTo.senderId': String(userId) }, { $unset: { replyTo: 1 } })
  ]);
  const db = mongoose.connection.db;
  const legacy = ['profileviews', 'likes', 'blocks', 'conversations', 'vibematches', 'otps', 'passwordresets'];
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const names = new Set(collections.filter((entry) => entry.type === 'collection').map((entry) => entry.name));
  const fields = ['userId', 'senderId', 'receiverId', 'viewerId', 'matchedUserId', 'recipientId', 'ownerId', 'user', 'users', 'participants'];
  for (const name of legacy.filter((item) => names.has(item))) {
    await db.collection(name).deleteMany({ $or: fields.map((field) => ({ [field]: { $in: ids } })) });
  }
  await User.deleteOne({ _id: userId });
  return true;
}
