import express from 'express';
import mongoose from 'mongoose';
import authMiddleware from '../middleware/auth.js';
import voiceUpload, { saveVoiceDocument } from '../middleware/voiceUpload.js';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { ChatActionError, deleteMessage, editMessage, toggleReaction } from '../services/chatActions.js';
import { serializeMessage } from '../services/chatMessages.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export default function chatMessageRoutes({ hasConversationAccess, isChatDeletedForUser, getRoomId, sender }) {
  const router = express.Router();

  const loadConversation = async (req) => {
    const userId = req.user.id;
    if (!mongoose.isValidObjectId(req.params.chatId)) throw new ChatActionError('Invalid chat');
    const chat = await Chat.findOne({ _id: req.params.chatId, participants: userId }).select('participants').lean();
    const otherId = chat?.participants.map(String).find((participant) => participant !== userId);
    if (
      !otherId ||
      !(await hasConversationAccess(userId, otherId)) ||
      await isChatDeletedForUser(userId, otherId)
    ) {
      throw new ChatActionError('You do not have access to this conversation.', 403);
    }
    return { userId, otherId, room: getRoomId(userId, otherId) };
  };

  const loadMessage = async (req) => {
    const conversation = await loadConversation(req);
    if (!mongoose.isValidObjectId(req.params.messageId)) throw new ChatActionError('Invalid message');
    const message = await Message.findOne({
      _id: req.params.messageId,
      room: conversation.room,
      deletedFor: { $ne: conversation.userId }
    }).select('+viewOnceAssetId').lean();
    if (!message) throw new ChatActionError('Message not found', 404);
    return { ...conversation, message };
  };

  const handle = (action) => async (req, res) => {
    try {
      await action(req, res);
    } catch (error) {
      if (error instanceof ChatActionError) return res.status(error.status).json({ message: error.message });
      console.error('Chat message request failed:', error);
      res.status(500).json({ message: 'Could not complete this chat action.' });
    }
  };

  router.post('/upload-voice', authMiddleware, voiceUpload.single('voice'), handle(async (req, res) => {
    if (!req.file) throw new ChatActionError('No voice note uploaded');
    const document = await saveVoiceDocument(req.file, req.user.id);
    res.status(201).json({ assetId: document.id, size: document.size, mimeType: document.mimeType });
  }));

  router.get('/:chatId/messages', authMiddleware, handle(async (req, res) => {
    const { userId, otherId, room } = await loadConversation(req);
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const filter = { room, deletedFor: { $ne: userId } };
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.deletedForEveryone = { $ne: true };
      filter.viewOnce = { $ne: true };
      filter.$or = [{ text: pattern }, { 'document.name': pattern }];
    }
    const [messages, other] = await Promise.all([
      Message.find(filter).sort({ createdAt: 1 }).lean(),
      User.findById(otherId).select('preferences.readReceipts').lean()
    ]);
    const hideRead = other?.preferences?.readReceipts === false;
    res.json(messages.map((message) => serializeMessage(message, { viewerId: userId, hideRead })));
  }));

  router.patch('/:chatId/messages/:messageId', authMiddleware, handle(async (req, res) => {
    const { userId, message } = await loadMessage(req);
    res.json(await editMessage({ io: req.app.get('io'), message, userId, text: req.body?.text }));
  }));

  router.delete('/:chatId/messages/:messageId', authMiddleware, handle(async (req, res) => {
    const { userId, message } = await loadMessage(req);
    const scope = req.query.scope || req.body?.scope;
    res.json(await deleteMessage({ io: req.app.get('io'), message, userId, scope }));
  }));

  router.post('/:chatId/messages/:messageId/react', authMiddleware, handle(async (req, res) => {
    const { userId, message } = await loadMessage(req);
    res.json(await toggleReaction({ io: req.app.get('io'), message, userId, emoji: req.body?.emoji }));
  }));

  router.post('/:chatId/messages/:messageId/reply', authMiddleware, handle(async (req, res) => {
    const { userId, otherId, message } = await loadMessage(req);
    res.status(201).json(await sender.send(userId, {
      ...req.body,
      receiver: otherId,
      replyTo: { messageId: String(message._id) }
    }));
  }));

  router.post('/:chatId/messages/:messageId/forward', authMiddleware, handle(async (req, res) => {
    const { userId, message } = await loadMessage(req);
    const toUserId = req.body?.toUserId;
    if (typeof toUserId !== 'string' || !mongoose.isValidObjectId(toUserId)) {
      throw new ChatActionError('Choose a match to forward to.');
    }
    res.status(201).json(await sender.forward(userId, toUserId, message));
  }));

  return router;
}
