import { rename } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import Chat from '../models/Chat.js';
import ChatDocument from '../models/ChatDocument.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { buildReplyTo, conversationChannel, messageType, previewText, serializeMessage } from './chatMessages.js';
import { ChatActionError } from './chatActions.js';
import { createMessageAlert } from './alerts.js';
import { processPendingEmails, queueNotification } from './notificationQueue.js';
import { flagBlockedContent } from './contentSafety.js';
import {
  deleteViewOnceAsset,
  getViewOnceAssetPath,
  isValidViewOnceAssetId,
  VIEW_ONCE_MAX_AGE_MS
} from '../utils/viewOnceMedia.js';

const readViewOnce = (data, viewOnceMimeTypes) => {
  const viewOnce = data.viewOnce === true;
  if (data.viewOnce !== undefined && typeof data.viewOnce !== 'boolean') {
    throw new ChatActionError('Invalid View Once settings.');
  }
  if (!viewOnce) {
    if (data.viewOnceAssetId !== undefined || data.viewOnceMimeType !== undefined || data.viewOncePreview !== undefined) {
      throw new ChatActionError('Invalid View Once image.');
    }
    return null;
  }
  const assetId = typeof data.viewOnceAssetId === 'string' ? data.viewOnceAssetId : '';
  const mimeType = typeof data.viewOnceMimeType === 'string' ? data.viewOnceMimeType : '';
  const preview = typeof data.viewOncePreview === 'string' ? data.viewOncePreview : '';
  if (
    !isValidViewOnceAssetId(assetId) ||
    !viewOnceMimeTypes[path.extname(assetId)] ||
    viewOnceMimeTypes[path.extname(assetId)] !== mimeType ||
    preview.length > 6000 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(preview) ||
    (typeof data.imageUrl === 'string' && data.imageUrl.length > 0)
  ) {
    throw new ChatActionError('Invalid View Once image.');
  }
  return { assetId, mimeType, preview };
};

const readLocation = (location) => (
  location &&
  Number.isFinite(location.latitude) && location.latitude >= -90 && location.latitude <= 90 &&
  Number.isFinite(location.longitude) && location.longitude >= -180 && location.longitude <= 180
    ? {
        latitude: location.latitude,
        longitude: location.longitude,
        ...(Number.isFinite(location.accuracy) && location.accuracy >= 0 ? { accuracy: location.accuracy } : {})
      }
    : null
);

const findUpload = async (assetId, senderId, unavailable) => {
  if (typeof assetId !== 'string' || !mongoose.isValidObjectId(assetId)) throw new ChatActionError(unavailable);
  const uploaded = await ChatDocument.findOne({ _id: assetId, owner: senderId }).lean();
  if (!uploaded) throw new ChatActionError(unavailable);
  return uploaded;
};

const findReplyTo = async (data, senderId, room) => {
  const originalId = data.replyTo?.messageId;
  if (typeof originalId !== 'string' || !mongoose.isValidObjectId(originalId)) return null;
  // The quote is built from the stored message so a client cannot put words in someone's mouth.
  const original = await Message.findOne({
    _id: originalId,
    room,
    deletedFor: { $ne: senderId }
  }).lean();
  if (!original || original.deletedForEveryone) return null;
  const author = await User.findById(original.sender).select('name').lean();
  return buildReplyTo(original, author?.name);
};

export const createChatSender = ({
  getIo,
  hasConversationAccess,
  isChatDeletedForUser,
  ensureConversation,
  getRoomId,
  viewOnceMimeTypes
}) => {
  const assertCanMessage = async (senderId, receiverId) => {
    if (!(await hasConversationAccess(senderId, receiverId))) {
      throw new ChatActionError('You can only message a match.', 403);
    }
    const receiver = await User.findById(receiverId).select('preferences.whoCanMessage').lean();
    if (receiver?.preferences?.whoCanMessage === 'nobody') {
      throw new ChatActionError('This person is not accepting messages right now.', 403);
    }
    if (await isChatDeletedForUser(senderId, receiverId)) {
      throw new ChatActionError('You do not have access to this conversation.', 403);
    }
  };

  // Stores an already-validated message and tells both participants about it.
  const deliver = async (senderId, receiverId, content, messageId = new mongoose.Types.ObjectId()) => {
    const io = getIo();
    const room = getRoomId(senderId, receiverId);
    const message = await Message.create({
      _id: messageId,
      room,
      sender: senderId,
      receiver: receiverId,
      isDelivered: false,
      isRead: false,
      status: 'sent',
      type: messageType(content),
      ...content
    });
    if (content.text) {
      try { await flagBlockedContent(senderId, content.text, 'message', message._id); }
      catch (error) { console.error('Could not flag chat content:', error); }
    }

    const preview = previewText(content);
    const chat = await ensureConversation(senderId, receiverId);
    await Chat.updateOne(
      { _id: chat._id },
      { $set: { lastMessage: preview, lastMessageSender: senderId, lastMessageTime: new Date() } }
    );

    const serialized = serializeMessage(message);
    conversationChannel(io, serialized).emit('receive-message', serialized);
    io.to(`presence:${receiverId}`).emit('new-message-notification', {
      conversationId: senderId,
      senderId,
      messageId: serialized._id,
      createdAt: message.createdAt,
      text: preview
    });

    try {
      const viewingChat = (await io.in(room).fetchSockets()).some((item) => item.data.userId === receiverId);
      if (!viewingChat) await createMessageAlert(senderId, receiverId);
    } catch (error) {
      console.error('Failed to create message alert:', error);
    }
    try {
      const queued = await queueNotification('NEW_MESSAGE', receiverId, {
        senderId, previewText: content.viewOnce ? '' : (content.text || '').slice(0, 60), eventId: message._id
      });
      if (queued.status === 'pending') {
        void processPendingEmails(['NEW_MESSAGE']).catch((error) => console.error('Failed to send message notification:', error));
      }
    } catch (error) {
      console.error('Failed to queue message notification:', error);
    }
    return serialized;
  };

  const send = async (senderId, data) => {
    if (!data || typeof data !== 'object') throw new ChatActionError('Missing message details');
    const receiverId = typeof data.receiver === 'string'
      ? data.receiver
      : typeof data.receiverId === 'string' ? data.receiverId : '';
    const text = typeof data.text === 'string' ? data.text.trim() : '';
    const imageUrl = typeof data.imageUrl === 'string' && /^https?:\/\//i.test(data.imageUrl)
      ? data.imageUrl.slice(0, 2048)
      : '';
    const imageSize = Number.isFinite(data.imageSize) && data.imageSize > 0 ? data.imageSize : 0;
    const viewOnce = readViewOnce(data, viewOnceMimeTypes);
    const location = readLocation(data.location);

    let document = null;
    if (data.document !== undefined && data.document !== null) {
      const uploaded = await findUpload(data.document.assetId, senderId, 'This document upload is unavailable.');
      document = { assetId: uploaded._id, name: uploaded.name, size: uploaded.size, mimeType: uploaded.mimeType };
    }
    let voice = null;
    if (data.voice !== undefined && data.voice !== null) {
      const uploaded = await findUpload(data.voice.assetId, senderId, 'This voice note upload is unavailable.');
      if (!String(uploaded.mimeType).startsWith('audio/')) throw new ChatActionError('This voice note upload is unavailable.');
      voice = {
        assetId: uploaded._id,
        size: uploaded.size,
        mimeType: uploaded.mimeType,
        duration: Number.isFinite(data.voice.duration) ? Math.min(Math.max(data.voice.duration, 0), 3600) : 0,
        waveform: (Array.isArray(data.voice.waveform) ? data.voice.waveform : [])
          .slice(0, 64)
          .map((value) => (Number.isFinite(value) ? Math.round(Math.min(Math.max(value, 0), 100)) : 0))
      };
    }

    await assertCanMessage(senderId, receiverId);
    if (!text && !imageUrl && !viewOnce && !location && !document && !voice) {
      throw new ChatActionError('Missing message details');
    }
    const replyTo = await findReplyTo(data, senderId, getRoomId(senderId, receiverId));

    const messageId = new mongoose.Types.ObjectId();
    let storedViewOnceAssetId = '';
    if (viewOnce) {
      const sourcePath = getViewOnceAssetPath(senderId, viewOnce.assetId);
      storedViewOnceAssetId = `${messageId.toString()}${path.extname(viewOnce.assetId)}`;
      const targetPath = getViewOnceAssetPath(senderId, storedViewOnceAssetId);
      if (!sourcePath || !targetPath) throw new ChatActionError('Invalid View Once image.');
      try {
        await rename(sourcePath, targetPath);
      } catch (error) {
        if (error.code === 'ENOENT') throw new ChatActionError('This image upload has expired. Select it again.');
        throw error;
      }
    }

    try {
      return await deliver(senderId, receiverId, {
        text,
        imageUrl,
        imageSize,
        ...(viewOnce ? {
          viewOnce: true,
          viewOnceStatus: 'available',
          viewOnceAssetId: storedViewOnceAssetId,
          viewOnceMimeType: viewOnce.mimeType,
          viewOncePreview: viewOnce.preview,
          viewOnceExpiresAt: new Date(Date.now() + VIEW_ONCE_MAX_AGE_MS)
        } : {}),
        ...(location ? { location } : {}),
        ...(document ? { document } : {}),
        ...(voice ? { voice } : {}),
        ...(replyTo ? { replyTo } : {})
      }, messageId);
    } catch (error) {
      if (storedViewOnceAssetId) {
        await deleteViewOnceAsset(senderId, storedViewOnceAssetId)
          .catch((cleanupError) => console.error('Failed to clean up unsaved view-once image:', cleanupError));
      }
      throw error;
    }
  };

  const forward = async (senderId, receiverId, original) => {
    if (original.deletedForEveryone) throw new ChatActionError('This message was deleted.', 410);
    if (original.viewOnce) throw new ChatActionError('View Once photos cannot be forwarded.');
    if (original.document?.name && !original.document.assetId) {
      throw new ChatActionError('This older document cannot be forwarded. Please send it again.');
    }
    await assertCanMessage(senderId, receiverId);
    const plain = (value) => value?.toObject?.() || value;
    return deliver(senderId, receiverId, {
      isForwarded: true,
      text: original.text || '',
      imageUrl: original.imageUrl || '',
      imageSize: original.imageSize || 0,
      ...(Number.isFinite(original.location?.latitude) ? { location: plain(original.location) } : {}),
      ...(original.document?.name ? { document: plain(original.document) } : {}),
      ...(original.voice?.assetId ? { voice: plain(original.voice) } : {})
    });
  };

  return { send, forward };
};
